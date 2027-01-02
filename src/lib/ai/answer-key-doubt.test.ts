import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
  },
}));

import { gradeOpenAnswer } from "./grade-answer";
import { gradeExamAnswer } from "./grade-exam-answer";

const graded = (answer_key_problem: string) => ({
  content: [
    { type: "tool_use", input: { own_solution: "s", answer_key_problem, score: 0.9, feedback: "יפה." } },
  ],
});
const graders = {
  quiz: () =>
    gradeOpenAnswer({ question: "q", modelAnswer: "m", explanation: "r", studentAnswer: "תשובה שלי", topicTitle: "t" }),
  exam: () =>
    gradeExamAnswer({ question: "q", modelAnswer: "m", marks: 5, studentAnswer: "תשובה שלי", mode: "timed" }),
};

describe.each(Object.entries(graders))("the %s grader", (_name, grade) => {
  beforeEach(() => {
    vi.stubEnv("CLAUDE_API_KEY", "test");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("solves the question before it scores", async () => {
    create.mockResolvedValue(graded(""));
    await grade();
    const { input_schema } = create.mock.lastCall![0].tools[0];
    expect(Object.keys(input_schema.properties)).toEqual([
      "own_solution",
      "answer_key_problem",
      "score",
      "feedback",
    ]);
  });

  it("returns plain feedback when the saved answer is right", async () => {
    create.mockResolvedValue(graded(" "));
    await expect(grade()).resolves.toEqual({ score: 0.9, feedback: "יפה." });
  });

  it("fails instead of saving a grade when the reply was cut off before the score", async () => {
    create.mockResolvedValue({
      stop_reason: "max_tokens",
      content: [{ type: "tool_use", input: { own_solution: "long" } }],
    });
    await expect(grade()).rejects.toThrow("no score");
  });

  it("tells the student in their language when the saved answer looks wrong", async () => {
    create.mockResolvedValue(graded("האוטומט מקבל גם את 10."));
    expect((await grade()).feedback).toBe(
      "יפה.\n\n**ייתכן שהתשובה השמורה שגויה.** האוטומט מקבל גם את 10."
    );
  });
});
