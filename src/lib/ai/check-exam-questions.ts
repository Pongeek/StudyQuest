import { gradeExamChoice, keepWithBestAnswer, type CheckableQuestion } from "@/lib/answer-key";
import { createServiceClient } from "@/lib/supabase/server";
import { checkQuestions } from "./check-questions";
import type { ExtractedExamQuestion } from "./extract-exam-questions";

type SavedExamQuestion = ExtractedExamQuestion & { id: string };

/** What the check changes on a saved exam question, or null when nothing did. */
export function examQuestionUpdate(
  saved: SavedExamQuestion,
  checked: CheckableQuestion
): { content: string; model_answer: string; correct_answer?: string } | null {
  const before = toCheckable(saved);
  if (
    checked.content === before.content &&
    checked.correct_answer === before.correct_answer &&
    checked.explanation === before.explanation
  ) {
    return null;
  }
  return saved.type === "mcq"
    ? {
        content: checked.content,
        model_answer: checked.explanation,
        correct_answer: checked.correct_answer,
      }
    : { content: checked.content, model_answer: checked.correct_answer };
}

/** In an exam row, `model_answer` is an open question's answer but a choice's explanation. */
function toCheckable(question: SavedExamQuestion): CheckableQuestion & { id: string } {
  return question.type === "mcq"
    ? {
        id: question.id,
        type: "mcq",
        content: question.content,
        options: question.options ?? [],
        correct_answer: question.correct_answer ?? "",
        explanation: question.model_answer,
      }
    : {
        id: question.id,
        type: "open",
        content: question.content,
        correct_answer: question.model_answer,
        explanation: "",
      };
}

/**
 * Corrects saved past-exam questions in place. These are the questions of a
 * real exam, so none is ever dropped: only its copy and its answer can change.
 */
export async function checkSavedExamQuestions(
  saved: SavedExamQuestion[],
  examPdf: Buffer,
  deadline: number
): Promise<void> {
  const supabase = createServiceClient();
  const checked = await checkQuestions(saved.map(toCheckable), { deadline, examPdf });

  await Promise.all(
    checked.map(async (result, index) => {
      const update = examQuestionUpdate(saved[index], keepWithBestAnswer(result));
      if (!update) return;
      const { error } = await supabase.from("exam_questions").update(update).eq("id", saved[index].id);
      if (error) {
        console.error("[check-exam-questions] could not save a correction:", error.message);
        return;
      }
      if (update.correct_answer) await regradeChoice(supabase, saved[index].id, update.correct_answer);
    })
  );
}

/** The exam opens right after the upload, so someone may have answered already. */
async function regradeChoice(
  supabase: ReturnType<typeof createServiceClient>,
  questionId: string,
  key: string
): Promise<void> {
  const { data: answers } = await supabase
    .from("exam_answers")
    .select("id, user_answer")
    .eq("exam_question_id", questionId);

  await Promise.all(
    (answers ?? []).map(({ id, user_answer }) => {
      const { score, feedback } = gradeExamChoice(user_answer ?? "", key);
      return supabase.from("exam_answers").update({ ai_score: score, ai_feedback: feedback }).eq("id", id);
    })
  );
}
