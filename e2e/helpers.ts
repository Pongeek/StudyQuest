import { randomUUID } from "node:crypto";
import { query } from "./database.mjs";

export const APP = "http://127.0.0.1:3210";
export const RIGHT = "Every NFA has an equivalent DFA";
export const WRONG = "NFAs are strictly stronger";

export async function row<T = Record<string, string | number | null>>(sql: string, values: unknown[] = []) {
  return (await query(sql, values))[0] as T;
}

export function post(clerkId: string | null, path: string, body: unknown = {}) {
  return fetch(APP + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      cookie: `${clerkId ? `e2e-user=${clerkId}; ` : ""}sq-tz=Asia%2FJerusalem`,
    },
    body: JSON.stringify(body),
  });
}

/** A new student with one course, one episode and one topic of five questions. */
export async function createStudent() {
  const clerkId = `student-${randomUUID()}`;
  const user = await row<{ id: string }>(
    `insert into users (clerk_id, name, total_xp, onboarding_completed_at)
     values ($1, 'Test Student', 1000, now()) returning id`, [clerkId]);
  const course = await row<{ id: string }>(
    `insert into courses (user_id, title, theme_name, status, episode_count, topic_count)
     values ($1, 'Automata', 'The Automaton Citadel', 'ready', 1, 1) returning id`, [user.id]);
  const episode = await row<{ id: string }>(
    `insert into episodes (course_id, title, status) values ($1, 'Finite Automata', 'ready') returning id`, [course.id]);
  const topic = await row<{ id: string }>(
    `insert into topics (episode_id, title, summary, key_concepts)
     values ($1, 'NFA and DFA', 'Two kinds of automata.', '["state"]') returning id`, [episode.id]);
  const questions = (await query(
    `insert into questions (topic_id, type, content, options, correct_answer, explanation, created_at)
     select $1, 'mcq', 'Question ' || n || ': which statement is true?', $2, $3, 'Subset construction shows it.', now() + n * interval '1 second'
     from generate_series(1, 5) n returning id`,
    [topic.id, JSON.stringify([RIGHT, WRONG]), RIGHT])) as Array<{ id: string }>;
  return {
    clerkId, userId: user.id, courseId: course.id, episodeId: episode.id, topicId: topic.id,
    questionIds: questions.map((q) => q.id),
    xp: async () => (await row<{ total_xp: number }>("select total_xp from users where id = $1", [user.id])).total_xp,
  };
}

/** Sends the same completion four times at once, like a double click or a network retry. */
export const completeFourTimes = (clerkId: string, path: string) =>
  Promise.all([1, 2, 3, 4].map(() => post(clerkId, path)));
