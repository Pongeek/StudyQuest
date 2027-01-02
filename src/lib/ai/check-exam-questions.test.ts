import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/server", () => ({ createServiceClient: vi.fn() }));

import { examQuestionUpdate } from "./check-exam-questions";

const base = { id: "1", content: "q", marks: 5, key_topics: [] };
const open = { ...base, type: "open" as const, model_answer: "saved" };
const choice = {
  ...base,
  type: "mcq" as const,
  options: ["A. x", "B. y"],
  correct_answer: "A. x",
  model_answer: "why x",
};

describe("examQuestionUpdate", () => {
  it("saves nothing when nothing changed", () => {
    expect(examQuestionUpdate(open, { type: "open", content: "q", correct_answer: "saved", explanation: "" })).toBeNull();
  });

  it("writes an open question's corrected answer to model_answer", () => {
    const checked = { type: "open" as const, content: "q2", correct_answer: "fixed", explanation: "" };
    expect(examQuestionUpdate(open, checked)).toEqual({ content: "q2", model_answer: "fixed" });
  });

  it("writes a choice's key and explanation to their own columns", () => {
    const checked = { type: "mcq" as const, content: "q", correct_answer: "B. y", explanation: "why y" };
    expect(examQuestionUpdate(choice, checked)).toEqual({
      content: "q",
      correct_answer: "B. y",
      model_answer: "why y",
    });
  });
});
