import { describe, expect, it } from "vitest";
import {
  applyChoiceSolution,
  applyOpenReview,
  checkFormat,
  gradeExamChoice,
  isSolvableChoice,
  keepWithBestAnswer,
  matchKeyToOption,
  type CheckableQuestion,
} from "./answer-key";

const options = ["A. $0^*$", "B. $1^*$", "C. $(01)^*$", "D. אף אחת"];
const choice: CheckableQuestion = {
  type: "mcq",
  content: "איזו שפה?",
  options,
  correct_answer: options[1],
  explanation: "כי כן",
};
const open: CheckableQuestion = {
  type: "open",
  content: "בנו DFA",
  correct_answer: "תשובה",
  explanation: "רובריקה",
};
const noChange = { corrected_question: "", corrected_answer: "", corrected_explanation: "" };

describe("matchKeyToOption", () => {
  it("accepts the option's exact text", () => {
    expect(matchKeyToOption(options, options[2])).toBe(options[2]);
  });

  it("repairs a key that differs only in spaces or dollar signs, or is a bare letter", () => {
    expect(matchKeyToOption(options, "B.  1^* ")).toBe(options[1]);
    expect(matchKeyToOption(options, "c")).toBe(options[2]);
    expect(matchKeyToOption(options, "D.")).toBe(options[3]);
  });

  it("refuses a key that fits no option or more than one", () => {
    expect(matchKeyToOption(options, "B. $0^*$")).toBeNull();
    expect(matchKeyToOption(options, "E")).toBeNull();
    expect(matchKeyToOption(["A. x", "A. x"], "A. x")).toBeNull();
  });
});

describe("checkFormat", () => {
  it("stores the option's own text as the key, because grading is an exact match", () => {
    expect(checkFormat({ ...choice, correct_answer: "B" })).toMatchObject({
      status: "ok",
      question: { correct_answer: options[1] },
    });
  });

  it("rejects a choice whose key is not an option, and a choice without options", () => {
    expect(checkFormat({ ...choice, correct_answer: "E. אחר" }).status).toBe("rejected");
    expect(checkFormat({ ...choice, options: undefined }).status).toBe("rejected");
  });

  it("rejects an open question without an answer", () => {
    expect(checkFormat({ ...open, correct_answer: " " }).status).toBe("rejected");
    expect(checkFormat(open).status).toBe("ok");
  });
});

describe("applyChoiceSolution", () => {
  it("passes when the second solve finds the same single option", () => {
    expect(applyChoiceSolution(choice, { correct_options: ["B", "B"], working: "" }).status).toBe("ok");
  });

  it("rejects a disagreement and keeps the second answer", () => {
    expect(applyChoiceSolution(choice, { correct_options: ["C"], working: "הסבר" })).toMatchObject({
      status: "rejected",
      solution: { key: options[2], working: "הסבר" },
    });
  });

  it("rejects a question with no correct option, or with two even when the key is one of them", () => {
    for (const correct_options of [[], ["B", "C"], ["J"]]) {
      const result = applyChoiceSolution(choice, { correct_options, working: "" });
      expect(result.status).toBe("rejected");
      expect(result).not.toHaveProperty("solution");
    }
  });
});

describe("applyOpenReview", () => {
  it("replaces only the parts that were corrected", () => {
    const result = applyOpenReview(open, {
      verdict: "wrong_answer",
      problems: "מקבל גם 10",
      ...noChange,
      corrected_answer: "תשובה נכונה",
    });
    expect(result).toMatchObject({
      status: "corrected",
      question: { content: "בנו DFA", correct_answer: "תשובה נכונה", explanation: "רובריקה" },
    });
  });

  it("ignores rewrites of an answer that was right", () => {
    const review = { verdict: "correct" as const, problems: "", ...noChange, corrected_answer: "ניסוח אחר" };
    expect(applyOpenReview(open, review)).toEqual({ status: "ok", question: open });
  });

  it("rejects a bad question, and a wrong answer that came back without a fix", () => {
    for (const verdict of ["bad_question", "wrong_answer"] as const) {
      expect(applyOpenReview(open, { verdict, problems: "x", ...noChange }).status).toBe("rejected");
    }
  });
});

describe("gradeExamChoice", () => {
  it("compares the exact option and never passes an answer without a key", () => {
    expect(gradeExamChoice("A. x ", "A. x").score).toBe(1);
    expect(gradeExamChoice("B. y", "A. x")).toEqual({ score: 0, feedback: "Not quite. The correct answer is: A. x" });
    expect(gradeExamChoice("", null).score).toBe(0);
  });
});

describe("isSolvableChoice", () => {
  it("needs options but not a usable key", () => {
    expect(isSolvableChoice({ ...choice, correct_answer: "" })).toBe(true);
    expect(isSolvableChoice({ ...choice, options: [] })).toBe(false);
    expect(isSolvableChoice(open)).toBe(false);
  });
});

describe("keepWithBestAnswer", () => {
  it("takes the second solve's answer and explanation", () => {
    const checked = applyChoiceSolution(choice, { correct_options: ["C"], working: "הסבר חדש" });
    expect(keepWithBestAnswer(checked)).toEqual({
      ...choice,
      correct_answer: options[2],
      explanation: "הסבר חדש",
    });
  });

  it("leaves the question alone when the second solve found no single answer", () => {
    const checked = applyChoiceSolution(choice, { correct_options: [], working: "" });
    expect(keepWithBestAnswer(checked)).toEqual(choice);
  });
});
