import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import { createServiceClient } from "@/lib/supabase/server";
import { getDueReviewTopics } from "@/lib/review-queue";
import {
  countDueRunes,
  getDueRuneCards,
} from "@/lib/runes-queue";
import WelcomeModal from "@/components/dashboard/WelcomeModal";
import TierPreviewGrid from "@/components/dashboard/TierPreviewGrid";
import CampBanner from "@/components/dashboard/camp/CampBanner";
import CampQuest from "@/components/dashboard/camp/CampQuest";
import CampSide from "@/components/dashboard/camp/CampSide";
import CampTrails, { type CampCourseCard } from "@/components/dashboard/camp/CampTrails";
import CampTrophies from "@/components/dashboard/camp/CampTrophies";
import CampFirst from "@/components/dashboard/camp/CampFirst";
import CampRuntime from "@/components/dashboard/camp/CampRuntime";
import { calculateLevel, xpProgressInCurrentLevel } from "@/lib/xp";
import { previousDay, studyDayIn } from "@/lib/study-day";
import { getStudyTimeZone } from "@/lib/study-day-server";
import { getDailyActivity } from "@/lib/daily-activity";
import { buildTodaysQuest } from "@/lib/todays-quest";
import { countTopics, fireLevel, litLanterns, type CampCourse } from "@/lib/camp";
import { effectiveStatus } from "@/lib/processing-status";

async function getOrCreateUser(clerkId: string, email: string, name: string) {
  const supabase = createServiceClient();

  const { data: existing } = await supabase
    .from("users")
    .select("*")
    .eq("clerk_id", clerkId)
    .single();

  if (existing) return existing;

  const { data } = await supabase
    .from("users")
    .insert({ clerk_id: clerkId, name, email })
    .select()
    .single();

  return data;
}

