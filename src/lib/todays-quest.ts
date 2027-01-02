/**
 * Today's quest: the one study session the dashboard leads with.
 *
 * A quest has up to three steps, in this order: review what is due, drill the
 * due runes, then learn one new or weak thing. A step is done once a matching
 * session was finished on the student's study day, even if more is still due,
 * so the quest always has an end.
 *
 * Pure functions only: the dashboard fetches the data, this decides.
 */
import {
  estimateRuneDrillMinutes,
  MAX_TOPICS_PER_SESSION,
  RUNE_SESSION_CAP,
} from "@/lib/spaced-repetition";

const MINUTES_PER_REVIEW_TOPIC = 3;
const MINUTES_PER_TOPIC = 15;
const MINUTES_PER_BOSS = 12;
/** "Mastered" everywhere in the app. */
export const MASTERED_LEVEL = 2;

export interface CurriculumCourse {
  id: string;
  name: string;
  /** YYYY-MM-DD */
  examDate: string | null;
  examLabel: string | null;
  /** Episodes and topics in curriculum order. */
  episodes: {
    id: string;
    title: string;
    bossDefeated: boolean;
    topics: { id: string; title: string; masteryLevel: number }[];
  }[];
}

export interface Lesson {
  kind: "topic" | "boss";
  /** Topic or episode title. */
  title: string;
  courseName: string;
  isNew: boolean;
  href: string;
}

export type QuestStepKind = "review" | "runes" | "learn" | "boss";

export interface QuestStep {
  kind: QuestStepKind;
  /** "Review 3 topics", "Learn", "Beat the boss of" */
  label: string;
  /** Course content the label refers to; may be in another script. */
  subject: string | null;
  detail: string | null;
  minutes: number;
  href: string;
  done: boolean;
}

export interface QuestExtra {
  kind: "review" | "runes" | "grimoire" | "learn" | "boss";
  label: string;
  subject: string | null;
  href: string;
}

export interface UpcomingExam {
  courseId: string;
  courseName: string;
  label: string;
  daysLeft: number;
  topicsLeft: number;
}

export interface TodaysQuest {
  steps: QuestStep[];
  /** First unfinished step; null when the quest is complete or empty. */
  next: QuestStep | null;
  minutesLeft: number;
  exam: UpcomingExam | null;
  /** Optional training beyond the quest. */
  extras: QuestExtra[];
}

export interface TodaysQuestInput {
  /** The student's study day, YYYY-MM-DD. */
  today: string;
  courses: CurriculumCourse[];
  dueReviewTitles: string[];
  runesDueCount: number;
  runeTopicTitles: string[];
  demonCount: number;
  /** What was finished on the study day. */
  finished: {
    review: boolean;
    runes: boolean;
    /** The topic or boss studied today, if any. */
    lesson: { kind: "topic" | "boss"; title: string; href: string } | null;
  };
}

