"use client";

import { Textarea } from "@/components/ui/textarea";
import AnswerImagePicker from "@/components/quiz/AnswerImagePicker";
import MarkdownInline from "@/components/quiz/MarkdownInline";
import { isChoice, splitOption, type AnswerState, type EngineQuestion } from "@/lib/quiz-session";
import { cn, isRTLText } from "@/lib/utils";
import type { EngineTheme } from "./themes";

interface AnswerInputProps {
  question: EngineQuestion;
  answer: AnswerState;
  theme: EngineTheme;
  busy: boolean;
  /** Off in exams: a sent choice only stays selected, with no sign of right or wrong. */
  reveal: boolean;
  placeholder: string;
  hint?: string;
  onChange: (patch: Partial<AnswerState>) => void;
}

/** Options to pick from, or a text box with an optional drawing. */
export default function AnswerInput({ question, answer, theme, busy, reveal, placeholder, hint, onChange }: AnswerInputProps) {
  const rtl = isRTLText(question.content);
  const answered = answer.grade !== null;
  const locked = answered || busy;

  if (!isChoice(question)) {
    return (
      <div className="space-y-2">
        <Textarea
          dir="auto"
          value={answer.text}
          onChange={(event) => onChange({ text: event.target.value })}
          disabled={locked}
          placeholder={placeholder}
          className={cn("bg-slate-800/50 border-slate-700/50 text-white placeholder:text-slate-600 min-h-[120px] resize-none", theme.field)}
        />
        {!answered && (
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <AnswerImagePicker image={answer.image} onChange={(image) => onChange({ image })} disabled={busy} dir={rtl ? "rtl" : "ltr"} />
            {hint && <p className="text-xs text-slate-600">{hint}</p>}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {question.options!.map((option, index) => {
        const selected = option === answer.selectedOption;
        const state = answered && reveal
          ? option === question.correct_answer ? "correct" : selected ? "wrong" : "default"
          : selected ? "selected" : "default";
        // The letter sits in its own flex tile. In one run of text, "C." glues
        // itself to a Latin term at the start of a Hebrew option ("C.NFA").
        const { letter, body } = splitOption(option, index);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={selected}
            disabled={locked}
            onClick={() => onChange({ selectedOption: option })}
            className={cn(
              "w-full flex items-center gap-3 px-4 py-3 sm:px-5 sm:py-4 rounded-xl border transition-all duration-200 text-sm",
              rtl ? "flex-row-reverse text-right" : "text-left",
              state === "default" && ["border-slate-700/50 bg-slate-800/30 text-slate-300 hover:text-white", theme.option],
              state === "selected" && theme.selected,
              state === "correct" && "border-green-500/60 bg-green-500/10 text-green-300 glow-green",
              state === "wrong" && "border-red-500/60 bg-red-500/10 text-red-300 glow-red",
              answered && state === "default" && "opacity-40"
            )}
          >
            <span
              className={cn(
                "flex-shrink-0 w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold transition-colors duration-200",
                state === "default" && "bg-white/[0.05] text-slate-400",
                state === "selected" && theme.selectedTile,
                state === "correct" && "bg-green-500/30 text-green-300",
                state === "wrong" && "bg-red-500/30 text-red-300"
              )}
            >
              {letter}
            </span>
            <MarkdownInline className="flex-1">{body}</MarkdownInline>
          </button>
        );
      })}
    </div>
  );
}
