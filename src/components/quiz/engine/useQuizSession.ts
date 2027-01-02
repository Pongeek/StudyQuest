"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { classifyAiError, readClassifiedErrorFromResponse } from "@/lib/ai-error";
import { clearDraft, clearSessionDrafts, loadDraft, saveDraft } from "@/lib/answer-draft";
import { showFreezeToasts } from "@/lib/freeze-toast";
import {
  answeredCount, createSession, gradeAnswer, isChoice, isPass, moveTo, patchAnswer, readyAnswer, swapQuestion,
  type AnswerState, type Confidence, type EngineQuestion, type Grade, type QuizSession,
} from "@/lib/quiz-session";

interface Options<Q extends EngineQuestion> {
  sessionId: string;
  questions: Q[];
  answerUrl: string;
  completeUrl: string;
  /** Where a confidence rating is saved, for modes that ask for one. */
  confidenceUrl?: (answerId: string) => string;
  /** Extra fields the mode's answer route needs. */
  answerFields?: (question: Q) => Record<string, string>;
  /** The server scores the answers it saved, so most modes send nothing. */
  completeBody?: (session: QuizSession<Q>) => unknown;
  onGraded?: (question: Q, grade: Grade, combo: number) => void;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any -- each mode's route has its own reply */
  onComplete: (data: any) => void;
}

/**
 * Runs one question session: moving around, drafts, sending answers for
 * grading, and finishing. Shared by quiz, boss, review and exam.
 *
 * Do not call `router.refresh()` from `onComplete`: the session page redirects
 * once the session is complete, which would skip the results screen. Refresh
 * from the buttons that leave the results screen instead.
 */
export function useQuizSession<Q extends EngineQuestion>(options: Options<Q>) {
  const { sessionId } = options;
  const [session, setSession] = useState(() => createSession(options.questions));
  const [grading, setGrading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [asking, setAsking] = useState<"leave" | "finish" | null>(null);
  // State updates too late to stop a double tap.
  const sending = useRef(false);

  const question = session.questions[session.index] as Q | undefined;
  const answer = question && session.answers[question.id];
  const unanswered = session.questions.length - answeredCount(session);
  const busy = grading || finishing;

  const updateAnswer = (patch: Partial<AnswerState>) => {
    if (question) setSession((s) => patchAnswer(s, question.id, patch));
  };

  // Written answers survive a failed grading, a dropped connection or a refresh.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    const drafts = options.questions.flatMap((q) => {
      const text = isChoice(q) ? null : loadDraft(sessionId, q.id);
      return text ? [{ id: q.id, text }] : [];
    });
    if (drafts.length === 0) return;
    setSession((s) => drafts.reduce((next, d) => patchAnswer(next, d.id, { text: d.text }), s));
    toast.success("Restored your saved answer.", { duration: 2500 });
  }, [options.questions, sessionId]);

  const draftId = question && !isChoice(question) && !answer?.grade ? question.id : null;
  const draftText = answer?.text ?? "";
  useEffect(() => {
    if (!draftId) return;
    const timer = setTimeout(() => saveDraft(sessionId, draftId, draftText), 600);
    return () => clearTimeout(timer);
  }, [sessionId, draftId, draftText]);

  const goTo = (index: number) => {
    if (busy) return;
    setSession((s) => moveTo(s, index));
    setAsking((a) => (a === "finish" ? null : a));
  };

  const submit = async () => {
    const ready = question && answer && readyAnswer(question, answer);
    if (!ready || sending.current) return;
    sending.current = true;
    setGrading(true);
    try {
      const fields = { questionId: question.id, userAnswer: ready.text, ...options.answerFields?.(question) };
      let request: RequestInit;
      if (ready.image) {
        const body = new FormData();
        for (const [name, value] of Object.entries(fields)) body.append(name, value);
        body.append("image", ready.image);
        request = { method: "POST", body };
      } else {
        request = { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(fields) };
      }
      const res = await fetch(options.answerUrl, request);
      if (!res.ok) {
        toast.error((await readClassifiedErrorFromResponse(res)).userMessage, { duration: 6000 });
        return;
      }
      const grade: Grade = await res.json();
      clearDraft(sessionId, question.id);
      setSession((s) => gradeAnswer(s, question.id, grade));
      options.onGraded?.(question, grade, isPass(grade.score) ? session.combo + 1 : 0);
    } catch (error) {
      console.error("[quiz session] grading failed:", error);
      toast.error(classifyAiError(error).userMessage, { duration: 6000 });
    } finally {
      sending.current = false;
      setGrading(false);
    }
  };

  const complete = async () => {
    if (sending.current) return;
    sending.current = true;
    setFinishing(true);
    setAsking(null);
    try {
      const body = options.completeBody?.(session);
      const res = await fetch(options.completeUrl, {
        method: "POST",
        ...(body !== undefined && { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
      });
      if (!res.ok) throw new Error(`Completion failed: ${res.status}`);
      const data = await res.json();
      showFreezeToasts(data);
      clearSessionDrafts(sessionId);
      options.onComplete(data);
    } catch (error) {
      console.error("[quiz session] completion failed:", error);
      toast.error("Failed to save your results.");
    } finally {
      sending.current = false;
      setFinishing(false);
    }
  };

  /** Saves quietly: the grade is already there, so a failed rating is not worth interrupting for. */
  const rateConfidence = (confidence: Confidence) => {
    updateAnswer({ confidence });
    const answerId = answer?.grade?.answerId;
    if (!answerId || !options.confidenceUrl) return;
    fetch(options.confidenceUrl(answerId), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confidence }),
    }).catch((error) => console.warn("[quiz session] confidence not saved:", error));
  };

  /** The server already replaced the question; this keeps the session going without a reload. */
  const replaceQuestion = (oldId: string, next: Partial<Q> & { id: string }) => {
    setSession((s) => swapQuestion(s, oldId, next));
    clearDraft(sessionId, oldId);
  };

  return {
    session, question, answer, unanswered, busy, grading, finishing, asking, setAsking,
    updateAnswer, goTo, submit, complete, rateConfidence, replaceQuestion,
    next: () => goTo(session.index + 1),
    previous: () => goTo(session.index - 1),
    finish: () => (unanswered > 0 ? setAsking("finish") : complete()),
  };
}

export type QuizSessionControls<Q extends EngineQuestion> = ReturnType<typeof useQuizSession<Q>>;
