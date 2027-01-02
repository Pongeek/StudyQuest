import Anthropic from "@anthropic-ai/sdk";
import {
  applyChoiceSolution,
  applyOpenReview,
  checkFormat,
  isSolvableChoice,
  optionLetter,
  type CheckableQuestion,
  type CheckedQuestion,
  type ChoiceSolution,
  type OpenReview,
} from "@/lib/answer-key";
import { AI_MODEL } from "./model";

/** Small batches run side by side, so a whole quiz is checked in about the time of one. */
const BATCH_SIZE = 4;
/** An exam batch also reads the PDF, which costs more than the questions do. */
const PDF_BATCH_SIZE = 7;
/** Starting a check with less time than this left would only waste the call. */
const MIN_CHECK_MS = 15_000;

const MATH_RULES =
  "Write in the SAME LANGUAGE as the question. Use Markdown, with math as LaTeX inside $...$ or $$...$$. " +
  "Write only the finished text: no drafts, no second thoughts, no \"wait, let me check\".";

const CHOICE_SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          number: { type: "integer", description: "The question's number." },
          working: {
            type: "string",
            description: "Why each option is correct or not, in 2-5 sentences a student can learn from.",
          },
          correct_options: {
            type: "array",
            items: { type: "string", enum: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] },
            description: "EVERY option that correctly answers the question. Empty when none does.",
          },
        },
        required: ["number", "working", "correct_options"],
        additionalProperties: false,
      },
    },
  },
  required: ["results"],
  additionalProperties: false,
};

const OPEN_SCHEMA = {
  type: "object",
  properties: {
    results: {
      type: "array",
      items: {
        type: "object",
        properties: {
          number: { type: "integer", description: "The question's number." },
          problems: {
            type: "string",
            description: "Each wrong statement and why it is wrong. Empty when there is none.",
          },
          verdict: { type: "string", enum: ["correct", "wrong_answer", "bad_question"] },
          corrected_question: { type: "string", description: "Empty when the question needs no change." },
          corrected_answer: { type: "string", description: "Empty when the answer needs no change." },
          corrected_explanation: { type: "string", description: "Empty when the rubric needs no change." },
        },
        required: [
          "number",
          "problems",
          "verdict",
          "corrected_question",
          "corrected_answer",
          "corrected_explanation",
        ],
        additionalProperties: false,
      },
    },
  },
  required: ["results"],
  additionalProperties: false,
};

const CHOICE_PROMPT = `Solve each multiple-choice question below. Work out the answer yourself, and test EVERY option separately: a question can turn out to have two correct options, or none. If a question shows a table, an automaton or code, trace it step by step for each option.

Report every option that is correct, not only the best one. ${MATH_RULES}`;

const CHOICE_PDF_PROMPT = `The attached PDF is the original exam. Use it for every figure, table or definition that a question refers to. If the PDF itself marks or prints the official answer, report that option.`;

const OPEN_PROMPT = `Check the saved model answer of each open question below. Students are graded against it, so a wrong statement in it teaches them something false. The author worked quickly and did not check it.

For each question:
1. Solve it yourself before you judge the saved answer.
2. Test every claim in the saved answer and the rubric. Run each automaton, grammar, formula or algorithm on small examples, including strings that should be rejected. In a proof, check that every step holds and that no step is missing.
3. Give a verdict:
   - "correct": everything that matters is right. Differences of style or length are not errors.
   - "wrong_answer": something is false, contradicts itself, or a part the question asks for is missing. Write the full corrected text in the matching field, ready to replace the saved one, and keep what was right.
   - "bad_question": the question itself has no answer, or is missing something needed to solve it.

${MATH_RULES}`;

const OPEN_PDF_PROMPT = `The attached PDF is the original exam. Also compare each question with it: numbers, definitions, examples, and every arrow and label of each diagram. If the saved question differs from the PDF in a way that changes its meaning, use "wrong_answer" and write the faithful question in corrected_question. Never change what the exam asks, and never use "bad_question" for a question that matches the PDF.`;

interface CheckOptions {
  /** `Date.now()` value by which the caller needs an answer. */
  deadline: number;
  /**
   * The exam the questions were copied from, to compare the copies with. These
   * questions are kept whatever happens, so a choice with an unusable key is
   * solved too instead of being given up.
   */
  examPdf?: Buffer;
}

/**
 * Gives every question a second look before students see it.
 *
 * Multiple choice is solved again without showing the key. An open answer has
 * to be read to find a false step in it, so there the reviewer sees the saved
 * answer and is told to solve the question first.
 *
 * Never throws: when a check can't run, its questions come back "unchecked" and
 * the caller decides. Results are in the order of `questions`.
 */
