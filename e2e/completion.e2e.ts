import { describe, expect, it } from "vitest";
import { APP, RIGHT, WRONG, completeFourTimes, createStudent, post, row } from "./helpers";

async function startQuiz(student: Awaited<ReturnType<typeof createStudent>>) {
  const { id } = await row<{ id: string }>(
    "insert into quiz_sessions (user_id, topic_id) values ($1, $2) returning id",
    [student.userId, student.topicId]);
  return id;
}

const answerQuiz = (clerkId: string, sessionId: string, questionId: string, answer: string) =>
  post(clerkId, "/api/quiz/answers", { sessionId, questionId, userAnswer: answer });

describe("finishing a quiz", () => {
  it("scores the saved answers, pays once and never lowers mastery", async () => {
    const student = await createStudent();
    await row("insert into user_topic_mastery (user_id, topic_id, mastery_level) values ($1, $2, 5)",
      [student.userId, student.topicId]);
    const sessionId = await startQuiz(student);
    for (const [i, id] of student.questionIds.entries()) {
      expect((await answerQuiz(student.clerkId, sessionId, id, i < 4 ? RIGHT : WRONG)).status).toBe(200);
    }

    const replies = await completeFourTimes(student.clerkId, `/api/quiz/sessions/${sessionId}/complete`);
    expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200]);

    const session = await row("select xp_earned, score_pct::float, correct_count, question_count from quiz_sessions where id = $1", [sessionId]);
    expect(session).toMatchObject({ score_pct: 80, correct_count: 4, question_count: 5 });
    expect(session.xp_earned).toBeGreaterThan(0);
    const rewards = await row<{ xp: number }>(
      `select coalesce(sum(a.xp_reward), 0)::int xp from user_achievements u
       join achievements a on a.id = u.achievement_id where u.user_id = $1`, [student.userId]);
    expect(await student.xp()).toBe(1000 + Number(session.xp_earned) + rewards.xp);
    expect(await row("select mastery_level from user_topic_mastery where user_id = $1", [student.userId]))
      .toEqual({ mastery_level: 5 });
    expect(await row("select current_streak from users where id = $1", [student.userId])).toEqual({ current_streak: 1 });
  });

  it("ignores scores sent by the browser", async () => {
    const student = await createStudent();
    const sessionId = await startQuiz(student);
    await answerQuiz(student.clerkId, sessionId, student.questionIds[0], WRONG);
    await post(student.clerkId, `/api/quiz/sessions/${sessionId}/complete`,
      { answers: student.questionIds.map((questionId) => ({ questionId, score: 1 })) });
    expect(await row("select score_pct::float, correct_count from quiz_sessions where id = $1", [sessionId]))
      .toEqual({ score_pct: 0, correct_count: 0 });
  });

  it("refuses other students and answers sent after the end", async () => {
    const [owner, stranger] = await Promise.all([createStudent(), createStudent()]);
    const sessionId = await startQuiz(owner);
    const [question] = owner.questionIds;
    expect((await answerQuiz(stranger.clerkId, sessionId, question, RIGHT)).ok).toBe(false);
    expect((await post(stranger.clerkId, `/api/quiz/sessions/${sessionId}/complete`)).status).toBe(404);
    expect((await post(null, `/api/quiz/sessions/${sessionId}/complete`)).ok).toBe(false);
    expect((await fetch(`${APP}/dashboard`)).ok).toBe(false);

    await post(owner.clerkId, `/api/quiz/sessions/${sessionId}/complete`);
    expect((await answerQuiz(owner.clerkId, sessionId, question, RIGHT)).ok).toBe(false);
    expect(await row("select count(*)::int n from quiz_answers where session_id = $1", [sessionId])).toEqual({ n: 0 });
  });
});

describe("finishing other study modes", () => {
  /** XP that achievements added, so the rest must be exactly one session's pay. */
  const achievementXp = async (userId: string) => (await row<{ xp: number }>(
    `select coalesce(sum(a.xp_reward), 0)::int xp from user_achievements u
     join achievements a on a.id = u.achievement_id where u.user_id = $1`, [userId])).xp;

  it("pays a boss fight once", async () => {
    const student = await createStudent();
    const question = await row<{ id: string }>(
      `insert into boss_fight_questions (episode_id, type, content, options, correct_answer)
       values ($1, 'mcq', 'Which is true?', $2, $3) returning id`,
      [student.episodeId, JSON.stringify([RIGHT, WRONG]), RIGHT]);
    const { id } = await row<{ id: string }>(
      "insert into boss_fight_sessions (user_id, episode_id) values ($1, $2) returning id", [student.userId, student.episodeId]);
    expect((await post(student.clerkId, `/api/boss-fight/${id}/answer`, { questionId: question.id, userAnswer: RIGHT })).status).toBe(200);
    await completeFourTimes(student.clerkId, `/api/boss-fight/${id}/complete`);
    const session = await row("select xp_earned, passed from boss_fight_sessions where id = $1", [id]);
    expect(session.passed).toBe(true);
    expect(await student.xp()).toBe(1000 + Number(session.xp_earned) + (await achievementXp(student.userId)));
  });

  it("pays a review once and raises mastery by one level", async () => {
    const student = await createStudent();
    await row(`insert into user_topic_mastery (user_id, topic_id, mastery_level, next_review_at)
               values ($1, $2, 2, now() - interval '1 day')`, [student.userId, student.topicId]);
    const { id } = await row<{ id: string }>(
      "insert into review_sessions (user_id, topic_ids) values ($1, $2) returning id",
      [student.userId, JSON.stringify([student.topicId])]);
    for (const questionId of student.questionIds.slice(0, 2)) {
      expect((await post(student.clerkId, `/api/review/${id}/answer`,
        { questionId, topicId: student.topicId, userAnswer: RIGHT })).status).toBe(200);
    }
    const statuses = (await completeFourTimes(student.clerkId, `/api/review/${id}/complete`)).map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    const session = await row("select xp_earned, correct_count from review_sessions where id = $1", [id]);
    expect(session.correct_count).toBe(2);
    expect(await student.xp()).toBe(1000 + Number(session.xp_earned) + (await achievementXp(student.userId)));
    expect(await row("select mastery_level, review_count from user_topic_mastery where user_id = $1", [student.userId]))
      .toEqual({ mastery_level: 3, review_count: 1 });
  });

  it("pays a rune drill once", async () => {
    const student = await createStudent();
    const card = await row<{ id: string }>(
      "insert into rune_cards (topic_id, front, back) values ($1, 'NFA?', 'An automaton.') returning id", [student.topicId]);
    await row("insert into rune_card_srs (user_id, card_id, due_at) values ($1, $2, now() - interval '1 day')", [student.userId, card.id]);
    const start = await post(student.clerkId, "/api/runes/start", { scope: "due" });
    const { sessionId } = await start.json();
    expect((await post(student.clerkId, `/api/runes/${sessionId}/rate`, { cardId: card.id, rating: 4 })).status).toBe(200);
    const statuses = (await completeFourTimes(student.clerkId, `/api/runes/${sessionId}/complete`)).map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    const session = await row("select xp_earned from rune_sessions where id = $1", [sessionId]);
    expect(session.xp_earned).toBeGreaterThan(0);
    expect(await student.xp()).toBe(1000 + Number(session.xp_earned) + (await achievementXp(student.userId)));
  });
});
