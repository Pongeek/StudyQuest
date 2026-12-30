/**
 * Turns the answers SAVED on the server into a session result.
 *
 * The completion routes used to trust the `answers` array the browser posted,
 * so XP could be paid for scores that were never graded. The saved rows are
 * the only source of truth; the request body is not consulted.
 */

/** Score at or above which an answer counts as correct (combo + correct count). */
export const CORRECT_THRESHOLD = 0.7;

export interface SessionQuestionRow {
  id: string;
  type: "mcq" | "open";
  content: string;
}

export interface SavedAnswerRow {
  question_id: string;
  user_answer: string | null;
  ai_score: number | string | null;
  ai_feedback: string | null;
  answered_at: string;
  confidence?: string | null;
}

export interface SessionResult {
  /** One entry per question; unanswered questions score 0. */
  answers: Array<{
    questionId: string;
    question: string;
    type: "mcq" | "open";
    userAnswer: string;
    score: number;
    feedback: string;
  }>;
  /** Only the questions that were actually answered (for SM-2). */
  answeredRows: Array<{ ai_score: number; confidence: string | null }>;
  scorePct: number;
  correctCount: number;
  maxCombo: number;
}

/**
 * `questions` is every question the session asks. A question answered more
 * than once (page reloaded mid-session) counts once, using the latest answer,
 * which is the one the student last saw graded.
 */
export function buildSessionResult(
  questions: SessionQuestionRow[],
  savedAnswers: SavedAnswerRow[],
): SessionResult {
  const questionIds = new Set(questions.map((q) => q.id));
  const chronological = savedAnswers
    .filter((a) => questionIds.has(a.question_id))
    .slice()
    .sort((a, b) => Date.parse(a.answered_at) - Date.parse(b.answered_at));

  const latest = new Map<string, SavedAnswerRow>();
  for (const answer of chronological) {
    // Delete first so the Map keeps the order of the LATEST answers.
    latest.delete(answer.question_id);
    latest.set(answer.question_id, answer);
  }

  let combo = 0;
  let maxCombo = 0;
  for (const answer of latest.values()) {
    combo = Number(answer.ai_score ?? 0) >= CORRECT_THRESHOLD ? combo + 1 : 0;
    maxCombo = Math.max(maxCombo, combo);
  }

  const answers = questions.map((q) => {
    const saved = latest.get(q.id);
    return {
      questionId: q.id,
      question: q.content,
      type: q.type,
      userAnswer: saved?.user_answer ?? "",
      score: Number(saved?.ai_score ?? 0),
      feedback: saved ? saved.ai_feedback ?? "" : "Unanswered",
    };
  });

  return {
    answers,
    answeredRows: [...latest.values()].map((a) => ({
      ai_score: Number(a.ai_score ?? 0),
      confidence: a.confidence ?? null,
    })),
    scorePct:
      answers.length > 0
        ? (answers.reduce((sum, a) => sum + a.score, 0) / answers.length) * 100
        : 0,
    correctCount: answers.filter((a) => a.score >= CORRECT_THRESHOLD).length,
    maxCombo,
  };
}
