import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { calculateBossFightXp } from "@/lib/xp";
import { buildSessionResult, CORRECT_THRESHOLD } from "@/lib/session-results";
import { computeStreakUpdate, getEarnedStreakTitle } from "@/lib/streak";
import { laterDay } from "@/lib/study-day";
import { getStudyDay } from "@/lib/study-day-server";
import { awardSessionAchievements } from "@/lib/achievements";

export const maxDuration = 60;

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createServiceClient();

  const { data: dbUser } = await supabase
    .from("users")
    .select("id, current_streak, longest_streak, last_study_date, total_xp, streak_freeze_tokens")
    .eq("clerk_id", userId)
    .single();

  if (!dbUser) return NextResponse.json({ error: "User not found" }, { status: 404 });

  // Get boss fight session
  const { data: bfSession } = await supabase
    .from("boss_fight_sessions")
    .select("*, episodes(title, course_id)")
    .eq("id", sessionId)
    .single();

  if (!bfSession || bfSession.user_id !== dbUser.id) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  // A repeated request gets the stored result back, without new rewards.
  const replay = (row: { xp_earned: number; score_pct: number | string; passed: boolean; debrief: unknown }) =>
    NextResponse.json({
      xpEarned: row.xp_earned,
      scorePct: Number(row.score_pct),
      passed: row.passed,
      debrief: row.debrief,
      newAchievements: [],
      masteryEvolution: null,
      newStreak: dbUser.current_streak || 0,
      alreadyCompleted: true,
    });
  if (bfSession.completed_at) return replay(bfSession);

  // Score the fight from the saved strikes, never from the request body.
  const [questionsRes, savedRes] = await Promise.all([
    supabase
      .from("boss_fight_questions")
      .select("id, type, content")
      .eq("episode_id", bfSession.episode_id)
      .order("created_at"),
    supabase
      .from("boss_fight_answers")
      .select("question_id, user_answer, ai_score, ai_feedback, answered_at")
      .eq("session_id", sessionId),
  ]);
  if (questionsRes.error || savedRes.error) {
    console.error("[boss-fight/complete] load failed:", questionsRes.error ?? savedRes.error);
    return NextResponse.json({ error: "Failed to load session" }, { status: 500 });
  }
  const { answers, scorePct, correctCount, maxCombo } = buildSessionResult(
    questionsRes.data ?? [],
    savedRes.data ?? [],
  );

  const { total: xpEarned, breakdown } = calculateBossFightXp({
    answers,
    streakDays: dbUser.current_streak || 0,
    maxCombo,
  });

  const passed = scorePct >= 70;

  // Build debrief
  const strengths: string[] = [];
  const weaknesses: string[] = [];
  for (const a of answers) {
    if (a.score >= CORRECT_THRESHOLD) {
      strengths.push(a.question.slice(0, 80));
    } else {
      weaknesses.push(a.question.slice(0, 80));
    }
  }

  const debrief = {
    strengths: strengths.slice(0, 4),
    weaknesses: weaknesses.slice(0, 4),
    passed,
    xpBreakdown: breakdown,
  };

  // Claim the session atomically: only one of two simultaneous requests pays out.
  const { data: claimed, error: claimError } = await supabase
    .from("boss_fight_sessions")
    .update({
      completed_at: new Date().toISOString(),
      xp_earned: xpEarned,
      score_pct: Math.round(scorePct * 100) / 100,
      correct_count: correctCount,
      question_count: answers.length,
      passed,
      debrief,
    })
    .eq("id", sessionId)
    .is("completed_at", null)
    .select("id");
  if (claimError) {
    console.error("[boss-fight/complete] claim failed:", claimError);
    return NextResponse.json({ error: "Failed to complete boss fight" }, { status: 500 });
  }
  if (!claimed || claimed.length === 0) {
    return replay({ xp_earned: xpEarned, score_pct: scorePct, passed, debrief });
  }

  // ── Boss-fight mastery progression ─────────────────────────────────────────
  // When the user passes a boss (>=70%), bump the WEAKEST topic in the episode
  // by +1 mastery tier (capped at 5). Conservative — one evolution per boss
  // keeps the moment meaningful and prevents mastery inflation. Returned in
  // the response so the boss victory screen can forward to the Course Map.
  let masteryEvolution: { topicId: string; fromLevel: number; toLevel: number } | null = null;
  if (passed && bfSession.episode_id) {
    const { data: episodeTopics } = await supabase
      .from("topics")
      .select("id, user_topic_mastery(mastery_level)")
      .eq("episode_id", bfSession.episode_id);

    if (episodeTopics && episodeTopics.length > 0) {
      // Find topic with lowest current mastery (untouched = 0).
      type EpTopic = { id: string; user_topic_mastery: { mastery_level: number }[] };
      const withMastery = (episodeTopics as EpTopic[]).map((t) => ({
        id: t.id,
        masteryLevel: (t.user_topic_mastery?.[0]?.mastery_level ?? 0) as number,
      }));
      // Filter to topics that can still evolve (< 5).
      const eligible = withMastery.filter((t) => t.masteryLevel < 5);
      if (eligible.length > 0) {
        // Pick lowest mastery; ties broken by topic id for determinism.
        eligible.sort((a, b) =>
          a.masteryLevel !== b.masteryLevel
            ? a.masteryLevel - b.masteryLevel
            : a.id.localeCompare(b.id)
        );
        const target = eligible[0];
        const newTier = Math.min(target.masteryLevel + 1, 5);

        await supabase.from("user_topic_mastery").upsert(
          {
            user_id: dbUser.id,
            topic_id: target.id,
            mastery_level: newTier,
            // Don't overwrite session/score fields here — boss isn't per-topic.
            last_attempted_at: new Date().toISOString(),
          },
          { onConflict: "user_id,topic_id" }
        );

        masteryEvolution = {
          topicId: target.id,
          fromLevel: target.masteryLevel,
          toLevel: newTier,
        };
      }
    }
  }

  // Update user XP and streak (with freeze-token forgiveness)
  const today = await getStudyDay();
  const streakResult = computeStreakUpdate({
    currentStreak: dbUser.current_streak || 0,
    freezeTokens: dbUser.streak_freeze_tokens ?? 0,
    lastStudyDate: dbUser.last_study_date,
    today,
  });
  const newStreak = streakResult.newStreak;
  const newLongestStreak = Math.max(dbUser.longest_streak || 0, newStreak);

  // Streak Title (B1) — did this session cross a 7/14/30/60/100-day milestone?
  const earnedStreakTitle = getEarnedStreakTitle(
    dbUser.current_streak || 0,
    newStreak,
  );

  // XP goes through the atomic RPC so it can't overwrite a concurrent award.
  await Promise.all([
    supabase.rpc("increment_user_xp", { p_user_id: dbUser.id, amount: xpEarned }),
    supabase
      .from("users")
      .update({
        current_streak: newStreak,
        longest_streak: newLongestStreak,
        last_study_date: laterDay(dbUser.last_study_date, today),
        streak_freeze_tokens: streakResult.newFreezeTokens,
      })
      .eq("id", dbUser.id),
  ]);

  // Achievements — evaluate every applicable Condition via the shared
  // condition-based evaluator (evaluate-all; replaces the old boss-only fork).
  // A passed fight on a fully-mastered episode drives course_completed (quiz+boss
  // scoped); quiz-only badges (perfect_quiz/fast_quiz/random) never fire here.
  const completedEpisodeIds =
    passed && bfSession.episode_id ? [bfSession.episode_id] : [];
  const newAchievements = await awardSessionAchievements({
    userId: dbUser.id,
    supabase,
    sessionType: "boss",
    scorePct,
    maxCombo,
    sessionDurationMs: null,
    newStreak,
    completedEpisodeIds,
  });

  return NextResponse.json({
    xpEarned,
    scorePct: Math.round(scorePct * 100) / 100,
    passed,
    debrief,
    newAchievements,
    masteryEvolution,
    newStreak,
    streakAction: streakResult.action,
    freezeTokensUsed: streakResult.tokensUsed,
    freezeTokenEarned: streakResult.tokenEarned,
    freezeTokensRemaining: streakResult.newFreezeTokens,
    streakTitleEarned: earnedStreakTitle?.title ?? null,
  });
}
