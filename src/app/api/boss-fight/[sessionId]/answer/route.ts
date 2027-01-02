import { auth } from "@clerk/nextjs/server";
import { NextRequest, NextResponse } from "next/server";
import { isChoice } from "@/lib/quiz-session";
import { createServiceClient } from "@/lib/supabase/server";
import { gradeOpenAnswer } from "@/lib/ai/grade-answer";
import { uploadAnswerImage } from "@/lib/answer-image";
import { classifyAiError, classifiedErrorBody } from "@/lib/ai-error";
import { getOpenSession } from "@/lib/ownership";

export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ sessionId: string }> }
) {
  const { sessionId } = await params;
  const { userId } = await auth();
  if (!userId) {
    return NextResponse.json(
      classifiedErrorBody(
        "AUTH_ERROR",
        "Your sign-in expired. Refresh the page to sign back in — your typed answer is saved.",
        false,
      ),
      { status: 401 },
    );
  }

  try {

  // JSON (MCQ / plain open) or multipart (open + diagram image)
  const contentType = request.headers.get("content-type") || "";
  let questionId: string;
  let userAnswer: string;
  let imageFile: File | null = null;
  if (contentType.includes("multipart/form-data")) {
    const fd = await request.formData();
    questionId = (fd.get("questionId") as string) ?? "";
    userAnswer = (fd.get("userAnswer") as string) ?? "";
    const f = fd.get("image");
    imageFile = f instanceof File ? f : null;
  } else {
    const body = await request.json();
    questionId = body.questionId;
    userAnswer = body.userAnswer;
  }

  const supabase = createServiceClient();

  const session = await getOpenSession(supabase, "boss_fight_sessions", sessionId, userId);
  if (!session) {
    return NextResponse.json(
      classifiedErrorBody(
        "SESSION_CLOSED",
        "This session is already finished or couldn't be found. Head back and start a new one.",
        false,
      ),
      { status: 404 },
    );
  }

  const { data: question } = await supabase
    .from("boss_fight_questions")
    .select("*")
    .eq("id", questionId)
    .eq("episode_id", session.episode_id as string)
    .single();

  if (!question) {
    return NextResponse.json(
      classifiedErrorBody(
        "UNKNOWN",
        "Couldn't find that boss-fight question — it may have been deleted. Refresh the page.",
        false,
      ),
      { status: 404 },
    );
  }

  const uploadedImage =
    !isChoice(question) && imageFile
      ? await uploadAnswerImage({
          file: imageFile,
          userId,
          sessionId,
          questionId,
        })
      : null;

  let score = 0;
  let feedback = "";

  if (isChoice(question)) {
    score = userAnswer === question.correct_answer ? 1 : 0;
    feedback = score === 1
      ? `Correct! ${question.explanation}`
      : `The correct answer was: "${question.correct_answer}". ${question.explanation}`;
  } else {
    const result = await gradeOpenAnswer({
      question: question.content,
      modelAnswer: question.correct_answer,
      explanation: question.explanation,
      studentAnswer: userAnswer,
      topicTitle: "Boss Fight",
      studentImage: uploadedImage
        ? {
            mediaType: uploadedImage.mediaType,
            base64: uploadedImage.buffer.toString("base64"),
          }
        : null,
    });
    score = result.score;
    feedback = result.feedback;
  }

  // Return the inserted row's id so the client can PATCH confidence onto this
  // exact row (Phase-2 boss confidence plumbing — mirrors the quiz/review routes).
  const { data: inserted, error: insertError } = await supabase
    .from("boss_fight_answers")
    .insert({
      session_id: sessionId,
      question_id: questionId,
      user_answer: userAnswer,
      ai_score: score,
      ai_feedback: feedback,
      image_url: uploadedImage?.storagePath ?? null,
    })
    .select("id")
    .single();

  // XP is computed from saved rows, so an unsaved answer must not look graded.
  if (insertError) throw insertError;

  return NextResponse.json({ score, feedback, answerId: inserted?.id ?? null });
  } catch (err) {
    console.error("[api/boss-fight/answer] grading failed:", err);
    const classified = classifyAiError(err);
    return NextResponse.json({ error: classified }, { status: 502 });
  }
}
