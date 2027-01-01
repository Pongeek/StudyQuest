import { auth } from "@clerk/nextjs/server";
import { redirect } from "next/navigation";
import Link from "next/link";
import { createServiceClient } from "@/lib/supabase/server";
import {
  BookOpen, Plus, Sparkles, Swords, Map as MapIcon, Crown, Trophy,
  // Course-tile subject sigils — see src/lib/course-subject-icon.ts
  Workflow, Code2, Compass, Atom, FlaskConical, Leaf, Languages, Scroll,
  TrendingUp, Brain, Sword,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDueReviewTopics } from "@/lib/review-queue";
import {
  countDueRunes,
  getDueRuneCards,
} from "@/lib/runes-queue";
import TodaysQuestCard from "@/components/dashboard/TodaysQuestCard";
import DashboardHeroCard from "@/components/dashboard/DashboardHeroCard";
import WelcomeModal from "@/components/dashboard/WelcomeModal";
import EmptyDashboardHero from "@/components/dashboard/EmptyDashboardHero";
import TierPreviewGrid from "@/components/dashboard/TierPreviewGrid";
import { cn } from "@/lib/utils";
import { calculateLevel, xpProgressInCurrentLevel } from "@/lib/xp";
import { previousDay, studyDayIn } from "@/lib/study-day";
import { getStudyTimeZone } from "@/lib/study-day-server";
import { getDailyActivity } from "@/lib/daily-activity";
import { buildTodaysQuest, type CurriculumCourse } from "@/lib/todays-quest";
import { effectiveStatus } from "@/lib/processing-status";
import {
  getCourseSubjectIcon,
  type CourseSubjectIcon,
} from "@/lib/course-subject-icon";

