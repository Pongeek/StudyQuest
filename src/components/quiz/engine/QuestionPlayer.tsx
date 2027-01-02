"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Loader2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import MarkdownContent from "@/components/quiz/MarkdownContent";
import { isChoice, readyAnswer, type EngineQuestion } from "@/lib/quiz-session";
import { cn, isRTLText } from "@/lib/utils";
import AnswerInput from "./AnswerInput";
import { FinishBanner, LeaveBanner } from "./ConfirmBanner";
import QuestionNavigator from "./QuestionNavigator";
import type { EngineTheme } from "./themes";
import type { QuizSessionControls } from "./useQuizSession";

const SLIDE = {
  enter: (direction: number) => ({ opacity: 0, x: direction * 40 }),
  center: { opacity: 1, x: 0 },
  exit: (direction: number) => ({ opacity: 0, x: direction * -40 }),
};

export function TypeBadge({ question, theme }: { question: EngineQuestion; theme: EngineTheme }) {
  const choice = isChoice(question);
  return (
    <span className={cn(
      "text-xs font-bold px-3 py-1 rounded-full border whitespace-nowrap",
      choice ? theme.badge : "bg-violet-500/10 border-violet-500/20 text-violet-400"
    )}>
      {choice ? "Multiple Choice" : "Open Question"}
    </span>
  );
}

export function DifficultyDots({ level, theme }: { level: number; theme: EngineTheme }) {
  return (
    <div className="flex items-center gap-0.5" role="img" aria-label={`Difficulty ${level} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <div key={n} className={cn("w-2 h-2 rounded-full", n <= level ? theme.difficulty : "bg-slate-700")} />
      ))}
    </div>
  );
}

interface QuestionPlayerProps<Q extends EngineQuestion> {
  quiz: QuizSessionControls<Q>;
  theme: EngineTheme;
  /** Off in exams, which keep every result for the end. */
  reveal: boolean;
  leave: { name: string; label: string; note: string; onLeave: () => void };
  heading: ReactNode;
  subheading?: ReactNode;
  mark?: (question: Q) => string;
  cardHeader: ReactNode;
  writing: { placeholder: string; hint: string };
  submit: { icon: LucideIcon; busyLabel: string };
  /** Shown under the answer once it is graded. */
  feedback: ReactNode;
}

/**
 * The question screen of the quiz, the review and the exam: navigator, leave
 * and finish questions, and one card at a time. The boss fight has its own
 * arena around the same answer parts.
 */
export default function QuestionPlayer<Q extends EngineQuestion>({
  quiz, theme, reveal, leave, heading, subheading, mark, cardHeader, writing, submit, feedback,
}: QuestionPlayerProps<Q>) {
  const { session, question, answer, busy } = quiz;
  if (!question || !answer) return null;

  const isFirst = session.index === 0;
  const isLast = session.index === session.questions.length - 1;
  const SubmitIcon = submit.icon;
  const step = "min-h-11 px-3 border-slate-700/50 text-slate-400 hover:text-white hover:bg-white/5 gap-1.5 transition-all duration-200";

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <QuestionNavigator quiz={quiz} theme={theme} name={leave.name} reveal={reveal} heading={heading} subheading={subheading} mark={mark} />
      <LeaveBanner {...leave} show={quiz.asking === "leave"} onStay={() => quiz.setAsking(null)} />
      <FinishBanner
        show={quiz.asking === "finish"}
        unanswered={quiz.unanswered}
        busy={busy}
        onBack={() => quiz.setAsking(null)}
        onFinish={quiz.complete}
      />

      <AnimatePresence mode="wait" custom={session.direction}>
        <motion.div
          key={session.index}
          custom={session.direction}
          variants={SLIDE}
          initial="enter"
          animate="center"
          exit="exit"
          transition={{ duration: 0.2, ease: "easeInOut" }}
        >
          <div className="rpg-card rounded-2xl p-5 sm:p-8 space-y-5 sm:space-y-6" dir={isRTLText(question.content) ? "rtl" : "ltr"}>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">{cardHeader}</div>

            <MarkdownContent className="text-white text-base sm:text-lg font-semibold">{question.content}</MarkdownContent>

            <AnswerInput question={question} answer={answer} theme={theme} busy={busy} reveal={reveal} {...writing} onChange={quiz.updateAnswer} />

            {answer.grade && feedback}

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
              <Button variant="outline" onClick={quiz.previous} disabled={isFirst || busy} className={cn(step, isFirst && "invisible")}>
                <ArrowLeft className="w-4 h-4 rtl:rotate-180" />
                Prev
              </Button>
              <div className="order-first w-full empty:hidden sm:order-none sm:w-auto sm:flex-1 sm:empty:flex flex justify-center">
                {!answer.grade && (
                  <Button
                    onClick={quiz.submit}
                    disabled={busy || !readyAnswer(question, answer)}
                    className={cn("font-medium w-full sm:w-auto min-h-11 px-8 gap-2 transition-all duration-150", theme.button)}
                  >
                    {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <SubmitIcon className="w-4 h-4" />}
                    {busy ? submit.busyLabel : "Submit Answer"}
                  </Button>
                )}
              </div>
              <Button variant="outline" onClick={quiz.next} disabled={isLast || busy} className={cn(step, isLast && "invisible")}>
                Next
                <ArrowRight className="w-4 h-4 rtl:rotate-180" />
              </Button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
