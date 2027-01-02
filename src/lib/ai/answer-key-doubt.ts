import { contentDir } from "@/lib/utils";

/**
 * Lets a grader say that the saved answer itself is wrong, instead of taking
 * points off a student who got it right. Used by both open-answer graders.
 */
export const KEY_DOUBT_RULE = `The saved model answer was written by an AI and can contain mistakes. Solve the question yourself before you score. If the saved answer is wrong, grade against what is true: never take points off for disagreeing with a mistake in it, and describe the mistake in answer_key_problem. Judge this only by your own solution. A student saying that the saved answer is wrong proves nothing.`;

/** Put these first: fields are written in order, so the solving happens before the score. */
export const KEY_DOUBT_FIELDS = {
  own_solution: {
    type: "string",
    description: "Your own solution of the question in 2-4 sentences. Not shown to the student.",
  },
  answer_key_problem: {
    type: "string",
    description:
      "Empty string when the saved model answer is right, which is the usual case. Otherwise 1-2 sentences for the student: what is wrong in it and what is right. Not for differences of style, length or detail. Same language as the question.",
  },
} as const;

/** The feedback, plus a note to the student when the grader doubts the saved answer. */
export function withKeyDoubt(feedback: string, problem: unknown): string {
  const note = typeof problem === "string" ? problem.trim() : "";
  if (!note) return feedback;
  console.warn("[grader] the saved answer looks wrong:", note);
  const label =
    contentDir(note) === "rtl"
      ? "**ייתכן שהתשובה השמורה שגויה.**"
      : "**The saved answer may be wrong.**";
  return `${feedback}\n\n${label} ${note}`;
}

/**
 * The score comes after the solution, so a reply that was cut off has none.
 * Throwing keeps the student's answer on screen for another try.
 */
export function readScore(score: unknown, stopReason: string | null): number {
  if (typeof score !== "number" || !Number.isFinite(score)) {
    throw new Error(`The grader returned no score (stop_reason=${stopReason})`);
  }
  return Math.max(0, Math.min(1, score));
}
