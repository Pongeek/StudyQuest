/**
 * Decides whether an AI-written question is safe to save. Pure, no network:
 * the AI calls that feed these rules live in `lib/ai/check-questions.ts`.
 *
 * Why it exists: the generator writes each answer key in one pass and is
 * sometimes wrong, and every later grade trusts that key.
 */

export interface CheckableQuestion {
  type: "mcq" | "open";
  content: string;
  options?: string[] | null;
  correct_answer: string;
  explanation: string;
}

/** A second solve of a multiple-choice question, made without seeing the key. */
export interface ChoiceSolution {
  /** Letters of EVERY option that is correct: "A" is the first option. */
  correct_options: string[];
  working: string;
}

/** A review of an open question's model answer. Empty strings mean "no change". */
export interface OpenReview {
  verdict: "correct" | "wrong_answer" | "bad_question";
  problems: string;
  corrected_question: string;
  corrected_answer: string;
  corrected_explanation: string;
}

export type CheckedQuestion<T extends CheckableQuestion> =
  /** The second look agreed. */
  | { status: "ok"; question: T }
  /** The saved answer was wrong and `question` carries the fixed one. */
  | { status: "corrected"; question: T; reason: string }
  /** Not safe to use. `solution` is set when the second solve found one answer. */
  | { status: "rejected"; question: T; reason: string; solution?: { key: string; working: string } }
  /** The second look did not happen (timeout or API error). */
  | { status: "unchecked"; question: T; reason: string };

const LETTERS = "ABCDEFGHIJ";

export const optionLetter = (index: number): string => LETTERS[index] ?? "";

/** Spaces and `$` are the differences the AI makes when it copies an option. */
const normalize = (text: string) => text.replace(/[\s$]+/g, "");

/**
 * The option the key points at, or null when it points at none or at several.
 * Answers are graded by exact match, so the key must BE one of the options.
 */
export function matchKeyToOption(options: string[], key: string): string | null {
  const exact = options.filter((option) => option === key);
  if (exact.length > 0) return exact.length === 1 ? key : null;

  const loose = options.filter((option) => normalize(option) === normalize(key));
  if (loose.length > 0) return loose.length === 1 ? loose[0] : null;

  const bareLetter = key.trim().match(/^([A-J])[.)]?$/i);
  return bareLetter ? options[LETTERS.indexOf(bareLetter[1].toUpperCase())] ?? null : null;
}

/** A choice that can be solved even when its saved key is unusable. */
export function isSolvableChoice(question: CheckableQuestion): boolean {
  const count = question.options?.length ?? 0;
  return question.type === "mcq" && !!question.content?.trim() && count >= 2 && count <= LETTERS.length;
}

/** Grades a past-exam choice. Also used to grade it again when its key changes. */
export function gradeExamChoice(answer: string, key: string | null): { score: 0 | 1; feedback: string } {
  return key !== null && answer.trim() === key.trim()
    ? { score: 1, feedback: "Correct! ✓" }
    : { score: 0, feedback: `Not quite. The correct answer is: ${key ?? "unknown"}` };
}

/** Repairs the key's spelling, or rejects a question no answer could be right for. */
export function checkFormat<T extends CheckableQuestion>(question: T): CheckedQuestion<T> {
  if (!question.content?.trim() || !question.correct_answer?.trim()) {
    return { status: "rejected", question, reason: "the question or its answer is empty" };
  }
  if (question.type === "open") return { status: "ok", question };

  const options = question.options ?? [];
  if (options.length < 2 || options.length > LETTERS.length) {
    return { status: "rejected", question, reason: `it has ${options.length} options` };
  }
  const key = matchKeyToOption(options, question.correct_answer);
  if (!key) {
    return { status: "rejected", question, reason: "the key does not match exactly one option" };
  }
  return { status: "ok", question: { ...question, correct_answer: key } };
}

export function applyChoiceSolution<T extends CheckableQuestion>(
  question: T,
  solution: ChoiceSolution
): CheckedQuestion<T> {
  const options = question.options ?? [];
  const found = [...new Set(solution.correct_options)]
    .map((letter) => options[LETTERS.indexOf(letter)])
    .filter((option) => option !== undefined);

  if (found.length !== 1) {
    return { status: "rejected", question, reason: `${found.length} options are correct` };
  }
  if (found[0] === question.correct_answer) return { status: "ok", question };
  return {
    status: "rejected",
    question,
    reason: `the key says "${question.correct_answer}", the second solve says "${found[0]}"`,
    solution: { key: found[0], working: solution.working },
  };
}

export function applyOpenReview<T extends CheckableQuestion>(
  question: T,
  review: OpenReview
): CheckedQuestion<T> {
  const fix = (corrected: string, current: string) => (corrected.trim() ? corrected : current);

  if (review.verdict === "correct") return { status: "ok", question };

  const corrected = {
    ...question,
    content: fix(review.corrected_question, question.content),
    correct_answer: fix(review.corrected_answer, question.correct_answer),
    explanation: fix(review.corrected_explanation, question.explanation),
  };
  const changed =
    corrected.content !== question.content ||
    corrected.correct_answer !== question.correct_answer ||
    corrected.explanation !== question.explanation;

  if (review.verdict === "bad_question" || !changed) {
    return { status: "rejected", question, reason: review.problems };
  }
  return { status: "corrected", question: corrected, reason: review.problems };
}

/**
 * For questions that must be kept, such as those of a real past exam: takes the
 * second solve's answer instead of dropping the question. That solve reasons
 * before it answers, so it is the better of the two guesses.
 */
export function keepWithBestAnswer<T extends CheckableQuestion>(checked: CheckedQuestion<T>): T {
  if (checked.status !== "rejected" || !checked.solution) return checked.question;
  return {
    ...checked.question,
    correct_answer: checked.solution.key,
    explanation: checked.solution.working || checked.question.explanation,
  };
}
