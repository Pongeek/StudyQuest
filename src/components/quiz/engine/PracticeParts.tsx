"use client";

import RegenerateQuestionButton from "@/components/quiz/RegenerateQuestionButton";
import type { EngineQuestion } from "@/lib/quiz-session";
import { AnswerFeedback, AnswerFollowUp } from "./AnswerFeedback";
import { DifficultyDots, TypeBadge } from "./QuestionPlayer";
import type { EngineTheme } from "./themes";
import type { QuizSessionControls } from "./useQuizSession";

/** What quiz and review share: questions can be regenerated, and answers are marked at once. */
interface PracticeProps<Q extends EngineQuestion> {
  quiz: QuizSessionControls<Q>;
}

export function PracticeHeader<Q extends EngineQuestion & { difficulty: number }>({
  quiz, theme,
}: PracticeProps<Q> & { theme: EngineTheme }) {
  const { question, answer, session, busy } = quiz;
  if (!question || !answer) return null;
  return (
    <>
      <div className="flex items-center gap-2 min-w-0">
        <TypeBadge question={question} theme={theme} />
        <span className="hidden sm:inline text-xs text-slate-600 font-medium">Q{session.index + 1}</span>
      </div>
      <div className="flex items-center gap-3 flex-shrink-0">
        {!answer.grade && (
          <RegenerateQuestionButton
            questionId={question.id}
            variant="inline"
            disabled={busy}
            onRegenerated={({ id, type, content, options, correct_answer, explanation, difficulty }) =>
              quiz.replaceQuestion(question.id, { ...question, id, type, content, options, correct_answer, explanation, difficulty })}
          />
        )}
        <DifficultyDots level={question.difficulty} theme={theme} />
      </div>
    </>
  );
}

export function PracticeFeedback<Q extends EngineQuestion>({ quiz, kind }: PracticeProps<Q> & { kind: "quiz" | "review" }) {
  const { question, answer } = quiz;
  if (!question || !answer?.grade) return null;
  return (
    <AnswerFeedback question={question} grade={answer.grade} words={{ right: "Correct!", wrong: "Not quite right", score: "Score" }}>
      <AnswerFollowUp
        kind={kind}
        question={question}
        answer={answer}
        onRate={quiz.rateConfidence}
        onToggleHelp={(clarifierOpen) => quiz.updateAnswer({ clarifierOpen })}
      />
    </AnswerFeedback>
  );
}
