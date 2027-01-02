"use client";

import { useState, type ComponentProps } from "react";
import { useRouter } from "next/navigation";
import { Brain } from "lucide-react";
import { XPBurstProvider, useXPBurst } from "@/components/effects/XPBurst";
import { PracticeFeedback, PracticeHeader } from "@/components/quiz/engine/PracticeParts";
import QuestionPlayer from "@/components/quiz/engine/QuestionPlayer";
import { THEMES } from "@/components/quiz/engine/themes";
import { useQuizSession } from "@/components/quiz/engine/useQuizSession";
import { INLINE_COPY } from "@/lib/loading-copy";
import { isPass, type EngineQuestion } from "@/lib/quiz-session";
import { REVIEW_XP_PER_CORRECT } from "@/lib/spaced-repetition";
import { useSound } from "@/lib/useSound";
import { cn, contentDir } from "@/lib/utils";
import ReviewSummary from "./ReviewSummary";

interface ReviewQuestion extends EngineQuestion {
  type: "mcq" | "open";
  difficulty: number;
  topicId: string;
  topicTitle: string;
}

interface ReviewEngineProps {
  sessionId: string;
  questions: ReviewQuestion[];
}

const theme = THEMES.cyan;
const TOPIC_COLORS = ["bg-cyan-500", "bg-violet-500", "bg-amber-500", "bg-emerald-500", "bg-rose-500"];

/** Spaced review (and Grimoire sessions): questions from several topics, marked at once. */
function Review({ sessionId, questions }: ReviewEngineProps) {
  const router = useRouter();
  const { fireBurst } = useXPBurst();
  const { play } = useSound();
  const [summary, setSummary] = useState<ComponentProps<typeof ReviewSummary> | null>(null);

  const quiz = useQuizSession({
    sessionId,
    questions,
    answerUrl: `/api/review/${sessionId}/answer`,
    completeUrl: `/api/review/${sessionId}/complete`,
    confidenceUrl: (answerId) => `/api/review/answers/${answerId}/confidence`,
    answerFields: ({ topicId }) => ({ topicId }),
    onGraded: (_question, { score }) => {
      if (!isPass(score)) return play("wrong");
      fireBurst({ amount: REVIEW_XP_PER_CORRECT });
      play("correct");
      play("xp", "normal");
    },
    onComplete: setSummary,
  });
  const { question } = quiz;

  if (summary) return <ReviewSummary {...summary} />;
  if (!question) return null;

  const topics = [...new Set(questions.map((q) => q.topicId))];
  const topicColor = (q: ReviewQuestion) => TOPIC_COLORS[topics.indexOf(q.topicId) % TOPIC_COLORS.length];

  return (
    <QuestionPlayer
      quiz={quiz}
      theme={theme}
      reveal
      leave={{
        name: "review",
        label: "Leave Review",
        note: "Pick it back up from the review page later.",
        onLeave: () => router.push("/dashboard/review"),
      }}
      heading={
        <>
          <Brain className="w-4 h-4 text-cyan-400 flex-shrink-0" />
          <span className="font-semibold text-xs text-cyan-400 uppercase tracking-widest">Training Mode</span>
        </>
      }
      subheading={
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full border bg-cyan-500/10 border-cyan-500/20 text-cyan-300">
            <span className={cn("w-2 h-2 rounded-full flex-shrink-0", topicColor(question))} />
            Reviewing: <span dir={contentDir(question.topicTitle)}>{question.topicTitle}</span>
          </span>
        </div>
      }
      mark={topicColor}
      cardHeader={<PracticeHeader quiz={quiz} theme={theme} />}
      writing={{ placeholder: "Write your answer here...", hint: "Explain your understanding in your own words." }}
      submit={{ icon: Brain, busyLabel: quiz.finishing ? INLINE_COPY.reviewFinish : INLINE_COPY.reviewGrade }}
      feedback={<PracticeFeedback quiz={quiz} kind="review" />}
    />
  );
}

export default function ReviewEngine(props: ReviewEngineProps) {
  return (
    <XPBurstProvider>
      <Review {...props} />
    </XPBurstProvider>
  );
}
