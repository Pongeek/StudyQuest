"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { motion } from "framer-motion";
import { Check, ChevronLeft, ChevronRight, DoorOpen, Flag, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dotStatus, type DotStatus, type EngineQuestion } from "@/lib/quiz-session";
import { cn } from "@/lib/utils";
import type { EngineTheme } from "./themes";
import type { QuizSessionControls } from "./useQuizSession";

const DOT: Record<Exclude<DotStatus, "current">, string> = {
  correct: "bg-green-500/15 text-green-400 border border-green-500/30",
  wrong: "bg-red-500/15 text-red-400 border border-red-500/30",
  answered: "bg-indigo-500/10 text-indigo-300 border border-indigo-500/25",
  skipped: "bg-amber-500/10 text-amber-400 border border-amber-500/30",
  unanswered: "bg-slate-800/40 text-slate-500 border border-slate-700/40 hover:border-slate-500 hover:text-slate-300 hover:bg-slate-800/60",
};

interface QuestionNavigatorProps<Q extends EngineQuestion> {
  quiz: QuizSessionControls<Q>;
  theme: EngineTheme;
  /** "quiz", "review" or "exam", for the Leave button. */
  name: string;
  reveal: boolean;
  heading: ReactNode;
  subheading?: ReactNode;
  /** Colour of the small mark on questions not yet answered. */
  mark?: (question: Q) => string;
}

/** Progress bar, question numbers and the Finish button. */
export default function QuestionNavigator<Q extends EngineQuestion>({
  quiz, theme, name, reveal, heading, subheading, mark,
}: QuestionNavigatorProps<Q>) {
  const { session, unanswered, busy } = quiz;
  const total = session.questions.length;
  const answered = total - unanswered;
  const allDone = unanswered === 0;
  const strip = useRef<HTMLDivElement>(null);
  const dots = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    dots.current[session.index]?.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
  }, [session.index]);

  const scroll = (direction: 1 | -1) => {
    const el = strip.current;
    el?.scrollBy({ left: Math.max(140, Math.round(el.clientWidth * 0.7)) * direction, behavior: "smooth" });
  };
  const arrow = (direction: 1 | -1) => {
    const Icon = direction === 1 ? ChevronRight : ChevronLeft;
    return (
      <button
        type="button"
        onClick={() => scroll(direction)}
        aria-label={`Scroll question list ${direction === 1 ? "right" : "left"}`}
        className={cn("flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-white hover:bg-white/[0.04] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2", theme.ring)}
      >
        <Icon className="w-4 h-4" />
      </button>
    );
  };

  return (
    <div className={cn("rpg-card rounded-2xl overflow-hidden", theme.card)}>
      <div className="w-full h-1.5 bg-white/[0.06]">
        <motion.div
          className={cn("h-full rounded-r-full", allDone ? "bg-emerald-500" : theme.bar)}
          animate={{ width: `${(answered / total) * 100}%` }}
          transition={{ duration: 0.4, ease: "easeOut" }}
        />
      </div>

      <div className="p-4 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">{heading}</div>
          <div className="flex items-center gap-3 flex-shrink-0">
            <span className="text-sm font-bold text-slate-400 tabular-nums">
              <span className={allDone ? "text-green-400" : theme.text}>{answered}</span>
              <span className="text-slate-600 mx-0.5">/</span>
              {total}
            </span>
            <button
              type="button"
              onClick={() => quiz.setAsking("leave")}
              aria-label={`Leave ${name}`}
              className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-red-400 hover:bg-red-500/10 border border-white/[0.07] hover:border-red-500/30 rounded-lg px-2.5 py-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
            >
              <DoorOpen className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>

        {subheading}

        <div className="flex items-center gap-1.5">
          {arrow(-1)}
          <div ref={strip} className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide py-2 px-1 flex-1 min-w-0 scroll-smooth">
            {session.questions.map((question, index) => {
              const status = dotStatus(session, index, reveal);
              return (
                <button
                  key={question.id}
                  type="button"
                  ref={(el) => { dots.current[index] = el; }}
                  onClick={() => quiz.goTo(index)}
                  disabled={busy}
                  aria-label={`Question ${index + 1} — ${status}`}
                  className={cn(
                    "relative flex-shrink-0 w-8 h-8 rounded-lg text-xs font-bold transition-all duration-200 flex items-center justify-center",
                    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900",
                    theme.ring,
                    status === "current" ? theme.dot : DOT[status]
                  )}
                >
                  {status === "unanswered" && mark && (
                    <span className={cn("absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full opacity-70", mark(question))} />
                  )}
                  {status === "correct" ? <Check className="w-3.5 h-3.5" /> : status === "wrong" ? <X className="w-3.5 h-3.5" /> : index + 1}
                </button>
              );
            })}
          </div>
          {arrow(1)}
          <Button
            onClick={quiz.finish}
            disabled={busy}
            size="sm"
            className={cn(
              "flex-shrink-0 gap-1.5 text-xs font-bold transition-all duration-150 rounded-lg ml-1",
              allDone ? "bg-emerald-500 hover:bg-emerald-400 text-white" : theme.button
            )}
          >
            <Flag className="w-3.5 h-3.5" />
            {allDone ? "Finish" : `${unanswered} left`}
          </Button>
        </div>
      </div>
    </div>
  );
}
