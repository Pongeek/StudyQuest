"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Swords } from "lucide-react";
import ComboHUD from "@/components/effects/ComboHUD";
import GradingOverlay from "@/components/effects/GradingOverlay";
import { XPBurstProvider, useXPBurst } from "@/components/effects/XPBurst";
import { isPass, levelUpFrom, sessionResults, xpTier, type EngineQuestion } from "@/lib/quiz-session";
import { useSound } from "@/lib/useSound";
import { contentDir } from "@/lib/utils";
import { XP_REWARDS } from "@/lib/xp";
import { PracticeFeedback, PracticeHeader } from "./engine/PracticeParts";
import QuestionPlayer from "./engine/QuestionPlayer";
import { THEMES } from "./engine/themes";
import { useCelebration } from "./engine/useCelebration";
import { useQuizSession } from "./engine/useQuizSession";
import SessionDebrief from "./SessionDebrief";

interface Question extends EngineQuestion {
  type: "mcq" | "open";
  difficulty: number;
}

interface QuizEngineProps {
  sessionId: string;
  topicId: string;
  courseId: string;
  questions: Question[];
  topicTitle: string;
  /** XP before this session, to notice a level-up. */
  userTotalXp: number;
}

interface QuizSummary {
  xpEarned: number;
  scorePct: number;
  debrief: { strengths: string[]; gaps: string[]; next_topic: string; reason: string } | null;
  masteryEvolution?: { topicId: string; fromLevel: number; toLevel: number } | null;
  confidenceEffect?: {
    kind: "overconfident-stumble" | "confident-mastery" | "lucky-win";
    line: string;
  } | null;
}

const theme = THEMES.indigo;

/** Practice quiz: every answer is marked at once, with combos and XP. */
function Quiz({ sessionId, topicId, courseId, questions, topicTitle, userTotalXp }: QuizEngineProps) {
  const router = useRouter();
  const { fireBurst } = useXPBurst();
  const { play } = useSound();
  const celebration = useCelebration();
  const [summary, setSummary] = useState<QuizSummary | null>(null);

  const quiz = useQuizSession({
    sessionId,
    questions,
    answerUrl: "/api/quiz/answers",
    completeUrl: `/api/quiz/sessions/${sessionId}/complete`,
    confidenceUrl: (answerId) => `/api/quiz/answers/${answerId}/confidence`,
    answerFields: () => ({ sessionId, topicTitle }),
    onGraded: (question, { score }, combo) => {
      if (!isPass(score)) return play("wrong");
      // An estimate for instant feedback; the server decides the real XP at the end.
      const xp = question.type === "mcq" ? XP_REWARDS.mcq_correct
        : score >= 0.9 ? XP_REWARDS.open_excellent : XP_REWARDS.open_good;
      fireBurst({ amount: xp, combo: combo >= 2 ? combo : undefined });
      play("correct");
      play("xp", xpTier(xp));
      if (combo >= 2) play("combo", combo);
    },
    onComplete: (data) => {
      setSummary(data);
      celebration.start(levelUpFrom(userTotalXp, data.xpEarned), data.newAchievements);
    },
  });
  const { session } = quiz;

  if (summary && celebration.phase === "done") {
    return (
      <SessionDebrief
        xpEarned={summary.xpEarned}
        scorePct={summary.scorePct}
        debrief={summary.debrief}
        topicTitle={topicTitle}
        courseId={courseId}
        topicId={topicId}
        masteryEvolution={summary.masteryEvolution ?? null}
        confidenceEffect={summary.confidenceEffect ?? null}
        results={sessionResults(session)}
      />
    );
  }

  return (
    <>
      {/* Fixed overlays stay outside the sliding card: a transformed parent would drag them along. */}
      <ComboHUD count={session.combo} />
      <GradingOverlay show={quiz.finishing} kind="quiz" />
      {celebration.overlays}

      <QuestionPlayer
        quiz={quiz}
        theme={theme}
        reveal
        leave={{
          name: "quiz",
          label: "Leave Quiz",
          note: "You can resume from the topic page any time.",
          onLeave: () => router.push(`/dashboard/courses/${courseId}/topics/${topicId}`),
        }}
        heading={
          <>
            <Swords className="w-4 h-4 text-indigo-400 flex-shrink-0" />
            <span dir={contentDir(topicTitle)} className="text-sm text-slate-400 font-medium truncate">{topicTitle}</span>
          </>
        }
        cardHeader={<PracticeHeader quiz={quiz} theme={theme} />}
        writing={{
          placeholder: "Write your answer here... Or attach a diagram below if drawing is easier.",
          hint: "Write thoroughly -- the AI grades on conceptual accuracy.",
        }}
        submit={{ icon: Swords, busyLabel: "Grading..." }}
        feedback={<PracticeFeedback quiz={quiz} kind="quiz" />}
      />
    </>
  );
}

export default function QuizEngine(props: QuizEngineProps) {
  return (
    <XPBurstProvider>
      <Quiz {...props} />
    </XPBurstProvider>
  );
}
