import { describe, expect, it } from "vitest";
import { XP_REWARDS } from "@/lib/xp";
import { STREAK_MILESTONE_DAYS } from "@/lib/streak";
import { BOSS_HIT_XP, PRACTICE_XP, RANKS, TOP_LEVEL, bossResult, levelProgress, rankIndex } from "./rules";

// The homepage explains the app's rules in words ("Double for a flawless
// fight", "Seven days in a row earns a freeze token"). These tests fail when a
// rule changes, so the copy in PixelHome.tsx gets updated with it.
describe("homepage demo rules", () => {
  it("pays what the page says a three-question boss fight pays", () => {
    expect(bossResult(3, 3)).toEqual({ total: 390, hitsXp: 45, finishXp: 150, flawlessXp: 195, won: true });
    expect(bossResult(2, 3)).toMatchObject({ total: 180, flawlessXp: 0, won: false });
    expect(bossResult(0, 3)).toMatchObject({ total: 150, won: false });
  });

  it("matches the numbers written out in the copy", () => {
    expect(PRACTICE_XP).toBe(10);
    expect(BOSS_HIT_XP).toBe(15);
    expect(XP_REWARDS.boss_completion_flat).toBe(150);
    expect(XP_REWARDS.boss_perfect_multiplier).toBe(2); // "Double for a flawless fight"
    expect(STREAK_MILESTONE_DAYS).toBe(7); // "Seven days in a row earns a freeze token"
  });

  it("names the six ranks and where each starts", () => {
    expect(RANKS.map((rank) => `${rank.title} ${rank.level}`)).toEqual([
      "Novice 1",
      "Apprentice 5",
      "Adept 10",
      "Expert 20",
      "Master 35",
      "Sage 50",
    ]);
    expect(TOP_LEVEL).toBe(50);
    expect(rankIndex(4)).toBe(0);
    expect(rankIndex(5)).toBe(1);
  });

  it("places demo XP on the real level curve", () => {
    expect(levelProgress(390)).toEqual({ level: 2, floor: 100, ceiling: 400 });
    expect(levelProgress(400).level).toBe(3);
  });
});
