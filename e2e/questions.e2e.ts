import { describe, expect, it } from "vitest";
import { query } from "./database.mjs";
import { MARKER, SLOW } from "./fake-ai.mjs";
import { APP, createStudent, post, row } from "./helpers";

/** A student whose topic the stand-in AI writes questions for. */
async function createCheckedStudent() {
  const student = await createStudent();
  await row("update topics set title = $2 where id = $1", [student.topicId, MARKER]);
  return student;
}

const liveQuestions = (topicId: string) =>
  query("select content, correct_answer from questions where topic_id = $1 and replaced_at is null order by content", [topicId]);

const CHECKED = [
  { content: `${MARKER} open`, correct_answer: "fixed" },
  { content: `${MARKER} replacement`, correct_answer: "A. TRUE" },
  { content: `${MARKER} right key`, correct_answer: "A. TRUE" },
];

describe("new questions", () => {
  it("are saved with checked answers, and the old ones are retired but kept", async () => {
    const student = await createCheckedStudent();
    const reply = await post(student.clerkId, `/api/topics/${student.topicId}/questions`, { regenerate: true });
    expect(reply.status).toBe(200);
    expect(await liveQuestions(student.topicId)).toEqual(CHECKED);
    expect(await row("select count(*)::int n from questions where topic_id = $1 and replaced_at is not null", [student.topicId]))
      .toEqual({ n: 5 });
  });

  it("leave the old ones alone when the AI fails", async () => {
    const student = await createStudent();
    const reply = await post(student.clerkId, `/api/topics/${student.topicId}/questions`, { regenerate: true });
    expect(reply.status).toBe(502);
    expect(await liveQuestions(student.topicId)).toHaveLength(5);
  });

  it("are dropped when another request saved a set first", async () => {
    const student = await createCheckedStudent();
    await row("delete from questions where topic_id = $1", [student.topicId]);
    await row("update topics set title = $2 where id = $1", [student.topicId, `${MARKER} ${SLOW}`]);
    const slow = post(student.clerkId, `/api/topics/${student.topicId}/questions`);
    await new Promise((resolve) => setTimeout(resolve, 700));
    await row("insert into questions (topic_id, type, content, correct_answer) values ($1, 'open', 'first', 'x')", [student.topicId]);
    expect((await slow).status).toBe(200);
    expect(await liveQuestions(student.topicId)).toEqual([{ content: "first", correct_answer: "x" }]);
  });

  it("replace a single question", async () => {
    const student = await createCheckedStudent();
    const [oldId] = student.questionIds;
    const reply = await post(student.clerkId, `/api/questions/${oldId}/regenerate`);
    expect(reply.status).toBe(200);
    const { question } = await reply.json();
    expect(question).toMatchObject({ content: `${MARKER} replacement`, correct_answer: "A. TRUE" });
    expect(await row("select replaced_by_id from questions where id = $1", [oldId])).toEqual({ replaced_by_id: question.id });
  });

  it("leave a wrong one out of a boss fight", async () => {
    const student = await createCheckedStudent();
    const reply = await post(student.clerkId, "/api/boss-fight", { episodeId: student.episodeId });
    expect(reply.status).toBe(200);
    expect(await query("select content, correct_answer from boss_fight_questions where episode_id = $1 order by content", [student.episodeId]))
      .toEqual([CHECKED[0], CHECKED[2]]);
    const { sessionId } = await reply.json();
    expect(await row("select question_count from boss_fight_sessions where id = $1", [sessionId])).toEqual({ question_count: 2 });
  });
});

/** The smallest PDF with enough text to count as a real exam. */
function examPdf() {
  const lines = Array.from({ length: 30 }, (_, i) => `(Question ${i + 1}: explain which language this automaton accepts.) Tj T*`);
  const text = `BT /F1 10 Tf 12 TL 40 760 Td ${lines.join("\n")} ET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = pdf.length;
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const start = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  return `${pdf}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
}

describe("a past exam", () => {
  it("keeps every question and corrects the answers after the upload", async () => {
    const student = await createStudent();
    await row("update courses set theme_name = $2 where id = $1", [student.courseId, MARKER]);
    // Someone who answers before the check is done is marked by the wrong saved
    // key, so the correction must grade that answer again.
    await query(`create or replace function answer_early() returns trigger language plpgsql as $$
      declare session uuid;
      begin
        if new.course_id = '${student.courseId}' and new.correct_answer = 'B. FALSE' then
          insert into exam_sessions (user_id, source_file_id, mode)
          values ('${student.userId}', new.source_file_id, 'timed') returning id into session;
          insert into exam_answers (exam_session_id, exam_question_id, user_answer, ai_score, ai_feedback)
          values (session, new.id, 'A. TRUE', 0, 'Not quite.');
        end if;
        return new;
      end $$`, []);
    await query("create trigger answer_early after insert on exam_questions for each row execute function answer_early()", []);
    const form = new FormData();
    form.append("courseId", student.courseId);
    form.append("file", new Blob([examPdf()], { type: "application/pdf" }), "exam.pdf");
    const reply = await fetch(`${APP}/api/exams/process`, {
      method: "POST",
      headers: { cookie: `e2e-user=${student.clerkId}` },
      body: form,
    });
    expect(await reply.json()).toMatchObject({ questionCount: 3 });

    const answers = () =>
      query("select correct_answer, model_answer from exam_questions where course_id = $1 order by order_index", [student.courseId]);
    await expect.poll(answers, { timeout: 10_000 }).toEqual([
      { correct_answer: "A. TRUE", model_answer: "Because." },
      { correct_answer: "A. TRUE", model_answer: "A is true." },
      { correct_answer: "flawed", model_answer: "fixed" },
    ]);
    await expect
      .poll(() => row(
        `select a.ai_score::float, a.ai_feedback from exam_answers a
         join exam_sessions s on s.id = a.exam_session_id where s.user_id = $1`, [student.userId]))
      .toEqual({ ai_score: 1, ai_feedback: "Correct! ✓" });
    await query("drop trigger answer_early on exam_questions", []);
  });
});
