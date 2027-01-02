import { beforeEach, describe, expect, it, vi } from "vitest";

const stream = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { stream };
  },
}));

import type { CheckableQuestion } from "@/lib/answer-key";
import { checkQuestions } from "./check-questions";

const choice = (n: number): CheckableQuestion => ({
  type: "mcq",
  content: `choice ${n}`,
  options: ["A. one", "B. two"],
  correct_answer: "A. one",
  explanation: "SECRET-EXPLANATION",
});
const open: CheckableQuestion = {
  type: "open",
  content: "prove it",
  correct_answer: "saved proof",
  explanation: "rubric",
};

const reply = (results: unknown[], stop_reason = "end_turn") => ({
  finalMessage: async () => ({
    stop_reason,
    content: [
      { type: "thinking", thinking: "" },
      { type: "text", text: JSON.stringify({ results }) },
    ],
  }),
});
const promptOf = (call: number) => JSON.stringify(stream.mock.calls[call][0].messages);
const soon = () => Date.now() + 120_000;

describe("checkQuestions", () => {
  beforeEach(() => {
    stream.mockReset();
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("does not show the key or the explanation when it solves a choice again", async () => {
    stream.mockReturnValue(reply([{ number: 1, working: "", correct_options: ["A"] }]));
    const [result] = await checkQuestions([choice(1)], { deadline: soon() });
    expect(result.status).toBe("ok");
    expect(promptOf(0)).not.toContain("SECRET-EXPLANATION");
    expect(promptOf(0)).not.toMatch(/correct_answer|saved_answer/);
  });

  it("returns results in the order of the questions, across both kinds and several batches", async () => {
    const questions = [choice(1), open, choice(2), choice(3), choice(4), choice(5)];
    stream.mockImplementation((request) => {
      const prompt = JSON.stringify(request.messages);
      const numbers = [...prompt.matchAll(/number=\\"(\d+)\\"/g)].map((m) => Number(m[1]));
      if (prompt.includes("prove it")) {
        return reply([
          {
            number: 2,
            problems: "gap",
            verdict: "wrong_answer",
            corrected_question: "",
            corrected_answer: "full proof",
            corrected_explanation: "",
          },
        ]);
      }
      // Answers come back in reverse, and question 5 (choice 4) disagrees.
      return reply(
        numbers.reverse().map((number) => ({
          number,
          working: "w",
          correct_options: [number === 5 ? "B" : "A"],
        }))
      );
    });
    const results = await checkQuestions(questions, { deadline: soon() });
    expect(stream).toHaveBeenCalledTimes(3);
    expect(results.map((r) => r.status)).toEqual(["ok", "corrected", "ok", "ok", "rejected", "ok"]);
    expect(results[1].question.correct_answer).toBe("full proof");
  });

  it("does not pay for a second look at a question whose key is broken", async () => {
    const [result] = await checkQuestions([{ ...choice(1), correct_answer: "E. other" }], { deadline: soon() });
    expect(result.status).toBe("rejected");
    expect(stream).not.toHaveBeenCalled();
  });

  it("returns unchecked instead of throwing when the call fails, is cut off or skips a question", async () => {
    for (const broken of [
      { finalMessage: () => Promise.reject(new Error("529 overloaded")) },
      reply([{ number: 1, working: "", correct_options: ["B"] }], "max_tokens"),
      reply([]),
    ]) {
      stream.mockReturnValue(broken);
      const [result] = await checkQuestions([choice(1)], { deadline: soon() });
      expect(result).toMatchObject({ status: "unchecked", question: choice(1) });
    }
  });

  it("starts no call when the time is nearly up", async () => {
    const [result] = await checkQuestions([choice(1)], { deadline: Date.now() + 5_000 });
    expect(result.status).toBe("unchecked");
    expect(stream).not.toHaveBeenCalled();
  });

  it("sends the exam along for both kinds of question", async () => {
    stream.mockReturnValue(reply([]));
    await checkQuestions([open, choice(1)], { deadline: soon(), examPdf: Buffer.from("pdf") });
    const firstBlocks = stream.mock.calls.map(([request]) => request.messages[0].content[0].type);
    expect(firstBlocks).toEqual(["document", "document"]);
  });

  it("solves an exam choice whose key is unusable, because the exam keeps it", async () => {
    stream.mockReturnValue(reply([{ number: 1, working: "w", correct_options: ["B"] }]));
    const broken = { ...choice(1), correct_answer: "" };
    const [result] = await checkQuestions([broken], { deadline: soon(), examPdf: Buffer.from("pdf") });
    expect(result).toMatchObject({ status: "rejected", solution: { key: "B. two" } });
  });
});
