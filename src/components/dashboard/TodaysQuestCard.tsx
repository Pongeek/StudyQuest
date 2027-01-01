import Link from "next/link";
import {
  ArrowRight, BookOpen, Brain, CalendarDays, Check, ChevronRight, Flame, Gem, Skull, Swords, Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { DailyActivity } from "@/lib/daily-activity";
import type { QuestExtra, QuestStep, TodaysQuest, UpcomingExam } from "@/lib/todays-quest";

const STEP_STYLE = {
  review: { Icon: Brain, tone: "text-cyan-300", cta: "Start review" },
  runes: { Icon: Gem, tone: "text-purple-300", cta: "Drill runes" },
  learn: { Icon: BookOpen, tone: "text-indigo-300", cta: "Start topic" },
  boss: { Icon: Skull, tone: "text-red-300", cta: "Enter arena" },
  grimoire: { Icon: Swords, tone: "text-amber-300", cta: "" },
} as const;

const CTA =
  "font-pixel text-xs sm:text-sm uppercase tracking-wide w-full sm:w-auto min-h-12 px-6 py-3 inline-flex items-center justify-center gap-2.5 bg-amber-500 text-slate-950 shadow-[0_4px_0_0_#78350f] transition-[transform,box-shadow] duration-150 hover:translate-y-0.5 hover:shadow-[0_2px_0_0_#78350f] active:translate-y-1 active:shadow-none pixel-focus";

interface TodaysQuestCardProps {
  quest: TodaysQuest;
  activity: DailyActivity;
  streak: number;
  /** Studied yesterday but not yet today. */
  streakAtRisk: boolean;
  /** Where to send the student when there is nothing to do. */
  fallbackHref: string;
  /** False while the first upload is still being read. */
  hasTopics: boolean;
}

/** The dashboard's one main action: today's study session, step by step. */
export default function TodaysQuestCard({
  quest, activity, streak, streakAtRisk, fallbackHref, hasTopics,
}: TodaysQuestCardProps) {
  const { steps, next, minutesLeft, exam, extras } = quest;
  const doneCount = steps.filter((s) => s.done).length;
  const complete = steps.length > 0 && !next;
  const rgb = complete ? "34 197 94" : "99 102 241";

  const title = next
    ? doneCount === 0
      ? `${steps.length} ${steps.length === 1 ? "step" : "steps"}, about ${minutesLeft} min`
      : `${doneCount} of ${steps.length} done, about ${minutesLeft} min left`
    : complete
      ? "Quest complete"
      : hasTopics
        ? "Everything is mastered"
        : "Your first quest is on its way";

  return (
    <section
      aria-labelledby="todays-quest-heading"
      style={{ ["--alive-rgb" as string]: rgb, ["--w-rgb" as string]: rgb }}
      className={cn(
        "rpg-card card-alive rounded-2xl relative overflow-hidden",
        next && "widget-breathe"
      )}
    >
      <span aria-hidden className="absolute inset-0 hud-hero-texture pointer-events-none" />

      <div className="relative p-5 sm:p-6">
        <h1
          id="todays-quest-heading"
          className={cn("font-pixel text-sm sm:text-base", complete ? "text-green-300" : "text-amber-300")}
        >
          Today&apos;s quest
        </h1>
        <p className="mt-2 text-lg sm:text-xl font-bold text-white">{title}</p>

        {(streakAtRisk || exam) && (
          <div className="mt-2 flex flex-col sm:flex-row sm:flex-wrap gap-x-5 gap-y-1.5 text-sm text-slate-300">
            {streakAtRisk && (
              <p className="flex items-center gap-2">
                <Flame aria-hidden className="w-4 h-4 text-orange-400 shrink-0" />
                Finish one step today to keep your {streak}-day streak
              </p>
            )}
            {exam && <ExamLine exam={exam} />}
          </div>
        )}

        {steps.length > 0 ? (
          <ol className="mt-4 space-y-2">
            {steps.map((step) => (
              <StepRow key={step.kind} step={step} isNext={step === next} />
            ))}
          </ol>
        ) : (
          <p className="mt-2 text-sm text-slate-300">
            {hasTopics
              ? "Nothing is due today. Add a new chapter, or play any topic again."
              : "Topics appear here as soon as your PDF has been read."}
          </p>
        )}

        {complete && (
          <p className="mt-4 flex items-center gap-2 text-sm text-slate-300">
            <Trophy aria-hidden className="w-4 h-4 text-amber-400 shrink-0" />
            That is enough for today. Come back tomorrow for the next quest.
          </p>
        )}

        {next && (
          <div className="mt-5">
            <Link href={next.href} className={CTA}>
              {STEP_STYLE[next.kind].cta}
              <ArrowRight aria-hidden className="w-4 h-4" />
            </Link>
          </div>
        )}
        {steps.length === 0 && (
          <div className="mt-5">
            <Link href={fallbackHref} className={CTA}>
              Open course
              <ArrowRight aria-hidden className="w-4 h-4" />
            </Link>
          </div>
        )}

        {activity.xp + activity.questions > 0 && (
          <p className="mt-5 text-sm text-slate-400 tabular-nums">
            Today so far: <span className="text-amber-300 font-semibold">+{activity.xp} XP</span>
            {activity.questions > 0 &&
              `, ${activity.correct} of ${activity.questions} correct`}
            {activity.minutes > 0 && `, ${activity.minutes} min`}
          </p>
        )}
      </div>

      {extras.length > 0 && (
        <details className="group relative border-t border-white/[0.07]" open={complete}>
          <summary className="min-h-12 px-5 sm:px-6 flex items-center justify-between gap-3 cursor-pointer list-none [&::-webkit-details-marker]:hidden text-sm font-medium text-slate-300 hover:text-white">
            More training
            <ChevronRight aria-hidden className="w-4 h-4 transition-transform duration-150 group-open:rotate-90" />
          </summary>
          <ul className="px-2 sm:px-3 pb-3">
            {extras.map((extra) => (
              <ExtraRow key={extra.href} extra={extra} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function ExamLine({ exam }: { exam: UpcomingExam }) {
  const when =
    exam.daysLeft === 0 ? "today" : exam.daysLeft === 1 ? "tomorrow" : `in ${exam.daysLeft} days`;
  return (
    <Link
      href={`/dashboard/courses/${exam.courseId}`}
      className="flex items-center gap-2 hover:text-white"
    >
      <CalendarDays aria-hidden className="w-4 h-4 text-amber-400 shrink-0" />
      <span>
        <bdi>{exam.label}</bdi> {when}
        {exam.topicsLeft > 0 &&
          `, ${exam.topicsLeft} ${exam.topicsLeft === 1 ? "topic" : "topics"} left to master`}
      </span>
    </Link>
  );
}

function StepRow({ step, isNext }: { step: QuestStep; isNext: boolean }) {
  const { Icon, tone } = STEP_STYLE[step.kind];
  return (
    <li>
      <Link
        href={step.href}
        aria-current={isNext ? "step" : undefined}
        className={cn(
          "flex items-center gap-3 rounded-xl border px-3 py-2.5 min-h-14 transition-colors",
          isNext
            ? "border-amber-400/40 bg-amber-500/[0.07] hover:bg-amber-500/[0.11]"
            : "border-white/[0.07] bg-white/[0.02] hover:bg-white/[0.05]"
        )}
      >
        <span
          className={cn(
            "w-9 h-9 shrink-0 rounded-lg flex items-center justify-center",
            step.done ? "bg-green-500/15 text-green-400" : cn("bg-white/[0.05]", tone)
          )}
        >
          {step.done ? <Check aria-hidden className="w-5 h-5" /> : <Icon aria-hidden className="w-5 h-5" />}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block text-sm font-semibold line-clamp-2",
              step.done ? "text-slate-400" : "text-white"
            )}
          >
            {step.label} {step.subject && <bdi>{step.subject}</bdi>}
            {step.done && <span className="sr-only"> (done)</span>}
          </span>
          {step.detail && !step.done && (
            <span className="block text-xs text-slate-400 truncate"><bdi>{step.detail}</bdi></span>
          )}
        </span>
        {!step.done && (
          <span className="shrink-0 text-xs text-slate-400 tabular-nums">{step.minutes} min</span>
        )}
      </Link>
    </li>
  );
}

function ExtraRow({ extra }: { extra: QuestExtra }) {
  const { Icon, tone } = STEP_STYLE[extra.kind];
  return (
    <li>
      <Link
        href={extra.href}
        className="flex items-center gap-3 min-h-11 px-3 py-2 rounded-lg text-sm text-slate-200 hover:bg-white/[0.05]"
      >
        <Icon aria-hidden className={cn("w-4 h-4 shrink-0", tone)} />
        <span className="min-w-0 flex-1 line-clamp-2">
          {extra.label} {extra.subject && <bdi>{extra.subject}</bdi>}
        </span>
        <ChevronRight aria-hidden className="w-4 h-4 shrink-0 text-slate-500" />
      </Link>
    </li>
  );
}