async function getUserCourses(userId: string) {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("courses")
    .select("*, episodes(count)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });

  return data || [];
}

/**
 * Lifetime counts for the stat tiles. "Mastered" means
 * mastery_level >= 2, the same rule as the course page and course map.
 */
async function getProgressCounts(userId: string) {
  const supabase = createServiceClient();
  const [masteredRes, sessionsRes] = await Promise.all([
    supabase
      .from("user_topic_mastery")
      .select("topic_id, topics!inner(episodes!inner(course_id))")
      .eq("user_id", userId)
      .gte("mastery_level", 2),
    supabase
      .from("quiz_sessions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .not("completed_at", "is", null),
  ]);

  const masteredByCourse = new Map<string, number>();
  for (const row of masteredRes.data ?? []) {
    const courseId = row.topics.episodes.course_id;
    masteredByCourse.set(courseId, (masteredByCourse.get(courseId) ?? 0) + 1);
  }

  return {
    masteredByCourse,
    topicsMastered: masteredRes.data?.length ?? 0,
    sessionsCompleted: sessionsRes.count ?? 0,
  };
}

async function getRecentAchievements(userId: string) {
  const supabase = createServiceClient();
  const { data } = await supabase
    .from("user_achievements")
    .select("*, achievements(*)")
    .eq("user_id", userId)
    .order("earned_at", { ascending: false })
    .limit(3);

  return data || [];
}

async function getDueReviewTitles(userId: string) {
  const supabase = createServiceClient();
  const { data } = await getDueReviewTopics(supabase, userId);

  return (data ?? []).map((row) => row.topics?.title ?? "Unknown topic");
}

/**
 * Due runes for today's quest: the total plus up to 3 distinct topic titles
 * among the most overdue cards.
 */
async function getRunesDue(userId: string) {
  const supabase = createServiceClient();
  const [count, { data: dueRows }] = await Promise.all([
    countDueRunes(supabase, userId),
    getDueRuneCards(supabase, userId, { limit: 12 }),
  ]);

  const titles: string[] = [];
  for (const row of dueRows ?? []) {
    const { title } = row.rune_cards.topics;
    if (!titles.includes(title)) titles.push(title);
    if (titles.length >= 3) break;
  }

  return { count, titles };
}

/**
 * Every ready course with its episodes, topics and this user's progress, in
 * curriculum order. Mastery and boss wins are separate queries because a
 * nested select can't be filtered by user at the deepest level.
 */
async function getCurriculum(userId: string): Promise<CampCourse[]> {
  const supabase = createServiceClient();
  const [coursesRes, masteryRes, bossRes] = await Promise.all([
    supabase
      .from("courses")
      .select(
        "id, title, theme_name, exam_date, exam_label, episodes(id, title, order_index, status, created_at, topics(id, title, order_index))"
      )
      .eq("user_id", userId)
      .eq("status", "ready")
      .order("created_at", { ascending: true }),
    supabase
      .from("user_topic_mastery")
      .select("topic_id, mastery_level")
      .eq("user_id", userId),
    supabase
      .from("boss_fight_sessions")
      .select("episode_id")
      .eq("user_id", userId)
      .eq("passed", true),
  ]);

  const mastery = new Map((masteryRes.data ?? []).map((m) => [m.topic_id, m.mastery_level]));
  const defeated = new Set((bossRes.data ?? []).map((b) => b.episode_id));
  const inOrder = (a: { order_index: number }, b: { order_index: number }) =>
    a.order_index - b.order_index;

  return (coursesRes.data ?? []).map((course) => ({
    id: course.id,
    name: course.theme_name || course.title,
    examDate: course.exam_date,
    examLabel: course.exam_label,
    episodes: [...course.episodes].sort(inOrder).map((episode) => ({
      id: episode.id,
      title: episode.title,
      bossDefeated: defeated.has(episode.id),
      processing: effectiveStatus(episode.status, episode.created_at) === "processing",
      topics: [...episode.topics].sort(inOrder).map((topic) => ({
        id: topic.id,
        title: topic.title,
        masteryLevel: mastery.get(topic.id) ?? 0,
      })),
    })),
  }));
}

async function getGrimoireCount(userId: string): Promise<number> {
  const supabase = createServiceClient();

  const { data: sessions } = await supabase
    .from("quiz_sessions")
    .select("id")
    .eq("user_id", userId);

  if (!sessions || sessions.length === 0) return 0;

  const { data: answers } = await supabase
    .from("quiz_answers")
    .select("question_id, ai_score")
    .in("session_id", sessions.map((s) => s.id));

  if (!answers) return 0;

  const failMap = new Map<string, number>();
  for (const ans of answers) {
    if (ans.ai_score < 0.5) {
      failMap.set(ans.question_id, (failMap.get(ans.question_id) ?? 0) + 1);
    }
  }

  const demonIds = [...failMap.entries()]
    .filter(([, count]) => count >= 2)
    .map(([id]) => id);
  if (demonIds.length === 0) return 0;

  // Soft-replaced questions (migration 019) must not count as live demons —
  // the user already retired them via Regenerate, so the grimoire page
  // hides them. Without this filter the count stays inflated forever.
  const { count: liveDemonCount } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .in("id", demonIds)
    .is("replaced_at", null);

  return liveDemonCount ?? 0;
}

/** Whole days from one study day (YYYY-MM-DD) to another. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tierPreview?: string }>;
}) {
  const { userId, sessionClaims } = await auth();
  if (!userId) redirect("/sign-in");

  // Dev-only preview hook: `/dashboard?tierPreview=1` mounts the 6-tier
  // visual grid above the regular dashboard.
  const sp = await searchParams;
  const showTierPreview = sp?.tierPreview === "1";

  const email = (sessionClaims?.email as string) || "";
  const name =
    ((sessionClaims?.firstName as string) || "") +
    " " +
    ((sessionClaims?.lastName as string) || "");

  const dbUser = await getOrCreateUser(userId, email, name.trim() || "Adventurer");
  if (!dbUser) redirect("/sign-in");

  const timeZone = await getStudyTimeZone();
  const today = studyDayIn(timeZone);

  const [courses, recentAchievements, curriculum, dueReviewTitles, demonCount, runesDue, progress, activity] = await Promise.all([
    getUserCourses(dbUser.id),
    getRecentAchievements(dbUser.id),
    getCurriculum(dbUser.id),
    getDueReviewTitles(dbUser.id),
    getGrimoireCount(dbUser.id),
    getRunesDue(dbUser.id),
    getProgressCounts(dbUser.id),
    getDailyActivity(createServiceClient(), dbUser.id, timeZone),
  ]);

  const totalXp = dbUser.total_xp || 0;
  const level = calculateLevel(totalXp);
  const xpProgress = xpProgressInCurrentLevel(totalXp);
  const streak = dbUser.current_streak || 0;
  const freezes = dbUser.streak_freeze_tokens || 0;

  const lastStudyDate =
    typeof dbUser.last_study_date === "string"
      ? dbUser.last_study_date.slice(0, 10)
      : null;
  const studiedToday = lastStudyDate === today;
  const streakAtRisk =
    streak > 0 && !studiedToday && lastStudyDate === previousDay(today);

  const quest = buildTodaysQuest({
    today,
    courses: curriculum,
    dueReviewTitles,
    runesDueCount: runesDue.count,
    runeTopicTitles: runesDue.titles,
    demonCount,
    finished: activity.finished,
  });

  // The mountain is the climb to the nearest exam. Without an exam date it
  // stands for every course together.
  const examCourse = quest.exam ? curriculum.find((c) => c.id === quest.exam?.courseId) : undefined;
  const climb = countTopics(examCourse ? [examCourse] : curriculum);
  const questDone = quest.steps.length > 0 && !quest.next;

  // First-run gate: WelcomeModal mounts only when this user has never
  // dismissed it. A server flag, so another device does not show it again.
  const showWelcomeModal = !dbUser.onboarding_completed_at;

  const banner = (
    <CampBanner
      name={dbUser.name || "Adventurer"}
      level={level}
      xp={xpProgress}
      streak={streak}
      freezes={freezes}
      exam={quest.exam}
      climb={climb}
    />
  );
  const runtime = (
    <CampRuntime
      fire={fireLevel(streak)}
      freezes={freezes}
      lit={litLanterns(climb.mastered, climb.total)}
      exam={quest.exam !== null}
      questDone={questDone}
    />
  );

  // A new (or just emptied) account has nothing to put in the quest, the
  // trails or the trophies: the camp stands ready and points at the upload.
  if (courses.length === 0) {
    return (
      <>
        {showWelcomeModal && <WelcomeModal />}
        <div className="pxa pxa-page">
          {banner}
          <div className="wrap dash">
            <CampFirst />
          </div>
          {runtime}
        </div>
      </>
    );
  }

  const curriculumById = new Map(curriculum.map((course) => [course.id, course]));
  const courseCards: CampCourseCard[] = courses.map((course) => {
    const daysLeft = course.exam_date ? daysBetween(today, course.exam_date) : -1;
    return {
      id: course.id,
      name: course.theme_name || course.title,
      title: course.title,
      status: effectiveStatus(course.status, course.created_at),
      exam: daysLeft >= 0 ? { label: course.exam_label || "Exam", daysLeft } : null,
      curriculum: curriculumById.get(course.id) ?? null,
    };
  });

  return (
    <>
      {showWelcomeModal && <WelcomeModal />}

      <div className="pxa pxa-page">
        {/* Dev-only: the six level tiers side by side, query-param gated. */}
        {showTierPreview && (
          <div className="wrap" style={{ paddingBlock: 24 }}>
            <TierPreviewGrid />
          </div>
        )}

        {banner}

        <div className="wrap dash">
          <div className="dash-main">
            {/* Today's quest: the page's one main action. */}
            <CampQuest
              quest={quest}
              activity={activity}
              streak={streak}
              streakAtRisk={streakAtRisk}
              fallbackHref={`/dashboard/courses/${courses[0].id}`}
              hasTopics={curriculum.some((c) => c.episodes.some((e) => e.topics.length > 0))}
            />
            <CampSide
              streak={streak}
              studiedToday={studiedToday}
              freezes={freezes}
              topicsMastered={progress.topicsMastered}
              sessionsCompleted={progress.sessionsCompleted}
              totalXp={totalXp}
            />
          </div>

          <CampTrails courses={courseCards} />

          <CampTrophies
            trophies={recentAchievements.flatMap((ua) =>
              ua.achievements
                ? [{
                    id: ua.id,
                    slug: ua.achievements.slug,
                    name: ua.achievements.name,
                    description: ua.achievements.description,
                    earnedAt: ua.earned_at,
                  }]
                : [],
            )}
          />
        </div>

        {runtime}
      </div>
    </>
  );
}
