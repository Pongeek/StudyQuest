import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { generateCheckedTopicQuestions, QUESTION_BUDGET_MS } from "@/lib/ai/checked-questions";
import { adjustDifficultyForMastery } from "@/lib/adaptive-difficulty";

// Writing the questions, solving them again and replacing the bad ones.
export const maxDuration = 300;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ topicId: string }> }
) {
  const deadline = Date.now() + QUESTION_BUDGET_MS;
  const { topicId } = await params;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createServiceClient();

  // Resolve dbUser BEFORE the topic fetch so the ownership filter below
  // can scope to this user. Without this, the previously-shipped query
  // would happily return any user's topic (PostgREST `!inner` requires
  // the relation to exist, not that it belongs to anyone) — and the bulk
  // regen path would then soft-replace a stranger's questions and fire
  // a billable Claude call on Max's API key.
  const { data: dbUser } = await supabase
    .from("users")
    .select("id")
    .eq("clerk_id", userId)
    .single();
  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  const { data: topic } = await supabase
    .from("topics")
    .select(
      "*, episodes!inner(title, course_id, courses!inner(user_id, subject, output_language))",
    )
    .eq("id", topicId)
    .eq("episodes.courses.user_id", dbUser.id)
    .single();

  if (!topic) return NextResponse.json({ error: "Topic not found" }, { status: 404 });

  // Check if regeneration was requested
  let regenerate = false;
  try {
    const body = await req.json();
    regenerate = body?.regenerate === true;
  } catch {
    // No body or invalid JSON — that's fine, default to false
  }

  // Check if live (non-replaced) questions already exist.
  const { data: live, error: liveError } = await supabase
    .from("questions")
    .select("id")
    .eq("topic_id", topicId)
    .is("replaced_at", null);
  if (liveError) return NextResponse.json({ error: liveError.message }, { status: 500 });
  const liveIds = live.map((q) => q.id);

  if (liveIds.length > 0 && !regenerate) {
    return NextResponse.json({ message: "Questions already exist", count: liveIds.length });
  }

  const episode = topic.episodes;
  const course = episode.courses;

  // Calculate page count from source_pages for scaling question count
  const sourcePages = topic.source_pages as { start: number; end: number } | null;
  const pageCount = sourcePages ? (sourcePages.end - sourcePages.start + 1) : undefined;

  // Read the course's output_language so question text stays consistent
  // with the rest of the course content (episode titles, topic summaries).
  const rawLang = course?.output_language;
  const outputLanguage: "auto" | "en" | "he" =
    rawLang === "en" || rawLang === "he" ? rawLang : "auto";

  // ── Adaptive difficulty ──────────────────────────────────────────────────
  // Bias the generator's anchor based on this student's mastery of the topic.
  // Only fires on regeneration (the bulk-regen path is the only writer here
  // since first-time generation already skipped at the count > 0 branch
  // above). See src/lib/adaptive-difficulty.ts. dbUser resolved above.
  const { data: masteryRow } = await supabase
    .from("user_topic_mastery")
    .select("mastery_level, sessions_completed")
    .eq("user_id", dbUser.id)
    .eq("topic_id", topicId)
    .maybeSingle();

  const { difficulty: adjustedDifficulty, adjustment } = adjustDifficultyForMastery({
    baseDifficulty: topic.difficulty,
    mastery: masteryRow
      ? {
          masteryLevel: Number(masteryRow.mastery_level) || 0,
          sessionsCompleted: Number(masteryRow.sessions_completed) || 0,
        }
      : null,
  });
  console.log(
    `[topic-questions] adaptive-difficulty: base=${topic.difficulty} → ` +
      `adjusted=${adjustedDifficulty} (${adjustment}); mastery=${
        masteryRow
          ? `L${masteryRow.mastery_level}/S${masteryRow.sessions_completed}`
          : "none"
      }`,
  );

  let questions;
  try {
    questions = await generateCheckedTopicQuestions(
      {
        topicTitle: topic.title,
        topicSummary: topic.summary,
        keyConcepts: Array.isArray(topic.key_concepts) ? topic.key_concepts : [],
        episodeTitle: episode.title,
        courseSubject: course?.subject || "Academic",
        difficulty: adjustedDifficulty,
        pageCount,
        outputLanguage,
      },
      deadline,
    );
  } catch (err) {
    console.error("[topic-questions] generation failed:", err);
    return NextResponse.json({ error: "Failed to generate questions" }, { status: 502 });
  }

  // Writing took minutes. If another request, such as a second tap after a
  // reload, saved a new set meanwhile, keep that one and drop this one.
  const { data: liveNow, error: liveNowError } = await supabase
    .from("questions")
    .select("id")
    .eq("topic_id", topicId)
    .is("replaced_at", null);
  if (liveNowError) return NextResponse.json({ error: liveNowError.message }, { status: 500 });
  const nobodyElseSaved =
    liveIds.length === 0 ? liveNow.length === 0 : liveNow.some((q) => liveIds.includes(q.id));
  if (!nobodyElseSaved) {
    return NextResponse.json({ message: "Questions already exist", count: liveNow.length });
  }

  const toInsert = questions.map((q) => ({
    topic_id: topicId,
    type: q.type,
    content: q.content,
    options: q.options || null,
    correct_answer: q.correct_answer,
    explanation: q.explanation,
    difficulty: q.difficulty,
  }));

  const { data: inserted, error } = await supabase
    .from("questions")
    .insert(toInsert)
    .select("id");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Retire the old questions only now that the new ones are saved, so a failed
  // generation leaves the topic as it was. They are stamped, never deleted: a
  // DELETE would cascade through quiz_answers and review_answers and wipe the
  // history behind mastery, stumbles and the quest log (migration 019).
  if (liveNow.length > 0) {
    const { error: replaceError } = await supabase
      .from("questions")
      .update({ replaced_at: new Date().toISOString() })
      .in("id", liveNow.map((q) => q.id));
    if (replaceError) {
      await supabase
        .from("questions")
        .delete()
        .in("id", inserted.map((q) => q.id));
      return NextResponse.json(
        { error: "Failed to retire old questions", detail: replaceError.message },
        { status: 500 },
      );
    }
  }

  return NextResponse.json({ generated: questions.length, regenerated: regenerate });
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ topicId: string }> }
) {
  const { topicId } = await params;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createServiceClient();
  const { data: questions } = await supabase
    .from("questions")
    .select("*")
    .eq("topic_id", topicId)
    .is("replaced_at", null)
    .order("created_at", { ascending: true });

  return NextResponse.json({ questions: questions || [] });
}
