import { describe, expect, it } from "vitest";
import { buildTodaysQuest, listLessons, type CurriculumCourse, type TodaysQuestInput } from "./todays-quest";

const topic = (id: string, masteryLevel: number) => ({ id, title: `Topic ${id}`, masteryLevel });

function course(id: string, levels: number[], extra: Partial<CurriculumCourse> = {}): CurriculumCourse {
  return {
    id,
    name: `Course ${id}`,
    examDate: null,
    examLabel: null,
    episodes: [
      {
        id: `${id}-e1`,
        title: `Episode ${id}`,
        bossDefeated: false,
        topics: levels.map((l, i) => topic(`${id}${i + 1}`, l)),
      },
    ],
    ...extra,
  };
}

const base: TodaysQuestInput = {
  today: "2027-01-01",
  courses: [course("a", [2, 1, 0])],
  dueReviewTitles: [],
  runesDueCount: 0,
  runeTopicTitles: [],
  demonCount: 0,
  finished: { review: false, runes: false, lesson: null },
};

describe("buildTodaysQuest", () => {
  it("orders review, runes, then one lesson, and points at the first", () => {
    const quest = buildTodaysQuest({ ...base, dueReviewTitles: ["X", "Y"], runesDueCount: 12 });
    expect(quest.steps.map((s) => s.kind)).toEqual(["review", "runes", "learn"]);
    expect(quest.next?.href).toBe("/dashboard/review");
    expect(quest.minutesLeft).toBe(6 + 2 + 15);
  });

  it("caps each step at one session", () => {
    const quest = buildTodaysQuest({
      ...base,
      dueReviewTitles: Array.from({ length: 23 }, (_, i) => `T${i}`),
      runesDueCount: 200,
    });
    expect(quest.steps[0].label).toBe("Review 5 topics");
    expect(quest.steps[1].label).toBe("Drill 30 runes");
  });

  it("ticks a finished step even when more is due, and offers the rest as extra", () => {
    const quest = buildTodaysQuest({
      ...base,
      dueReviewTitles: ["X"],
      finished: { ...base.finished, review: true },
    });
    expect(quest.steps[0].done).toBe(true);
    expect(quest.next?.kind).toBe("learn");
    expect(quest.extras[0].label).toBe("Review 1 more topic");
  });

  it("is complete once every step is done", () => {
    const quest = buildTodaysQuest({
      ...base,
      finished: { review: true, runes: true, lesson: { kind: "topic", title: "T", href: "/t" } },
    });
    expect(quest.steps).toHaveLength(3);
    expect(quest.next).toBeNull();
    expect(quest.minutesLeft).toBe(0);
  });

  it("has no steps when everything is mastered and nothing is due", () => {
    const done = course("a", [2, 3]);
    done.episodes[0].bossDefeated = true;
    expect(buildTodaysQuest({ ...base, courses: [done] }).steps).toEqual([]);
  });

  it("counts exam days from the study day and ignores past exams", () => {
    const soon = course("b", [0, 2], { examDate: "2027-01-13", examLabel: "Final" });
    const past = course("c", [0], { examDate: "2026-07-28" });
    expect(buildTodaysQuest({ ...base, courses: [past, soon] }).exam).toMatchObject({
      label: "Final",
      daysLeft: 12,
      topicsLeft: 1,
    });
    expect(buildTodaysQuest({ ...base, courses: [past] }).exam).toBeNull();
  });
});

describe("listLessons", () => {
  it("says learn for new topics and strengthen for weak ones", () => {
    expect(listLessons(base.courses, base.today).map((l) => [l.title, l.isNew])).toEqual([
      ["Topic a2", false],
      ["Topic a3", true],
    ]);
  });

  it("offers the boss only after every topic in its episode is mastered", () => {
    expect(listLessons([course("a", [2, 2])], base.today)).toMatchObject([
      { kind: "boss", href: "/dashboard/courses/a/boss/prep/a-e1" },
    ]);
  });

  it("puts remaining topics ahead of a ready boss, and offers the boss as an extra", () => {
    const two = course("a", [2, 2]);
    two.episodes.push({ id: "a-e2", title: "Episode 2", bossDefeated: false, topics: [topic("z", 0)] });
    expect(listLessons([two], base.today).map((l) => l.kind)).toEqual(["topic", "boss"]);
    const quest = buildTodaysQuest({ ...base, courses: [two] });
    expect(quest.next?.kind).toBe("learn");
    expect(quest.extras.map((e) => e.kind)).toEqual(["boss"]);
  });

  it("puts the nearest exam first and past exams last", () => {
    const order = listLessons(
      [
        course("past", [0], { examDate: "2026-12-31" }),
        course("none", [0]),
        course("later", [0], { examDate: "2027-02-01" }),
        course("today", [0], { examDate: "2027-01-01" }),
      ],
      base.today,
    ).map((l) => l.courseName);
    expect(order).toEqual(["Course today", "Course later", "Course none", "Course past"]);
  });
});
