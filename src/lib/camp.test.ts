import { describe, expect, it } from "vitest";
import { buildTrail, countTopics, crestSrc, fireLevel, litLanterns, type CampCourse } from "./camp";

const course = (episodes: CampCourse["episodes"], name = "Automata"): CampCourse => ({
  id: "c1", name, examDate: null, examLabel: null, episodes,
});
const topic = (masteryLevel: number, title = `t${masteryLevel}`) => ({ id: title, title, masteryLevel });

describe("fireLevel", () => {
  it("is cold without a streak and tallest from a week on", () => {
    expect([0, 1, 2, 3, 6, 7, 40].map(fireLevel)).toEqual([0, 1, 1, 2, 2, 3, 3]);
  });
});

describe("litLanterns", () => {
  it("never rounds up, so the last lantern means everything is mastered", () => {
    expect(litLanterns(0, 7)).toBe(0);
    expect(litLanterns(4, 7)).toBe(4);
    expect(litLanterns(6, 7)).toBe(6);
    expect(litLanterns(7, 7)).toBe(8);
    expect(litLanterns(99, 100)).toBe(7);
  });
  it("is dark when there are no topics", () => {
    expect(litLanterns(0, 0)).toBe(0);
  });
});

describe("crestSrc", () => {
  it("follows the six level tiers", () => {
    expect([1, 4, 5, 9, 10, 20, 35, 50, 120].map(crestSrc)).toEqual(
      [0, 0, 1, 1, 2, 3, 4, 5, 5].map((n) => `/home/crest${n}.png`),
    );
  });
});

describe("buildTrail", () => {
  it("puts the walker on the first topic that is not mastered", () => {
    const trail = buildTrail(
      course([
        { id: "e1", title: "One", bossDefeated: true, topics: [topic(4), topic(2)] },
        { id: "e2", title: "Two", bossDefeated: false, topics: [topic(1, "Grammars"), topic(0)] },
      ]),
    );
    expect(trail.items).toEqual([
      { kind: "topic", level: 4, next: false },
      { kind: "topic", level: 2, next: false },
      { kind: "boss", state: "defeated" },
      { kind: "topic", level: 1, next: true },
      { kind: "topic", level: 0, next: false },
      { kind: "boss", state: "ahead" },
    ]);
    expect(trail.nextTitle).toBe("Grammars");
    expect([trail.mastered, trail.total]).toEqual([2, 4]);
  });

  it("marks a boss ready once every topic of its chapter is mastered", () => {
    const trail = buildTrail(course([{ id: "e1", title: "One", bossDefeated: false, topics: [topic(2), topic(3)] }]));
    expect(trail.items.at(-1)).toEqual({ kind: "boss", state: "ready" });
    expect(trail.nextTitle).toBeNull();
  });

  it("shows a chapter that is still being read, and skips an empty one that is not", () => {
    const trail = buildTrail(
      course([
        { id: "e1", title: "One", bossDefeated: false, topics: [topic(0)] },
        { id: "e2", title: "Failed", bossDefeated: false, topics: [] },
        { id: "e3", title: "Three", bossDefeated: false, topics: [], processing: true },
      ]),
    );
    expect(trail.items.map((item) => item.kind)).toEqual(["topic", "boss", "drawing"]);
    expect(trail.drawingChapter).toBe(3);
  });

  it("walks a Hebrew course from the right", () => {
    expect(buildTrail(course([], "אלגוריתמים")).rtl).toBe(true);
    expect(buildTrail(course([])).rtl).toBe(false);
  });
});

describe("countTopics", () => {
  it("adds up every course", () => {
    const one = course([{ id: "e1", title: "One", bossDefeated: false, topics: [topic(2), topic(0)] }]);
    expect(countTopics([one, one])).toEqual({ mastered: 2, total: 4 });
  });
});
