import { describe, it, expect } from "vitest";
import { buildSessionResult, type SavedAnswerRow } from "./session-results";
import { resolveMasteryLevel } from "./xp";

const questions = ["a", "b", "c", "d"].map((id) => ({
  id,
  type: "mcq" as const,
  content: `Question ${id}`,
}));
const answer = (id: string, score: number | string, minute: number): SavedAnswerRow => ({
  question_id: id,
  user_answer: "x",
  ai_score: score,
  ai_feedback: "ok",
  answered_at: `2026-01-01T10:0${minute}:00Z`,
});

describe("buildSessionResult", () => {
  it("scores unanswered questions as 0 but leaves them out of the SM-2 rows", () => {
    const r = buildSessionResult(questions, [answer("a", 1, 1), answer("b", 1, 2)]);
    expect(r.scorePct).toBe(50);
    expect(r.correctCount).toBe(2);
    expect(r.answers).toHaveLength(4);
    expect(r.answeredRows).toHaveLength(2);
  });

  it("counts a question answered twice once, using the latest answer", () => {
    const r = buildSessionResult(questions, [answer("a", 0, 3), answer("a", 1, 1)]);
    expect(r.answers[0].score).toBe(0);
    expect(r.answeredRows).toHaveLength(1);
  });

  it("ignores answers to questions that are not in the session", () => {
    const r = buildSessionResult(questions, [answer("elsewhere", 1, 1)]);
    expect(r.scorePct).toBe(0);
    expect(r.maxCombo).toBe(0);
  });

  it("derives the combo from the order answers were given", () => {
    const r = buildSessionResult(questions, [
      answer("d", 1, 1),
      answer("a", 0.7, 2),
      answer("c", 0.6, 3),
      answer("b", 1, 4),
    ]);
    expect(r.maxCombo).toBe(2);
  });

  it("accepts numeric columns returned as strings", () => {
    expect(buildSessionResult(questions.slice(0, 1), [answer("a", "0.900", 1)]).scorePct).toBeCloseTo(90);
  });

  it("handles a session with no questions", () => {
    expect(buildSessionResult([], []).scorePct).toBe(0);
  });
});

describe("resolveMasteryLevel", () => {
  const perfect = { sessions: 4, lastScore: 1, consecutiveGoodScores: 3 };
  it("never lowers a level earned through bosses or reviews", () => {
    expect(resolveMasteryLevel(5, perfect)).toBe(5);
    expect(resolveMasteryLevel(4, { ...perfect, lastScore: 0.2, consecutiveGoodScores: 0 })).toBe(4);
  });
  it("still raises the level when the quiz earns it", () => {
    expect(resolveMasteryLevel(1, perfect)).toBe(3);
    expect(resolveMasteryLevel(0, { sessions: 1, lastScore: 0.1, consecutiveGoodScores: 0 })).toBe(1);
  });
});
