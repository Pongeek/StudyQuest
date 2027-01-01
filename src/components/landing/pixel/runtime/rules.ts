// The numbers the homepage demo shows, taken from the app's own rules in
// lib/xp.ts so the page can never promise something the app does not do.

import {
  LEVEL_TIERS,
  XP_REWARDS,
  calculateBossFightXp,
  calculateLevel,
  xpForLevel,
  xpForNextLevel,
} from "@/lib/xp";

/** XP for the practice question in the lecture-to-quest section: one multiple-choice answer. */
export const PRACTICE_XP = XP_REWARDS.mcq_correct;

/** XP for each correct answer in a boss fight. */
export const BOSS_HIT_XP = XP_REWARDS.boss_mcq_correct;

/**
 * A boss fight is won at this score. The app decides it in
 * app/api/boss-fight/[sessionId]/complete/route.ts (`scorePct >= 70`), which
 * has no shared constant to import yet.
 */
export const BOSS_PASS_PERCENT = 70;

export interface BossResult {
  total: number;
  /** XP from the hits alone. */
  hitsXp: number;
  /** The flat reward for finishing the fight. */
  finishXp: number;
  /** The extra XP for a flawless fight, or 0. */
  flawlessXp: number;
  won: boolean;
}

/**
 * What a boss fight of multiple-choice questions pays with `hits` correct
 * answers. The demo leaves out the streak and combo bonuses, so a real fight
 * in the app pays at least this much.
 */
export function bossResult(hits: number, questions: number): BossResult {
  const answers = Array.from({ length: questions }, (_, i) => ({
    type: "mcq" as const,
    score: i < hits ? 1 : 0,
  }));
  const { total, breakdown } = calculateBossFightXp({ answers, streakDays: 0 });
  return {
    total,
    hitsXp: breakdown.base,
    finishXp: breakdown.boss_bonus,
    flawlessXp: breakdown.perfect_bonus ?? 0,
    won: (hits / questions) * 100 >= BOSS_PASS_PERCENT,
  };
}

export interface Rank {
  title: string;
  /** The first level that carries this title. */
  level: number;
}

export const RANKS: readonly Rank[] = LEVEL_TIERS.map((tier) => ({
  title: tier.title,
  level: tier.min,
}));

/** The level at which the top rank starts: the end of the ranks slider. */
export const TOP_LEVEL = RANKS[RANKS.length - 1].level;

/** Index into RANKS for a level. */
export function rankIndex(level: number): number {
  let index = 0;
  RANKS.forEach((rank, i) => {
    if (level >= rank.level) index = i;
  });
  return index;
}

export interface LevelProgress {
  level: number;
  /** Total XP at which this level started. */
  floor: number;
  /** Total XP at which the next level starts. */
  ceiling: number;
}

export function levelProgress(xp: number): LevelProgress {
  const level = calculateLevel(xp);
  return { level, floor: xpForLevel(level), ceiling: xpForNextLevel(level) };
}

export { xpForLevel };
