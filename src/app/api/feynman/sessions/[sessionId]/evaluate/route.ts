import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { evaluateFeynmanSession, type ConversationMessage } from "@/lib/ai/feynman-tutor";
import { computeStreakUpdate } from "@/lib/streak";
import { laterDay } from "@/lib/study-day";
import { getStudyDay } from "@/lib/study-day-server";
import { awardAchievementsIfNew, applyAchievementXP } from "@/lib/achievements";

const XP_PASS = 60;
const XP_FAIL_CONSOLATION = 15;

interface RouteParams {
  params: Promise<{ sessionId: string }>;
}

// POST /api/feynman/sessions/[sessionId]/evaluate
// Asks Claude to evaluate the student's explanation across the full conversation.
export const maxDuration = 60;

export async function POST(_req: NextRequest, { params }: RouteParams) {
  const { sessionId } = await params;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createServiceClient();

  const { data: dbUser } = await supabase
    .from("users")
    .select("id, total_xp, current_streak, longest_streak, last_study_date, streak_freeze_tokens")
    .eq("clerk_id", userId)
    .single();

  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // Fetch session + topic
  const { data: session } = await supabase
    .from("feynman_sessions")
    .select("*, topics(id, title, key_concepts)")
    .eq("id", sessionId)
    .eq("user_id", dbUser.id)
    .single();

  if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  if (session.status !== "active") {
    return NextResponse.json({ error: "Session already completed" }, { status: 400 });
  }

  const topic = session.topics;
  const messages: ConversationMessage[] = session.messages;

  // Must have at least 3 student turns
  const turnCount = messages.filter((m) => m.role === "user").length;
  if (turnCount < 3) {
    return NextResponse.json(
      { error: "Need at least 3 exchanges before evaluation" },
      { status: 400 }
    );
  }

  // Evaluate with Claude
  let evaluation = { passed: false, score: 0, feedback: "" };
  try {
    evaluation = await evaluateFeynmanSession({
      topicTitle: topic?.title ?? "this topic",
      keyConcepts: Array.isArray(topic?.key_concepts) ? topic.key_concepts : [],
      conversation: messages,
    });
  } catch {
    return NextResponse.json({ error: "Evaluation failed" }, { status: 500 });
  }

  const xpEarned = evaluation.passed ? XP_PASS : XP_FAIL_CONSOLATION;
  const newTotalXp = (dbUser.total_xp ?? 0) + xpEarned;

  // Count the lesson toward the streak. Setting last_study_date without this
  // hid missed days and cost the student the day's streak increase.
  const today = await getStudyDay();
  const streak = computeStreakUpdate({
    currentStreak: dbUser.current_streak || 0,
    freezeTokens: dbUser.streak_freeze_tokens ?? 0,
    lastStudyDate: dbUser.last_study_date,
    today,
  });

  // Claim the session atomically: only one of two simultaneous requests pays out.
  const { data: claimed, error: claimError } = await supabase
    .from("feynman_sessions")
    .update({
      status: evaluation.passed ? "passed" : "abandoned",
      evaluation_score: evaluation.score,
      xp_earned: xpEarned,
      completed_at: new Date().toISOString(),
    })
    .eq("id", sessionId)
    .eq("status", "active")
    .select("id");
  if (claimError) {
    console.error("[feynman/evaluate] claim failed:", claimError);
    return NextResponse.json({ error: "Failed to complete session" }, { status: 500 });
  }
  if (claimed.length === 0) {
    return NextResponse.json({ error: "Session already completed" }, { status: 400 });
  }

  // Award XP + update the streak
  await supabase.rpc("increment_user_xp", { p_user_id: dbUser.id, amount: xpEarned });
  await supabase
    .from("users")
    .update({
      current_streak: streak.newStreak,
      longest_streak: Math.max(dbUser.longest_streak || 0, streak.newStreak),
      streak_freeze_tokens: streak.newFreezeTokens,
      last_study_date: laterDay(dbUser.last_study_date, today),
    })
    .eq("id", dbUser.id);

  // ── Achievement checks ────────────────────────────────────────────────────
  const newAchievements: Array<{ slug: string; name: string; icon: string; description: string; xp_reward: number }> = [];

  const slugsToCheck: string[] = [];

  // "First Lesson" — first evaluated Feynman session (pass or fail)
  slugsToCheck.push("first_lesson");

  // "Eloquent Scholar" — scored 90%+ on any single session
  if (evaluation.score >= 0.9) {
    slugsToCheck.push("eloquent_scholar");
  }

  // "The Professor" — 5 passed sessions
  if (evaluation.passed) {
    const { count: passedCount } = await supabase
      .from("feynman_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", dbUser.id)
      .eq("status", "passed");

    if ((passedCount ?? 0) >= 5) {
      slugsToCheck.push("the_professor");
    }
  }

  const awarded = await awardAchievementsIfNew({
    userId: dbUser.id,
    slugs: slugsToCheck,
    supabase,
  });
  newAchievements.push(...awarded);

  if (awarded.length > 0) {
    await applyAchievementXP({
      userId: dbUser.id,
      achievements: awarded,
      currentTotalXp: newTotalXp,
      supabase,
    });
  }

  return NextResponse.json({
    passed: evaluation.passed,
    score: evaluation.score,
    feedback: evaluation.feedback,
    xpEarned,
    newAchievements,
  });
}
