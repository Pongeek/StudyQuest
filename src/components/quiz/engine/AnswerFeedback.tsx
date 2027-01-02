"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";
import { CheckCircle, HelpCircle, XCircle } from "lucide-react";
import ClarifierThread from "@/components/quiz/ClarifierThread";
import ConfidenceRow from "@/components/quiz/ConfidenceRow";
import LuckyGuessExplanation from "@/components/quiz/LuckyGuessExplanation";
import MarkdownContent from "@/components/quiz/MarkdownContent";
import { isChoice, isPass, type AnswerState, type Confidence, type EngineQuestion, type Grade } from "@/lib/quiz-session";
import { cn, isRTLText } from "@/lib/utils";

/** The coloured result under a graded question. Exams never render this. */
export function AnswerFeedback({ question, grade, words, children }: {
  question: EngineQuestion;
  grade: Grade;
  words: { right: string; wrong: string; score: string };
  children?: ReactNode;
}) {
  const passed = isPass(grade.score);
  const Icon = passed ? CheckCircle : XCircle;
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("rounded-xl p-5 space-y-3 border", passed ? "bg-green-500/10 border-green-500/20" : "bg-red-500/10 border-red-500/20")}
    >
      <div className="flex items-center gap-2">
        <Icon className={cn("w-5 h-5 flex-shrink-0", passed ? "text-green-400" : "text-red-400")} />
        <span className={cn("font-bold text-sm", passed ? "text-green-300" : "text-red-300")}>
          {isChoice(question) ? (passed ? words.right : words.wrong) : `${words.score}: ${Math.round(grade.score * 100)}%`}
        </span>
      </div>
      <MarkdownContent className="text-sm text-slate-300">{grade.feedback}</MarkdownContent>
      {!passed && (
        <div className="pt-3 border-t border-slate-700/50">
          <p className="text-xs text-slate-500 mb-1 font-semibold uppercase tracking-wider">Correct answer</p>
          <MarkdownContent className="text-sm text-white">{question.correct_answer ?? ""}</MarkdownContent>
          {question.explanation && (
            <MarkdownContent className="text-xs text-slate-400 italic mt-2">{question.explanation}</MarkdownContent>
          )}
        </div>
      )}
      {children}
    </motion.div>
  );
}

/**
 * "How sure were you?" plus the help that fits: a chat after a wrong answer, or
 * a short explanation after a lucky guess. Needs the saved answer's id.
 */
export function AnswerFollowUp({ kind, question, answer, onRate, onToggleHelp }: {
  kind: "quiz" | "review";
  question: EngineQuestion;
  answer: AnswerState;
  onRate: (confidence: Confidence) => void;
  onToggleHelp: (open: boolean) => void;
}) {
  const { grade, confidence, clarifierOpen } = answer;
  if (!grade?.answerId) return null;
  const dir = isRTLText(question.content) ? "rtl" : "ltr";
  const passed = isPass(grade.score);
  return (
    <>
      <ConfidenceRow value={confidence} dir={dir} onChange={onRate} />
      {!passed && !clarifierOpen && (
        <button
          type="button"
          onClick={() => onToggleHelp(true)}
          className="mt-3 inline-flex items-center gap-1.5 pixel-chip px-3 py-1.5 font-semibold text-xs tracking-wider text-indigo-300 border border-indigo-500/30 hover:bg-indigo-500/10"
        >
          <HelpCircle className="w-3.5 h-3.5" />
          HELP ME UNDERSTAND →
        </button>
      )}
      {!passed && clarifierOpen && (
        <ClarifierThread answerKind={kind} answerId={grade.answerId} dir={dir} onClose={() => onToggleHelp(false)} />
      )}
      {passed && confidence === "guessed" && (
        <LuckyGuessExplanation answerKind={kind} answerId={grade.answerId} dir={dir} />
      )}
    </>
  );
}
