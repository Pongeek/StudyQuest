import { calculateLevel, getLevelTitle } from "@/lib/xp";

/**
 * The rules shared by every question mode (quiz, boss, review, exam), with no
 * React in them. `useQuizSession` keeps one of these sessions in state; each
 * mode only decides what it looks like and when results are shown.
 */

export const PASS_SCORE = 0.7;
/** Shorter written answers are treated as not finished yet. */
export const MIN_WRITTEN_ANSWER = 3;

export type Confidence = "guessed" | "unsure" | "confident";

export interface EngineQuestion {
  id: string;
  type?: "mcq" | "open";
  content: string;
  options?: string[] | null;
  correct_answer?: string | null;
  explanation?: string | null;
}

export interface Grade {
  score: number;
  feedback: string;
  /** Present when the saved answer can carry a confidence rating and a follow-up chat. */
  answerId?: string | null;
  /** Exams only, for the debrief. */
  modelAnswer?: string;
}

export interface AnswerState {
  selectedOption: string | null;
  text: string;
  /** Drawing attached to a written answer. */
  image: File | null;
  grade: Grade | null;
  visited: boolean;
  skipped: boolean;
  confidence: Confidence | null;
  clarifierOpen: boolean;
}

export interface QuizSession<Q extends EngineQuestion> {
  questions: Q[];
  answers: Record<string, AnswerState>;
  index: number;
  /** Which way the last move went, for the slide animation. */
  direction: 1 | -1;
  combo: number;
  maxCombo: number;
}

const blankAnswer = (visited = false): AnswerState => ({
  selectedOption: null,
  text: "",
  image: null,
  grade: null,
  visited,
  skipped: false,
  confidence: null,
  clarifierOpen: false,
});

export const isPass = (score: number) => score >= PASS_SCORE;

/**
 * A multiple-choice question that lost its options is answered in writing. The
 * answer routes use this too, so the screen and the grading always agree.
 */
export const isChoice = (question: { type?: string | null; options?: string[] | null }) =>
  question.type === "mcq" && !!question.options?.length;

export function createSession<Q extends EngineQuestion>(questions: Q[]): QuizSession<Q> {
  return {
    questions,
    answers: Object.fromEntries(questions.map((q, i) => [q.id, blankAnswer(i === 0)])),
    index: 0,
    direction: 1,
    combo: 0,
    maxCombo: 0,
  };
}

export function patchAnswer<Q extends EngineQuestion>(
  session: QuizSession<Q>, id: string, patch: Partial<AnswerState>,
): QuizSession<Q> {
  const answer = session.answers[id];
  if (!answer) return session;
  return { ...session, answers: { ...session.answers, [id]: { ...answer, ...patch } } };
}

export function moveTo<Q extends EngineQuestion>(session: QuizSession<Q>, target: number): QuizSession<Q> {
  const { questions, answers, index } = session;
  if (target < 0 || target >= questions.length || target === index) return session;
  const from = questions[index].id;
  const left = answers[from].grade ? session : patchAnswer(session, from, { skipped: true });
  return {
    ...patchAnswer(left, questions[target].id, { visited: true }),
    index: target,
    direction: target > index ? 1 : -1,
  };
}

export function gradeAnswer<Q extends EngineQuestion>(
  session: QuizSession<Q>, id: string, grade: Grade,
): QuizSession<Q> {
  const combo = isPass(grade.score) ? session.combo + 1 : 0;
  return {
    ...patchAnswer(session, id, { grade, skipped: false }),
    combo,
    maxCombo: Math.max(session.maxCombo, combo),
  };
}

/**
 * Puts a regenerated question in the old one's place, with a blank answer.
 * Writing one can take minutes; a question graded meanwhile keeps its place.
 */
export function swapQuestion<Q extends EngineQuestion>(
  session: QuizSession<Q>, oldId: string, next: Partial<Q> & { id: string },
): QuizSession<Q> {
  if (session.answers[oldId]?.grade) return session;
  const answers = { ...session.answers, [next.id]: blankAnswer(true) };
  delete answers[oldId];
  return {
    ...session,
    questions: session.questions.map((q) => (q.id === oldId ? { ...q, ...next } : q)),
    answers,
  };
}

/** What a student would send for this question, or null while it is not ready. */
export function readyAnswer(question: EngineQuestion, answer: AnswerState) {
  if (isChoice(question)) {
    return answer.selectedOption ? { text: answer.selectedOption, image: null } : null;
  }
  const text = answer.text.trim();
  return text.length >= MIN_WRITTEN_ANSWER || answer.image ? { text, image: answer.image } : null;
}

export type DotStatus = "current" | "correct" | "wrong" | "answered" | "skipped" | "unanswered";

/** With `reveal` off (exams) an answered question never says if it was right. */
export function dotStatus<Q extends EngineQuestion>(
  session: QuizSession<Q>, index: number, reveal: boolean,
): DotStatus {
  if (index === session.index) return "current";
  const answer = session.answers[session.questions[index].id];
  if (answer.grade) {
    if (!reveal) return "answered";
    return isPass(answer.grade.score) ? "correct" : "wrong";
  }
  return answer.skipped ? "skipped" : "unanswered";
}

export const answeredCount = <Q extends EngineQuestion>(session: QuizSession<Q>) =>
  session.questions.filter((q) => session.answers[q.id].grade).length;

/** What "Your answer" shows afterwards, when a drawing may be all the student sent. */
export const answerText = (text: string | null | undefined, hasDrawing: boolean) =>
  text || (hasDrawing ? "Answered with a drawing." : "");

/** One line per question for the results screen; blanks score 0. */
export function sessionResults<Q extends EngineQuestion>(session: QuizSession<Q>) {
  return session.questions.map((question) => {
    const { grade, selectedOption, text, image } = session.answers[question.id];
    return {
      questionId: question.id,
      question: question.content,
      userAnswer: !grade ? "" : isChoice(question) ? selectedOption ?? "" : answerText(text.trim(), !!image),
      score: grade?.score ?? 0,
      feedback: grade?.feedback ?? "Unanswered",
      type: question.type ?? ("open" as const),
    };
  });
}

/** Splits "B. Four" into its letter and text. Options without a letter get one by position. */
export function splitOption(option: string, index: number) {
  const match = option.match(/^([A-H])\.\s*/);
  return match
    ? { letter: match[1], body: option.slice(match[0].length) }
    : { letter: String.fromCharCode(65 + index), body: option };
}

export interface LevelUp {
  fromLevel: number;
  toLevel: number;
  newRank?: string;
}

/** The level-up to celebrate after earning XP, or null. */
export function levelUpFrom(previousXp: number, earnedXp: number): LevelUp | null {
  const fromLevel = calculateLevel(previousXp);
  const toLevel = calculateLevel(previousXp + earnedXp);
  if (toLevel <= fromLevel) return null;
  const newRank = getLevelTitle(toLevel);
  return { fromLevel, toLevel, newRank: newRank === getLevelTitle(fromLevel) ? undefined : newRank };
}

export const xpTier = (amount: number): "normal" | "big" | "critical" =>
  amount >= 61 ? "critical" : amount >= 21 ? "big" : "normal";
