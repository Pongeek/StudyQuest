import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ generate: vi.fn(), regenerate: vi.fn(), check: vi.fn() }));
vi.mock("./generate-questions", () => ({ generateTopicQuestions: mocks.generate }));
vi.mock("./regenerate-question", () => ({ regenerateQuestion: mocks.regenerate }));
vi.mock("./check-questions", () => ({ checkQuestions: mocks.check }));

import {
  generateCheckedTopicQuestions,
  QuestionCheckError,
  regenerateCheckedQuestion,
} from "./checked-questions";

const question = (content: string) => ({
  type: "open" as const,
  content,
  correct_answer: "a",
  explanation: "",
  difficulty: 2,
});
const params = {
  topicTitle: "t",
  topicSummary: "",
  keyConcepts: [],
  episodeTitle: "e",
  courseSubject: "s",
  difficulty: 2,
};
const soon = () => Date.now() + 240_000;
/** Rejects every question whose text contains "bad". */
const rejectBad = async (questions: { content: string }[]) =>
  questions.map((q) => ({ status: q.content.includes("bad") ? "rejected" : "ok", question: q, reason: "" }));

describe("checked questions", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.check.mockImplementation(rejectBad);
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("replaces a rejected question and keeps the rest in place", async () => {
    mocks.generate.mockResolvedValue([question("one"), question("bad"), question("three")]);
    mocks.regenerate.mockResolvedValue(question("two"));
    const result = await generateCheckedTopicQuestions(params, soon());
    expect(result.map((q) => q.content)).toEqual(["one", "two", "three"]);
  });

  it("leaves a question out when its replacement fails too", async () => {
    mocks.generate.mockResolvedValue([question("one"), question("bad")]);
    mocks.regenerate.mockResolvedValue(question("still bad"));
    const result = await generateCheckedTopicQuestions(params, soon());
    expect(result.map((q) => q.content)).toEqual(["one"]);
    expect(mocks.regenerate).toHaveBeenCalledTimes(1);
  });

  it("fails instead of returning an empty set", async () => {
    mocks.generate.mockResolvedValue([question("bad")]);
    mocks.regenerate.mockRejectedValue(new Error("529"));
    await expect(generateCheckedTopicQuestions(params, soon())).rejects.toThrow(QuestionCheckError);
  });

  it("gives a single replacement a second try, of the old question's type", async () => {
    mocks.regenerate
      .mockResolvedValueOnce(question("bad"))
      .mockResolvedValueOnce({ ...question("good"), type: "mcq" });
    const result = await regenerateCheckedQuestion({ ...params, oldQuestion: question("old") }, soon());
    expect(result).toMatchObject({ content: "good", type: "open" });
  });

  it("does not start a replacement it has no time to finish", async () => {
    const late = regenerateCheckedQuestion({ ...params, oldQuestion: question("old") }, Date.now() + 30_000);
    await expect(late).rejects.toThrow(QuestionCheckError);
    expect(mocks.regenerate).not.toHaveBeenCalled();
  });
});
