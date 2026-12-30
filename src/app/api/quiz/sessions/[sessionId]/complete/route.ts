import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { generateSessionDebrief } from "@/lib/ai/session-debrief";
import { calculateSessionXp, resolveMasteryLevel } from "@/lib/xp";
import { buildSessionResult } from "@/lib/session-results";
import {
  computeConfidenceAdjustedQuality,
  computeNextReviewFromQuality,
  describeConfidenceEffect,
  scoreToQuality,
  type Confidence,
} from "@/lib/spaced-repetition";
import { computeStreakUpdate, getEarnedStreakTitle } from "@/lib/streak";
import { laterDay } from "@/lib/study-day";
import { getStudyDay } from "@/lib/study-day-server";
import { awardSessionAchievements } from "@/lib/achievements";

export const maxDuration = 60;

/** Response for a session that was already completed: same result, no new rewards. */
function replayResponse(
  session: { xp_earned: number; score_pct: number | string; debrief: unknown },
  masteryLevel: number,
  streak: number,
) {
  return NextResponse.json({
    xpEarned: session.xp_earned,
    scorePct: Number(session.score_pct),
    newMasteryLevel: masteryLevel,
    masteryEvolution: null,
    debrief: session.debrief ?? null,
    confidenceEffect: null,
    newStreak: streak,
    newAchievements: [],
    alreadyCompleted: true,
  });
}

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

  const { data: session } = await supabase
    .from("quiz_sessions")
    .select("id, topic_id, started_at, completed_at, xp_earned, score_pct, debrief")
    .eq("id", sessionId)
    .eq("user_id", dbUser.id)
    .maybeSingle();
  if (!session) return NextResponse.json({ error: "Session not found" }, { status: 404 });
  const topicId = session.topic_id as string;

  const { data: existingMastery } = await supabase
    .from("user_topic_mastery")
    .select("*")
    .eq("user_id", dbUser.id)
    .eq("topic_id", topicId)
    .maybeSingle();
  const previousMasteryLevel = existingMastery?.mastery_level ?? 0;

  if (session.completed_at) {
    return replayResponse(session, previousMasteryLevel, dbUser.current_streak || 0);
  }

  // The result comes from the questions this quiz shows and the answers saved
  // while playing. Nothing the browser sends can change the score.
  const [questionsRes, savedRes, topicRes, previousRes] = await Promise.all([
    supabase
      .from("questions")
      .select("id, type, content")
      .eq("topic_id", topicId)
      .is("replaced_at", null)
      .order("created_at", { ascending: true }),
    supabase
      .from("quiz_answers")
      .select("question_id, user_answer, ai_score, ai_feedback, answered_at, confidence")
      .eq("session_id", sessionId),
    supabase.from("topics").select("title, episode_id").eq("id", topicId).single(),
    supabase
      .from("quiz_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", dbUser.id)
      .eq("topic_id", topicId)
      .not("completed_at", "is", null)
      .neq("id", sessionId),
  ]);
  if (questionsRes.error || savedRes.error || previousRes.error) {
    console.error("[quiz/complete] load failed:", questionsRes.error ?? savedRes.error ?? previousRes.error);
    return NextResponse.json({ error: "Failed to load session" }, { status: 500 });
  }
  const topicRow = topicRes.data;
  const { answers, answeredRows, scorePct, correctCount, maxCombo } = buildSessionResult(
    questionsRes.data ?? [],
    savedRes.data ?? [],
  );

  const isFirstCompletion = (previousRes.count ?? 0) === 0;

  const { total: xpEarned } = calculateSessionXp({
    answers,
    streakDays: dbUser.current_streak || 0,
    isFirstCompletion,
    maxCombo,
  });

  // Claim the session. The completed_at filter makes this atomic, so of two
  // simultaneous requests only one gets a row back and pays out rewards.
  const { data: claimed, error: claimError } = await supabase
    .from("quiz_sessions")
    .update({
      completed_at: new Date().toISOString(),
      xp_earned: xpEarned,
      score_pct: Math.round(scorePct * 100) / 100,
      correct_count: correctCount,
      question_count: answers.length,
    })
    .eq("id", sessionId)
    .is("completed_at", null)
    .select("id");
  if (claimError) {
    console.error("[quiz/complete] claim failed:", claimError);
    return NextResponse.json({ error: "Failed to complete session" }, { status: 500 });
  }
  if (!claimed || claimed.length === 0) {
    return replayResponse(
      { xp_earned: xpEarned, score_pct: scorePct, debrief: null },
      previousMasteryLevel,
      dbUser.current_streak || 0,
    );
  }

  const newLastScore = scorePct / 100;
  const newConsecutiveGood =
    newLastScore >= 0.85
      ? (existingMastery?.consecutive_good_scores ?? 0) + 1
      : 0;
  const newSessions = (existingMastery?.sessions_completed ?? 0) + 1;
  const newMasteryLevel = resolveMasteryLevel(previousMasteryLevel, {
    sessions: newSessions,
    lastScore: newLastScore,
    consecutiveGoodScores: newConsecutiveGood,
  });

  // Topic-mastery evolution event — fires only when mastery tier strictly
  // increased. Returned in the response so the client can append it to the
  // Course Map navigation URL and the map can play the one-shot celebration.
  const masteryEvolution =
    newMasteryLevel > previousMasteryLevel
      ? {
          topicId: topicId as string,
          fromLevel: previousMasteryLevel,
          toLevel: newMasteryLevel,
        }
      : null;

  // Upsert mastery
  await supabase.from("user_topic_mastery").upsert(
    {
      user_id: dbUser.id,
      topic_id: topicId,
      mastery_level: newMasteryLevel,
      sessions_completed: newSessions,
      last_score: newLastScore,
      consecutive_good_scores: newConsecutiveGood,
      last_attempted_at: new Date().toISOString(),
    },
    { onConflict: "user_id,topic_id" }
  );

  // Compute SR scheduling — completing a regular quiz counts as a review.
  // Quiz /complete folds quiz_answers.confidence into a per-answer quality,
  // averages across the session, then runs SM-2 against the adjusted quality.
  // See spec docs/superpowers/specs/2026-06-01-confidence-weighted-sm2-design.md.
  const sourceAnswers = answeredRows.map((a) => ({
    ai_score: a.ai_score,
    confidence: a.confidence as Confidence,
  }));

  const adjustedQuality = computeConfidenceAdjustedQuality(sourceAnswers);

  const baseQuality = scoreToQuality(scorePct);

  const nextSr = computeNextReviewFromQuality(adjustedQuality, {
    intervalDays: existingMastery?.review_interval_days ?? 1,
    easeFactor: existingMastery?.ease_factor ?? 2.5,
    reviewCount: existingMastery?.review_count ?? 0,
  });

  const confidenceEffect = describeConfidenceEffect({
    answers: sourceAnswers,
    adjustedQuality,
    baseQuality,
  });

  console.log(
    `[quiz/complete] SR: base=${baseQuality} confidence-adjusted=${adjustedQuality} ` +
      `(${sourceAnswers.length} answers; effect=${confidenceEffect?.kind ?? "none"}; ` +
      `interval=${nextSr.intervalDays}d)`,
  );

  await supabase
    .from("user_topic_mastery")
    .update({
      last_reviewed_at: new Date().toISOString(),
      next_review_at: nextSr.nextReviewAt.toISOString(),
      review_interval_days: nextSr.intervalDays,
      ease_factor: nextSr.easeFactor,
      review_count: nextSr.reviewCount,
    })
    .eq("user_id", dbUser.id)
    .eq("topic_id", topicId);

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

  // Generate AI debrief (don't fail the whole request if this errors)
  let debrief = null;
  try {
    const { data: siblingTopics } = topicRow?.episode_id
      ? await supabase
          .from("topics")
          .select("title")
          .eq("episode_id", topicRow.episode_id)
          .neq("id", topicId)
          .limit(5)
      : { data: [] };

    debrief = await generateSessionDebrief({
      topicTitle: topicRow?.title || "topic",
      answers,
      availableNextTopics: (siblingTopics ?? []).map((t: { title: string }) => t.title),
    });

    // Save debrief to session
    await supabase
      .from("quiz_sessions")
      .update({ debrief })
      .eq("id", sessionId);
  } catch (err) {
    console.warn("Debrief generation failed:", err);
  }

  // Achievements — evaluate every applicable Condition for this session via the
  // shared condition-based evaluator (replaces the old inline checkAchievements).
  // sessionDurationMs drives fast_quiz; completedEpisodeIds drives course_completed.
  const sessionDurationMs = session.started_at
    ? Date.now() - new Date(session.started_at).getTime()
    : null;
  const completedEpisodeIds = topicRow?.episode_id ? [topicRow.episode_id] : [];

  const newAchievements = await awardSessionAchievements({
    userId: dbUser.id,
    supabase,
    sessionType: "quiz",
    scorePct,
    maxCombo,
    sessionDurationMs,
    newStreak,
    completedEpisodeIds,
  });

  return NextResponse.json({
    xpEarned,
    scorePct: Math.round(scorePct * 100) / 100,
    newMasteryLevel,
    masteryEvolution,
    debrief,
    confidenceEffect,
    newStreak,
    newAchievements,
    streakAction: streakResult.action,
    freezeTokensUsed: streakResult.tokensUsed,
    freezeTokenEarned: streakResult.tokenEarned,
    freezeTokensRemaining: streakResult.newFreezeTokens,
    streakTitleEarned: earnedStreakTitle?.title ?? null,
  });
}