// Subject-icon sigil registry — one Lucide component per subject. Resolved
// from the helper's string return so the helper stays React-free (pure
// data, easy to unit-test).
const SUBJECT_ICON: Record<CourseSubjectIcon, typeof Workflow> = {
  Workflow,
  Code2,
  Compass,
  Atom,
  FlaskConical,
  Leaf,
  Languages,
  Scroll,
  TrendingUp,
  Brain,
  Sword,
};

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
 * Lifetime counts for the hero tiles and course cards. "Mastered" means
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
async function getCurriculum(userId: string): Promise<CurriculumCourse[]> {
  const supabase = createServiceClient();
  const [coursesRes, masteryRes, bossRes] = await Promise.all([
    supabase
      .from("courses")
      .select(
        "id, title, theme_name, exam_date, exam_label, episodes(id, title, order_index, topics(id, title, order_index))"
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

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tierPreview?: string }>;
}) {
  const { userId, sessionClaims } = await auth();
  if (!userId) redirect("/sign-in");

  // Dev-only preview hook — `/dashboard?tierPreview=1` mounts the 6-tier
  // visual grid above the regular dashboard. Strip the wiring before
  // shipping if you want to keep it dev-private; for now it's gated on
  // the query param so it never leaks into the normal UX.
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

  const level = calculateLevel(dbUser.total_xp || 0);
  const xpProgress = xpProgressInCurrentLevel(dbUser.total_xp || 0);
  const streak = dbUser.current_streak || 0;
  const isHotStreak = streak >= 7;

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

  // First-run gate — WelcomeModal mounts only when this user has never
  // dismissed/completed the modal. Server-truth flag means signing in on
  // another device won't re-show it once they've seen it.
  const showWelcomeModal = !dbUser.onboarding_completed_at;

  // Brand-new (or just-emptied) account → swap the entire dashboard for
  // the EmptyDashboardHero. None of the regular widgets (today's quest,
  // hero card, etc.) have meaningful data at zero courses;
  // showing them would just look broken.
  if (courses.length === 0) {
    return (
      <div className="space-y-8">
        {showWelcomeModal && <WelcomeModal />}
        <EmptyDashboardHero />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {showWelcomeModal && <WelcomeModal />}

      {/* Dev-only — six-tier visual preview grid, query-param gated. */}
      {showTierPreview && <TierPreviewGrid />}

      {/* ── Today's quest ── the page's one main action. */}
      <TodaysQuestCard
        quest={quest}
        activity={activity}
        streak={streak}
        streakAtRisk={streakAtRisk}
        fallbackHref={`/dashboard/courses/${courses[0].id}`}
        hasTopics={curriculum.some((c) => c.episodes.some((e) => e.topics.length > 0))}
      />

      {/* ── Hero Stats Bar ── */}
      <DashboardHeroCard
        level={level}
        xpProgress={xpProgress}
        dbUser={dbUser}
        topicsMastered={progress.topicsMastered}
        sessionsCompleted={progress.sessionsCompleted}
        streak={streak}
        isHotStreak={isHotStreak}
      />

      {/* ── Your Realm (Courses) ── */}
      <section
        aria-labelledby="your-realm-heading"
        className="biome-realm animate-slide-up"
        style={{ animationDelay: "0.3s" }}
      >
        <header className="flex items-center gap-4 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center">
              <MapIcon className="w-4 h-4 text-slate-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="your-realm-heading"
                className="text-lg sm:text-xl font-bold leading-none text-white tracking-tight"
              >
                Your Realm
              </h2>
              <p className="text-[13px] text-slate-500 mt-1">
                {courses.length} {courses.length === 1 ? "world" : "worlds"} discovered
              </p>
            </div>
          </div>
          {/* Hairline rule — gives the section header structure without a box */}
          <div aria-hidden className="h-px flex-1 bg-gradient-to-r from-white/[0.09] to-transparent" />
        </header>

        {/* Empty-state branch was here — now unreachable because the page
            early-returns to <EmptyDashboardHero/> at courses.length === 0. */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {courses.map((course) => {
              const courseStatus = effectiveStatus(course.status, course.created_at);
              const episodeCount = course.episode_count || 0;
              const topicCount = course.topic_count || 0;
              const completedTopics = progress.masteredByCourse.get(course.id) ?? 0;
              const progressPct =
                topicCount > 0
                  ? Math.min(100, Math.round((completedTopics / topicCount) * 100))
                  : 0;

              const statusConfig =
                courseStatus === "ready"
                  ? {
                      badge: "READY",
                      // Tier B+: pixel-border uses currentColor, so text-green-400
                      // drives both the chip's text and its border tone.
                      className: "text-green-400 bg-green-500/10",
                      nail: "bg-green-400",
                      dot: "bg-green-400",
                      accent:
                        "bg-gradient-to-r from-transparent via-green-400/40 to-transparent",
                      aliveRgb: "34 197 94",
                    }
                  : courseStatus === "processing"
                  ? {
                      badge: "PROCESSING",
                      className: "text-amber-400 bg-amber-500/10 animate-pulse",
                      nail: "bg-amber-400",
                      dot: "bg-amber-400 animate-pulse",
                      accent:
                        "bg-gradient-to-r from-transparent via-amber-400/40 to-transparent",
                      aliveRgb: "245 158 11",
                    }
                  : {
                      badge: "ERROR",
                      className: "text-red-400 bg-red-500/10",
                      nail: "bg-red-400",
                      dot: "bg-red-400",
                      accent:
                        "bg-gradient-to-r from-transparent via-red-400/40 to-transparent",
                      aliveRgb: "239 68 68",
                    };

              const SigilIcon = SUBJECT_ICON[
                getCourseSubjectIcon({
                  title: course.title,
                  themeName: course.theme_name,
                })
              ];

              return (
                <Link key={course.id} href={`/dashboard/courses/${course.id}`}>
                  <div
                    style={{ ["--alive-rgb" as string]: statusConfig.aliveRgb }}
                    className={cn(
                      "rpg-card card-alive widget-elev rounded-xl p-5 cursor-pointer group tilt-card sparkle-hover relative overflow-hidden h-full",
                      courseStatus === "ready" &&
                        "hover:ring-1 hover:ring-green-500/20"
                    )}
                  >
                    {/* Subject sigil — large thematic icon in the bottom-right
                        corner, faded to ~8% white opacity. Purposeful identity
                        (one icon per course's subject) instead of decorative
                        noise. Slight negative inset so the icon clips
                        partially into the corner — feels embedded, not
                        floating. Pointer-events:none keeps the parent Link
                        the click target. See src/lib/course-subject-icon.ts. */}
                    <SigilIcon
                      aria-hidden
                      className="absolute -bottom-3 -right-3 w-24 h-24 text-white opacity-[0.07] pointer-events-none transition-opacity duration-200 group-hover:opacity-[0.10]"
                      strokeWidth={1.5}
                    />

                    {/* Status accent line */}
                    <div className={cn("absolute top-0 inset-x-0 h-0.5", statusConfig.accent)} />

                    {/* Pixel nail corners — status-colored. Ties card to Tier A family. */}
                    <span aria-hidden className={cn("absolute top-1.5 left-1.5 w-1.5 h-1.5 z-[1]", statusConfig.nail)} />
                    <span aria-hidden className={cn("absolute top-1.5 right-1.5 w-1.5 h-1.5 z-[1]", statusConfig.nail)} />
                    <span aria-hidden className={cn("absolute bottom-1.5 left-1.5 w-1.5 h-1.5 z-[1]", statusConfig.nail)} />
                    <span aria-hidden className={cn("absolute bottom-1.5 right-1.5 w-1.5 h-1.5 z-[1]", statusConfig.nail)} />

                    <div className="flex items-start justify-between mb-3">
                      <div
                        className={cn(
                          "w-9 h-9 pixel-border flex items-center justify-center bg-white/[0.04]",
                          courseStatus === "ready" ? "text-indigo-400" : "text-slate-500"
                        )}
                      >
                        <BookOpen className="w-4 h-4" />
                      </div>
                      <span
                        className={cn(
                          "font-semibold text-xs tracking-wider px-2 py-1 pixel-border inline-flex items-center gap-1.5",
                          statusConfig.className
                        )}
                      >
                        <span
                          className={cn(
                            "w-1.5 h-1.5 rounded-full inline-block",
                            statusConfig.dot
                          )}
                        />
                        {statusConfig.badge}
                      </span>
                    </div>

                    <h3 className="font-bold text-white group-hover:text-indigo-300 transition-colors leading-tight">
                      {course.theme_name || course.title}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                      {course.title}
                    </p>

                    {/* Progress bar */}
                    {courseStatus === "ready" && (
                      <div className="mt-4">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-semibold text-xs tracking-wider text-slate-500">
                            PROGRESS
                          </span>
                          <span className="text-xs font-bold text-indigo-400 tabular-nums">
                            {progressPct}%
                          </span>
                        </div>
                        <div className="w-full h-1.5 bg-white/[0.06] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-indigo-500 rounded-full transition-all duration-700 ease-out"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {/* Zone / Encounter counts */}
                    <div className="flex items-center gap-3 mt-3 text-xs text-slate-600">
                      <span className="flex items-center gap-1">
                        <MapIcon className="w-3 h-3" />
                        {episodeCount} {episodeCount === 1 ? "Zone" : "Zones"}
                      </span>
                      <span className="text-slate-700">/</span>
                      <span className="flex items-center gap-1">
                        <Swords className="w-3 h-3" />
                        {topicCount}{" "}
                        {topicCount === 1 ? "Encounter" : "Encounters"}
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}

            {/* New World Portal card */}
            <Link href="/dashboard/courses/new" className="block h-full">
              <div className="rounded-xl p-5 cursor-pointer group h-full flex flex-col items-center justify-center text-center border border-dashed border-white/[0.09] hover:border-indigo-500/40 hover:bg-white/[0.015] transition-colors duration-200 min-h-[180px]">
                <div className="w-11 h-11 bg-white/[0.04] border border-white/[0.07] rounded-lg flex items-center justify-center mb-3 group-hover:border-indigo-500/30 transition-colors duration-200">
                  <Plus className="w-5 h-5 text-slate-500 group-hover:text-indigo-400 transition-colors" />
                </div>
                <h3 className="text-sm font-semibold text-slate-300 group-hover:text-white transition-colors">
                  Discover New World
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Upload a course to explore
                </p>
              </div>
            </Link>
          </div>
      </section>

      {/* ── Achievements ── */}
      <section
        aria-labelledby="achievements-heading"
        className="biome-achievement animate-slide-up"
        style={{ animationDelay: "0.4s" }}
      >
        <header className="flex items-center gap-4 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-white/[0.04] border border-white/[0.07] flex items-center justify-center">
              <Crown className="w-4 h-4 text-slate-400" />
            </div>
            <div className="min-w-0">
              <h2
                id="achievements-heading"
                className="text-lg sm:text-xl font-bold leading-none text-white tracking-tight"
              >
                Achievements
              </h2>
              <p className="text-[13px] text-slate-500 mt-1">
                {recentAchievements.length > 0
                  ? "Trophies from your journey"
                  : "Your trophy case awaits"}
              </p>
            </div>
          </div>
          {/* Hairline rule — matches the Your Realm header */}
          <div aria-hidden className="h-px flex-1 bg-gradient-to-r from-white/[0.09] to-transparent" />
        </header>

        {recentAchievements.length > 0 ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {recentAchievements.map((ua) => (
              <div
                key={ua.id}
                style={{ ["--alive-rgb" as string]: "245 158 11" }}
                className="rpg-card card-alive widget-elev rounded-xl px-4 py-3.5 flex items-center gap-3.5 transition-colors group relative overflow-hidden"
              >
                {/* Amber accent line — trophy stamp feel */}
                <div className="absolute top-0 inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-amber-400/40 to-transparent" />

                {/* Pixel nail corners — amber, marks the trophy as earned */}
                <span aria-hidden className="absolute top-1.5 left-1.5 w-1.5 h-1.5 bg-amber-400 z-[1]" />
                <span aria-hidden className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-amber-400 z-[1]" />
                <span aria-hidden className="absolute bottom-1.5 left-1.5 w-1.5 h-1.5 bg-amber-400 z-[1]" />
                <span aria-hidden className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 bg-amber-400 z-[1]" />

                <div className="w-10 h-10 pixel-border bg-amber-500/10 text-amber-400 flex items-center justify-center text-xl shrink-0">
                  {ua.achievements?.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">
                    {ua.achievements?.name}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {ua.achievements?.description}
                  </div>
                  {ua.earned_at && (
                    <div className="font-semibold text-xs tracking-wider text-amber-400/70 mt-1">
                      EARNED{" "}
                      {new Date(ua.earned_at)
                        .toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })
                        .toUpperCase()}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="rpg-card rounded-xl p-6 text-center !border-slate-800/60 relative overflow-hidden">
            {/* Muted pixel nails for the empty state — quieter, slate-toned */}
            <span aria-hidden className="absolute top-1.5 left-1.5 w-1.5 h-1.5 bg-slate-700 z-[1]" />
            <span aria-hidden className="absolute top-1.5 right-1.5 w-1.5 h-1.5 bg-slate-700 z-[1]" />
            <span aria-hidden className="absolute bottom-1.5 left-1.5 w-1.5 h-1.5 bg-slate-700 z-[1]" />
            <span aria-hidden className="absolute bottom-1.5 right-1.5 w-1.5 h-1.5 bg-slate-700 z-[1]" />

            <div className="w-12 h-12 pixel-border bg-white/[0.04] text-slate-700 mx-auto mb-3 flex items-center justify-center">
              <Trophy className="w-6 h-6" />
            </div>
            <p className="font-semibold text-xs tracking-wider text-slate-500 mb-2">
              ADVENTURE BEGINS
            </p>
            <p className="text-xs text-slate-600">
              Complete quests to earn your first achievement
            </p>
          </div>
        )}
      </section>

    </div>
  );
}
