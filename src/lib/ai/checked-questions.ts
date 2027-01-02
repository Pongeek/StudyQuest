import type { CheckableQuestion } from "@/lib/answer-key";
import { checkQuestions } from "./check-questions";
import { generateTopicQuestions, type GeneratedQuestion } from "./generate-questions";
import { regenerateQuestion } from "./regenerate-question";

/**
 * How long the question routes may keep working. They allow 300 s, so this
 * leaves a replacement that is already being written a minute to finish.
 */
export const QUESTION_BUDGET_MS = 240_000;
/** Writing and checking one replacement needs about this long. */
const MIN_REPLACEMENT_MS = 60_000;

/** No draft passed the second look. Nothing was saved, and trying again can work. */
export class QuestionCheckError extends Error {}

/**
 * A question set where every question had a second look. A question that fails
 * it gets one replacement, and is left out when that fails too.
 */
export async function generateCheckedTopicQuestions(
  params: Parameters<typeof generateTopicQuestions>[0],
  deadline: number
): Promise<GeneratedQuestion[]> {
  const drafts = await generateTopicQuestions(params);
  const checked = await checkQuestions(drafts, { deadline });

  const questions = await Promise.all(
    checked.map(async ({ status, question }) => {
      if (status !== "rejected") return question;
      try {
        return await regenerateCheckedQuestion({ ...params, oldQuestion: question }, deadline, 1);
      } catch (err) {
        console.warn("[checked-questions] left one question out:", err instanceof Error ? err.message : err);
        return null;
      }
    })
  );

  const kept = questions.filter((question) => question !== null);
  if (kept.length === 0) throw new QuestionCheckError("no question passed the second look");
  return kept;
}

/** One replacement question that passed the second look, of the old one's type. */
export async function regenerateCheckedQuestion(
  params: Parameters<typeof regenerateQuestion>[0],
  deadline: number,
  attempts = 2
): Promise<GeneratedQuestion> {
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (deadline - Date.now() < MIN_REPLACEMENT_MS) break;
    const draft = { ...(await regenerateQuestion(params)), type: params.oldQuestion.type };
    const [checked] = await checkQuestions<GeneratedQuestion & CheckableQuestion>([draft], { deadline });
    if (checked.status !== "rejected") return checked.question;
  }
  throw new QuestionCheckError("no replacement passed the second look");
}