export async function checkQuestions<T extends CheckableQuestion>(
  questions: T[],
  { deadline, examPdf }: CheckOptions
): Promise<CheckedQuestion<T>[]> {
  const results = questions.map((question) => checkFormat(question));
  const passed = results.flatMap((result, index) =>
    result.status === "ok" || (examPdf && isSolvableChoice(result.question)) ? [index] : []
  );
  const ofType = (type: T["type"]) => passed.filter((index) => questions[index].type === type);

  const run = async <R extends { number: number }>(
    batch: number[],
    content: () => Anthropic.Messages.ContentBlockParam[],
    schema: Record<string, unknown>,
    apply: (question: T, answer: R) => CheckedQuestion<T>
  ) => {
    let answers: R[] = [];
    let problem = "the second look left this question out";
    try {
      answers = await ask<R>(content(), schema, deadline);
    } catch (err) {
      problem = err instanceof Error ? err.message : String(err);
      console.error("[check-questions] check failed:", problem);
    }
    for (const index of batch) {
      const { question } = results[index];
      const answer = answers.find((a) => a.number === index + 1);
      results[index] = answer
        ? apply(question, answer)
        : { status: "unchecked", question, reason: problem };
    }
  };

  const batchSize = examPdf ? PDF_BATCH_SIZE : BATCH_SIZE;
  const message = (
    prompt: string,
    pdfPrompt: string,
    shown: string[]
  ): Anthropic.Messages.ContentBlockParam[] =>
    examPdf
      ? [pdfBlock(examPdf), { type: "text", text: [prompt, pdfPrompt, ...shown].join("\n\n") }]
      : [{ type: "text", text: [prompt, ...shown].join("\n\n") }];

  await Promise.all([
    ...batches(ofType("mcq"), batchSize).map((batch) =>
      run<ChoiceSolution & { number: number }>(
        batch,
        () => message(CHOICE_PROMPT, CHOICE_PDF_PROMPT, batch.map((i) => showChoice(results[i].question, i + 1))),
        CHOICE_SCHEMA,
        applyChoiceSolution
      )
    ),
    ...batches(ofType("open"), batchSize).map((batch) =>
      run<OpenReview & { number: number }>(
        batch,
        () => message(OPEN_PROMPT, OPEN_PDF_PROMPT, batch.map((i) => showOpen(results[i].question, i + 1))),
        OPEN_SCHEMA,
        applyOpenReview
      )
    ),
  ]);

  const count = (status: string) => results.filter((r) => r.status === status).length;
  console.log(
    `[check-questions] ${questions.length} questions: ${count("ok")} ok, ${count("corrected")} corrected, ` +
      `${count("rejected")} rejected, ${count("unchecked")} unchecked`
  );
  for (const result of results) {
    if (result.status === "corrected" || result.status === "rejected") {
      console.log(`[check-questions] ${result.status}: ${result.reason.slice(0, 300)}`);
    }
  }
  return results;
}

function batches(indexes: number[], size: number): number[][] {
  const out: number[][] = [];
  for (let i = 0; i < indexes.length; i += size) out.push(indexes.slice(i, i + size));
  return out;
}

function showChoice(question: CheckableQuestion, number: number): string {
  const options = (question.options ?? [])
    .map((option, i) => `<option letter="${optionLetter(i)}">${option}</option>`)
    .join("\n");
  return `<question number="${number}">\n${question.content}\n\n${options}\n</question>`;
}

function showOpen(question: CheckableQuestion, number: number): string {
  const rubric = question.explanation?.trim()
    ? `\n<saved_rubric>\n${question.explanation}\n</saved_rubric>`
    : "";
  return `<question number="${number}">\n${question.content}\n<saved_answer>\n${question.correct_answer}\n</saved_answer>${rubric}\n</question>`;
}

function pdfBlock(pdf: Buffer): Anthropic.Messages.ContentBlockParam {
  return {
    type: "document",
    source: { type: "base64", media_type: "application/pdf", data: pdf.toString("base64") },
  };
}

async function ask<R>(
  content: Anthropic.Messages.ContentBlockParam[],
  schema: Record<string, unknown>,
  deadline: number
): Promise<R[]> {
  const timeLeft = deadline - Date.now();
  if (timeLeft < MIN_CHECK_MS) throw new Error("no time left for the second look");

  const client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });
  const stream = client.messages.stream(
    {
      model: AI_MODEL,
      max_tokens: 32768,
      // Thinking is the point: the generator writes its key without any.
      // Medium effort keeps a batch inside the route's time limit.
      thinking: { type: "adaptive" },
      output_config: { effort: "medium", format: { type: "json_schema", schema } },
      messages: [{ role: "user", content }],
    },
    { signal: AbortSignal.timeout(timeLeft) }
  );
  const message = await stream.finalMessage();
  console.log(
    `[check-questions] stop_reason=${message.stop_reason}, output_tokens=${message.usage?.output_tokens ?? "?"}`
  );
  if (message.stop_reason !== "end_turn") {
    throw new Error(`the second look ended early (${message.stop_reason})`);
  }
  const reply = message.content.findLast(
    (block): block is Anthropic.Messages.TextBlock => block.type === "text"
  );
  const parsed = JSON.parse(reply?.text ?? "") as { results?: R[] };
  return parsed.results ?? [];
}