/** Whole days from one study day (YYYY-MM-DD) to another. */
export function daysUntil(today: string, day: string): number {
  return Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Nearest exam first, then courses without one, then courses whose exam has passed. */
function orderCourses(courses: CurriculumCourse[], today: string): CurriculumCourse[] {
  const rank = (c: CurriculumCourse) => {
    if (!c.examDate) return 1e6;
    const days = daysUntil(today, c.examDate);
    return days < 0 ? 2e6 : days;
  };
  return [...courses].sort((a, b) => rank(a) - rank(b));
}

/**
 * Everything left to learn, best first. Within a course, unmastered topics come
 * before bosses, so a boss the student keeps losing to never blocks new material.
 */
export function listLessons(courses: CurriculumCourse[], today: string): Lesson[] {
  return orderCourses(courses, today).flatMap((course) => {
    const topics: Lesson[] = course.episodes
      .flatMap((e) => e.topics)
      .filter((t) => t.masteryLevel < MASTERED_LEVEL)
      .map((t) => ({
        kind: "topic",
        title: t.title,
        courseName: course.name,
        isNew: t.masteryLevel === 0,
        href: `/dashboard/courses/${course.id}/topics/${t.id}`,
      }));
    const bosses: Lesson[] = course.episodes
      .filter(
        (e) =>
          !e.bossDefeated &&
          e.topics.length > 0 &&
          e.topics.every((t) => t.masteryLevel >= MASTERED_LEVEL),
      )
      .map((e) => ({
        kind: "boss",
        title: e.title,
        courseName: course.name,
        isNew: false,
        href: `/dashboard/courses/${course.id}/boss/prep/${e.id}`,
      }));
    return [...topics, ...bosses];
  });
}

function lessonLabel(lesson: Lesson): string {
  if (lesson.kind === "boss") return "Beat the boss of";
  return lesson.isNew ? "Learn" : "Strengthen";
}

function nextExam(courses: CurriculumCourse[], today: string): UpcomingExam | null {
  const course = orderCourses(courses, today)[0];
  if (!course?.examDate) return null;
  const daysLeft = daysUntil(today, course.examDate);
  if (daysLeft < 0) return null;
  return {
    courseId: course.id,
    courseName: course.name,
    label: course.examLabel || "Exam",
    daysLeft,
    topicsLeft: course.episodes
      .flatMap((e) => e.topics)
      .filter((t) => t.masteryLevel < MASTERED_LEVEL).length,
  };
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function buildTodaysQuest(input: TodaysQuestInput): TodaysQuest {
  const { today, courses, dueReviewTitles, runesDueCount, runeTopicTitles, demonCount, finished } = input;
  const steps: QuestStep[] = [];
  const extras: QuestExtra[] = [];
  const lessons = listLessons(courses, today);

  if (finished.review) {
    steps.push({
      kind: "review", label: "Review due topics", subject: null, detail: null,
      minutes: 0, href: "/dashboard/review", done: true,
    });
    if (dueReviewTitles.length > 0) {
      extras.push({
        kind: "review", label: `Review ${plural(dueReviewTitles.length, "more topic")}`,
        subject: null, href: "/dashboard/review",
      });
    }
  } else if (dueReviewTitles.length > 0) {
    const inSession = dueReviewTitles.slice(0, MAX_TOPICS_PER_SESSION);
    steps.push({
      kind: "review", label: `Review ${plural(inSession.length, "topic")}`, subject: null,
      detail: inSession.join(", "), minutes: inSession.length * MINUTES_PER_REVIEW_TOPIC,
      href: "/dashboard/review", done: false,
    });
  }

  if (finished.runes) {
    steps.push({
      kind: "runes", label: "Drill your runes", subject: null, detail: null,
      minutes: 0, href: "/dashboard/runes", done: true,
    });
    if (runesDueCount > 0) {
      extras.push({
        kind: "runes", label: `Drill ${plural(runesDueCount, "more rune")}`,
        subject: null, href: "/dashboard/runes",
      });
    }
  } else if (runesDueCount > 0) {
    const inSession = Math.min(runesDueCount, RUNE_SESSION_CAP);
    steps.push({
      kind: "runes", label: `Drill ${plural(inSession, "rune")}`, subject: null,
      detail: runeTopicTitles.join(", ") || null, minutes: estimateRuneDrillMinutes(inSession),
      href: "/dashboard/runes", done: false,
    });
  }

  let upcoming = lessons;
  if (finished.lesson) {
    steps.push({
      kind: finished.lesson.kind === "boss" ? "boss" : "learn",
      label: finished.lesson.kind === "boss" ? "Fought the boss of" : "Studied",
      subject: finished.lesson.title, detail: null, minutes: 0,
      href: finished.lesson.href, done: true,
    });
  } else if (lessons.length > 0) {
    const [lesson] = lessons;
    upcoming = lessons.slice(1);
    steps.push({
      kind: lesson.kind === "boss" ? "boss" : "learn",
      label: lessonLabel(lesson), subject: lesson.title, detail: lesson.courseName,
      minutes: lesson.kind === "boss" ? MINUTES_PER_BOSS : MINUTES_PER_TOPIC,
      href: lesson.href, done: false,
    });
  }

  if (demonCount > 0) {
    extras.push({
      kind: "grimoire", label: `Retry ${plural(demonCount, "question")} you keep missing`,
      subject: null, href: "/dashboard/grimoire",
    });
  }
  // One ready boss and one more topic, if there are any.
  const more = [
    upcoming.find((l) => l.kind === "boss"),
    upcoming.find((l) => l.kind === "topic"),
  ].filter((l) => l !== undefined);
  for (const lesson of more) {
    extras.push({
      kind: lesson.kind === "boss" ? "boss" : "learn",
      label: lessonLabel(lesson), subject: lesson.title, href: lesson.href,
    });
  }

  return {
    steps,
    next: steps.find((s) => !s.done) ?? null,
    minutesLeft: steps.reduce((sum, s) => sum + (s.done ? 0 : s.minutes), 0),
    exam: nextExam(courses, today),
    extras,
  };
}
