/**
 * The dashboard's camp scene and trail cards: how the student's numbers turn
 * into what is drawn. Pure functions; the drawing itself is in
 * components/dashboard/camp/runtime.ts.
 */
import { levelTierIndex } from "@/lib/xp";
import { isRTLText } from "@/lib/utils";
import { MASTERED_LEVEL, type CurriculumCourse } from "@/lib/todays-quest";

export { MASTERED_LEVEL };

/** Lanterns on the mountain path. */
export const CAMP_LANTERNS = 8;

/** How big the campfire burns: 0 cold, 1 small, 2 steady, 3 tall. */
export type FireLevel = 0 | 1 | 2 | 3;

export function fireLevel(streakDays: number): FireLevel {
  if (streakDays <= 0) return 0;
  if (streakDays < 3) return 1;
  return streakDays < 7 ? 2 : 3;
}

/**
 * Lit lanterns for a share of topics mastered. Never rounded up: the last
 * lantern lights only when every topic is mastered.
 */
export function litLanterns(mastered: number, total: number): number {
  if (total <= 0 || mastered <= 0) return 0;
  return Math.floor((Math.min(mastered, total) / total) * CAMP_LANTERNS);
}

/** The crest a level wears: one of six, by tier (public/home/crest0-5.png). */
export function crestSrc(level: number): string {
  return `/home/crest${levelTierIndex(level)}.png`;
}

/** "1 topic", "3 topics". */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "today", "tomorrow", "in 12 days". */
export function whenInDays(days: number): string {
  return days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
}

export type CampEpisode = CurriculumCourse["episodes"][number] & {
  /** The upload is still being read, so there are no topics to show yet. */
  processing?: boolean;
};
export type CampCourse = Omit<CurriculumCourse, "episodes"> & { episodes: CampEpisode[] };

export function countTopics(courses: CampCourse[]): { mastered: number; total: number } {
  const topics = courses.flatMap((course) => course.episodes.flatMap((e) => e.topics));
  return {
    mastered: topics.filter((t) => t.masteryLevel >= MASTERED_LEVEL).length,
    total: topics.length,
  };
}

/** One marker on a course's trail strip, in walking order. */
export type TrailItem =
  | { kind: "topic"; level: number; next: boolean }
  | { kind: "boss"; state: "defeated" | "ready" | "ahead" }
  | { kind: "drawing" };

export interface Trail {
  items: TrailItem[];
  /** Hebrew and other right-to-left courses are walked from the right. */
  rtl: boolean;
  mastered: number;
  total: number;
  /** The first topic that is not mastered yet: where the walker stands. */
  nextTitle: string | null;
  /** 1-based number of the first chapter still being read, or null. */
  drawingChapter: number | null;
}

/** What a trail strip needs to draw itself: handed to the canvas as JSON. */
export type TrailStrip = Pick<Trail, "items" | "rtl">;

export function buildTrail(course: CampCourse): Trail {
  const items: TrailItem[] = [];
  let nextTitle: string | null = null;
  let drawingChapter: number | null = null;

  course.episodes.forEach((episode, index) => {
    if (episode.topics.length === 0) {
      if (episode.processing) {
        items.push({ kind: "drawing" });
        drawingChapter ??= index + 1;
      }
      return;
    }
    for (const topic of episode.topics) {
      const next = nextTitle === null && topic.masteryLevel < MASTERED_LEVEL;
      if (next) nextTitle = topic.title;
      items.push({ kind: "topic", level: Math.max(0, Math.min(5, topic.masteryLevel)), next });
    }
    const cleared = episode.topics.every((t) => t.masteryLevel >= MASTERED_LEVEL);
    items.push({
      kind: "boss",
      state: episode.bossDefeated ? "defeated" : cleared ? "ready" : "ahead",
    });
  });

  const { mastered, total } = countTopics([course]);
  return { items, rtl: isRTLText(course.name), mastered, total, nextTitle, drawingChapter };
}
