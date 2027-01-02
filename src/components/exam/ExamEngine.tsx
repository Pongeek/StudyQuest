"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { BookOpen, CheckCircle, Clock, RotateCcw, Swords } from "lucide-react";
import AutoRecoverBoundary from "@/components/effects/AutoRecoverBoundary";
import GradingOverlay from "@/components/effects/GradingOverlay";
import QuestionPlayer, { TypeBadge } from "@/components/quiz/engine/QuestionPlayer";
import { THEMES, TIMED_THEME } from "@/components/quiz/engine/themes";
import { useCelebration } from "@/components/quiz/engine/useCelebration";
import { useQuizSession } from "@/components/quiz/engine/useQuizSession";
import { Button } from "@/components/ui/button";
import { isChoice, levelUpFrom, sessionResults, type EngineQuestion } from "@/lib/quiz-session";
import { contentDir } from "@/lib/utils";
import ExamDebrief from "./ExamDebrief";

export interface ExamQuestion extends EngineQuestion {
  marks: number;
  order_index: number;
}

interface ExamEngineProps {
  examSessionId: string;
  courseId: string;
  questions: ExamQuestion[];
  mode: "timed" | "assisted";
  examTitle: string;
  /** XP before this session, to notice a level-up. */
  userTotalXp?: number;
}

interface Debrief {
  predictedScore: number;
  examReadiness: string;
  strongestAreas: string[];
  criticalGaps: string[];
  recommendedTopics: string[];
  summary: string;
  xpEarned: number;
}

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Practice exam. Like the real thing, nothing says whether an answer was right
 * until the debrief: no colours, sounds, XP or combo on screen, in both modes.
 */
export default function ExamEngine({ examSessionId, courseId, questions, mode, examTitle, userTotalXp = 0 }: ExamEngineProps) {
  const router = useRouter();
  const celebration = useCelebration();
  const [debrief, setDebrief] = useState<Debrief | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const timed = mode === "timed";

  const quiz = useQuizSession({
    sessionId: examSessionId,
    questions,
    answerUrl: `/api/exams/${examSessionId}/answer`,
    completeUrl: `/api/exams/${examSessionId}/complete`,
    // Counted silently, for the Combo Breaker achievement.
    completeBody: ({ maxCombo }) => ({ maxCombo }),
    onComplete: (data) => {
      setDebrief(data);
      celebration.start(levelUpFrom(data.previousTotalXp ?? userTotalXp, data.xpEarned ?? 0), data.newAchievements);
    },
  });
  const { session, question, answer } = quiz;

  const running = timed && !quiz.finishing && !debrief;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setElapsedSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [running]);

  if (debrief && celebration.phase === "done") {
    const results = sessionResults(session).map((result, i) => ({
      ...result,
      marks: questions[i].marks,
      modelAnswer: session.answers[result.questionId].grade?.modelAnswer,
      options: isChoice(questions[i]) ? questions[i].options! : undefined,
      correctAnswer: questions[i].correct_answer ?? undefined,
    }));
    // If the debrief cannot render, the boundary reloads the page, which then
    // shows the saved debrief from the server.
    return (
      <AutoRecoverBoundary label="ExamDebrief">
        <ExamDebrief
          courseId={courseId}
          examTitle={examTitle}
          predictedScore={debrief.predictedScore}
          examReadiness={debrief.examReadiness}
          strongestAreas={debrief.strongestAreas}
          criticalGaps={debrief.criticalGaps}
          recommendedTopics={debrief.recommendedTopics}
          summary={debrief.summary}
          xpEarned={debrief.xpEarned}
          results={results}
          elapsedSeconds={elapsedSeconds}
          mode={mode}
        />
      </AutoRecoverBoundary>
    );
  }
  if (!question || !answer) return null;

  const totalMarks = questions.reduce((sum, q) => sum + q.marks, 0);
  const theme = timed ? TIMED_THEME : THEMES.indigo;

  return (
    <>
      <GradingOverlay show={quiz.finishing} kind="exam" />
      {celebration.overlays}

      <QuestionPlayer
        quiz={quiz}
        theme={theme}
        reveal={false}
        leave={{
          name: "exam",
          label: "Leave Exam",
          note: "You can resume from your past sessions at any time.",
          onLeave: () => router.push(`/dashboard/courses/${courseId}/exam`),
        }}
        heading={
          <>
            {timed ? (
              <span className="flex items-center gap-1.5 text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-full px-3 py-1 text-xs font-bold tabular-nums">
                <Clock className="w-3.5 h-3.5" />
                {formatTime(elapsedSeconds)}
              </span>
            ) : (
              <span className="flex items-center gap-1.5 text-indigo-400 bg-indigo-500/10 border border-indigo-500/20 rounded-full px-3 py-1 text-xs font-bold">
                <BookOpen className="w-3.5 h-3.5" />
                Untimed
              </span>
            )}
            <span dir={contentDir(examTitle)} className="text-sm text-slate-400 font-medium truncate">{examTitle}</span>
          </>
        }
        cardHeader={
          <>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold px-3 py-1 rounded-full border bg-amber-500/10 border-amber-500/20 text-amber-400 whitespace-nowrap">
                {question.marks} mark{question.marks !== 1 ? "s" : ""}
              </span>
              {isChoice(question) && <TypeBadge question={question} theme={theme} />}
            </div>
            <span className="text-xs text-slate-600 font-medium">
              Q{session.index + 1} of {questions.length} · {totalMarks} total marks
            </span>
          </>
        }
        writing={timed
          ? { placeholder: "Write your answer...", hint: "Write thoroughly — AI grades on conceptual accuracy." }
          : { placeholder: "Write your answer — AI will provide detailed feedback...", hint: "Write thoroughly — AI gives detailed feedback." }}
        submit={{ icon: Swords, busyLabel: "Grading..." }}
        feedback={
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-lg px-4 py-3 border border-white/[0.07] bg-white/[0.02] flex items-center justify-between gap-3 text-sm text-slate-400"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <CheckCircle className="w-4 h-4 text-slate-500 flex-shrink-0" />
              <span>Answer locked in. Full results at the end of the exam.</span>
            </div>
            {/* Sending again replaces the saved answer. */}
            <Button
              variant="outline"
              size="sm"
              disabled={quiz.busy}
              onClick={() => quiz.updateAnswer({ grade: null })}
              className="border-white/[0.10] text-slate-300 hover:bg-white/[0.05] hover:text-white shrink-0 gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Edit answer
            </Button>
          </motion.div>
        }
      />
    </>
  );
}
