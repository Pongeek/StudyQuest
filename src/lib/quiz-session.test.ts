import { describe, expect, it } from "vitest";
import {
  answeredCount, createSession, dotStatus, gradeAnswer, isChoice, levelUpFrom, moveTo,
  patchAnswer, readyAnswer, sessionResults, splitOption, swapQuestion,
} from "./quiz-session";
import { calculateLevel } from "./xp";

const mcq = (id: string) => ({ id, type: "mcq" as const, content: id, options: ["A. Yes", "B. No"] });
const open = (id: string) => ({ id, type: "open" as const, content: id, options: null });
const start = () => createSession([mcq("q1"), open("q2"), mcq("q3")]);
const grade = (score: number) => ({ score, feedback: "note", answerId: "a" });

describe("moving between questions", () => {
  it("marks an unanswered question as skipped, but not an answered one", () => {
    let s = moveTo(start(), 2);
    expect([s.index, s.direction]).toEqual([2, 1]);
    expect(dotStatus(s, 0, true)).toBe("skipped");
    expect(dotStatus(s, 1, true)).toBe("unanswered");
    s = moveTo(gradeAnswer(s, "q3", grade(1)), 0);
    expect(s.direction).toBe(-1);
    expect(dotStatus(s, 2, true)).toBe("correct");
  });

  it("ignores moves that lead nowhere", () => {
    const s = start();
    expect(moveTo(s, -1)).toBe(s);
    expect(moveTo(s, 0)).toBe(s);
    expect(moveTo(s, 3)).toBe(s);
  });
});

describe("grading", () => {
  it("shows right and wrong only when the mode reveals results", () => {
    const s = moveTo(gradeAnswer(start(), "q1", grade(0.4)), 1);
    expect(dotStatus(s, 0, true)).toBe("wrong");
    expect(dotStatus(s, 0, false)).toBe("answered");
  });

  it("counts a combo up and remembers the best one", () => {
    let s = gradeAnswer(start(), "q1", grade(1));
    s = gradeAnswer(s, "q2", grade(0.7));
    expect([s.combo, s.maxCombo]).toEqual([2, 2]);
    s = gradeAnswer(s, "q3", grade(0.69));
    expect([s.combo, s.maxCombo]).toEqual([0, 2]);
  });

  it("lists every question in the results and scores blanks 0", () => {
    let s = patchAnswer(start(), "q1", { selectedOption: "A. Yes" });
    s = gradeAnswer(patchAnswer(s, "q2", { text: "not sent" }), "q1", grade(1));
    expect(answeredCount(s)).toBe(1);
    expect(sessionResults(s).map((r) => [r.userAnswer, r.score, r.feedback])).toEqual([
      ["A. Yes", 1, "note"], ["", 0, "Unanswered"], ["", 0, "Unanswered"],
    ]);
  });
});

it("says so when the answer was only a drawing", () => {
  const s = patchAnswer(start(), "q2", { image: new File(["x"], "drawing.png") });
  expect(sessionResults(gradeAnswer(s, "q2", grade(0.9)))[1].userAnswer).toBe("Answered with a drawing.");
});

describe("answers ready to send", () => {
  const blank = start().answers.q2;
  const image = new File(["x"], "drawing.png");

  it("needs a choice, or a few letters, or a drawing", () => {
    expect(readyAnswer(mcq("q"), blank)).toBeNull();
    expect(readyAnswer(mcq("q"), { ...blank, selectedOption: "B. No", text: "stale", image })).toEqual({ text: "B. No", image: null });
    expect(readyAnswer(open("q"), { ...blank, text: "  ab " })).toBeNull();
    expect(readyAnswer(open("q"), { ...blank, text: " abc " })).toEqual({ text: "abc", image: null });
    expect(readyAnswer(open("q"), { ...blank, image })).toEqual({ text: "", image });
  });

  it("lets a multiple-choice question without options be answered in writing", () => {
    expect(isChoice({ ...mcq("q"), options: [] })).toBe(false);
    expect(readyAnswer({ ...mcq("q"), options: null }, { ...blank, text: "four" })).toEqual({ text: "four", image: null });
  });
});

it("swaps a regenerated question in place and keeps what it does not replace", () => {
  const questions = [{ ...mcq("q1"), topicId: "t1" }, { ...mcq("q2"), topicId: "t2" }];
  const s = swapQuestion(patchAnswer(createSession(questions), "q1", { selectedOption: "A. Yes" }), "q1", { id: "new", content: "fresh" });
  expect(s.questions[0]).toMatchObject({ id: "new", content: "fresh", topicId: "t1" });
  expect(Object.keys(s.answers).sort()).toEqual(["new", "q2"]);
  expect(s.answers.new).toMatchObject({ selectedOption: null, visited: true });
});

it("keeps a question that was graded while its replacement was being written", () => {
  const questions = [mcq("q1"), mcq("q2")];
  const graded = gradeAnswer(createSession(questions), "q1", { score: 1, feedback: "" });
  expect(swapQuestion(graded, "q1", { id: "new", content: "fresh" })).toBe(graded);
});

it("splits an option into letter and text", () => {
  expect(splitOption("C. NFA states", 0)).toEqual({ letter: "C", body: "NFA states" });
  expect(splitOption("Every NFA", 1)).toEqual({ letter: "B", body: "Every NFA" });
});

it("celebrates a level-up only when the level changes", () => {
  expect(levelUpFrom(1000, 0)).toBeNull();
  const up = levelUpFrom(0, 50_000)!;
  expect(up.toLevel).toBe(calculateLevel(50_000));
  expect(up.newRank).toBeTruthy();
});
