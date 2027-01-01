import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { studyDayIn } from "@/lib/study-day";

/** A study day can last 25 hours when the clocks go back. */
const LONGEST_DAY_MS = 25 * 60 * 60 * 1000;
/** A session left open in a tab must not inflate the day's minutes. */
const SESSION_CAP_MS = 60 * 60 * 1000;

export interface DailyActivity {
  questions: number;
  correct: number;
  minutes: number;
  xp: number;
  finished: {
    review: boolean;
    runes: boolean;
    lesson: { kind: "topic" | "boss"; title: string; href: string } | null;
  };
}

/** Everything one student finished on their current study day. */
export async function getDailyActivity(
  supabase: SupabaseClient<Database>,
  userId: string,
  timeZone: string | null,
): Promise<DailyActivity> {
  const now = new Date();
  const today = studyDayIn(timeZone, now);
  const since = new Date(now.getTime() - LONGEST_DAY_MS).toISOString();
  const isToday = (row: { completed_at: string | null }) =>
    row.completed_at !== null && studyDayIn(timeZone, new Date(row.completed_at)) === today;

  const [quizRes, bossRes, reviewRes, runeRes] = await Promise.all([
    supabase
      .from("quiz_sessions")
      .select("started_at, completed_at, xp_earned, correct_count, question_count, topics(id, title, episodes(course_id))")
      .eq("user_id", userId)
      .gte("completed_at", since)
      .order("completed_at", { ascending: false }),
    supabase
      .from("boss_fight_sessions")
      .select("started_at, completed_at, xp_earned, correct_count, question_count, episodes(id, title, course_id)")
      .eq("user_id", userId)
      .gte("completed_at", since)
      .order("completed_at", { ascending: false }),
    supabase
      .from("review_sessions")
      .select("started_at, completed_at, xp_earned, correct_count, question_count, source")
      .eq("user_id", userId)
      .gte("completed_at", since),
    supabase
      .from("rune_sessions")
      .select("started_at, completed_at, xp_earned, scope, rated_count")
      .eq("user_id", userId)
      .gte("completed_at", since),
  ]);

  const quizzes = (quizRes.data ?? []).filter(isToday);
  const bosses = (bossRes.data ?? []).filter(isToday);
  const reviews = (reviewRes.data ?? []).filter(isToday);
  const runes = (runeRes.data ?? []).filter(isToday);

  const graded = [...quizzes, ...bosses, ...reviews];
  const all = [...graded, ...runes];
  const ms = all.reduce((sum, s) => {
    const length = Date.parse(s.completed_at!) - Date.parse(s.started_at);
    return sum + Math.min(Math.max(length, 0), SESSION_CAP_MS);
  }, 0);

  const quizTopic = quizzes[0]?.topics;
  const bossEpisode = bosses[0]?.episodes;

  return {
    questions: graded.reduce((n, s) => n + s.question_count, 0),
    correct: graded.reduce((n, s) => n + s.correct_count, 0),
    minutes: Math.round(ms / 60_000),
    xp: all.reduce((n, s) => n + s.xp_earned, 0),
    finished: {
      review: reviews.some((s) => s.source === "review"),
      runes: runes.some((s) => s.scope === "due" && s.rated_count > 0),
      lesson: quizTopic
        ? {
            kind: "topic",
            title: quizTopic.title,
            href: `/dashboard/courses/${quizTopic.episodes.course_id}/topics/${quizTopic.id}`,
          }
        : bossEpisode
          ? {
              kind: "boss",
              title: bossEpisode.title,
              href: `/dashboard/courses/${bossEpisode.course_id}`,
            }
          : null,
    },
  };
}
