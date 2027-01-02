import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, it } from "vitest";
import { query } from "./database.mjs";
import { APP, RIGHT, WRONG, createStudent, row } from "./helpers";

/**
 * The rules every study mode keeps on screen. Multiple choice goes to the real
 * server; written answers and the exam debrief need the AI, so those replies are faked.
 */
let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); });
afterAll(() => browser?.close());

type Student = Awaited<ReturnType<typeof createStudent>>;

async function open(student: Student, path: string) {
  const context = await browser.newContext({ timezoneId: "Asia/Jerusalem", reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "e2e-user", value: student.clerkId, url: APP }]);
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(APP + path);
  return { page, errors };
}

const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });
const pick = (page: Page, text: string) => button(page, new RegExp(text)).click();
const question = (page: Page, n: number, status: string) => button(page, new RegExp(`^Question ${n} — ${status}$`));
const json = (body: unknown, status = 200) => ({ status, contentType: "application/json", body: JSON.stringify(body) });
const options = JSON.stringify([`A. ${RIGHT}`, `B. ${WRONG}`]);

describe.concurrent("study modes on screen", () => {
  it("review: marks answers at once, asks for confidence and ends on the summary", async ({ expect }) => {
    const student = await createStudent();
    await row(`insert into user_topic_mastery (user_id, topic_id, mastery_level, next_review_at)
               values ($1, $2, 2, now() - interval '1 day')`, [student.userId, student.topicId]);
    const { page, errors } = await open(student, "/dashboard/review");

    await pick(page, WRONG);
    await button(page, "Submit Answer").click();
    await page.getByText("Not quite right").waitFor();
    await page.getByText("Correct answer", { exact: true }).waitFor();
    await button(page, /help me understand/i).waitFor();
    const saved = page.waitForResponse((r) => r.url().includes("/confidence") && r.request().method() === "PATCH");
    await button(page, /unsure/i).click();
    expect((await saved).status()).toBe(200);

    await button(page, "Next").click();
    await question(page, 1, "wrong").waitFor();
    await pick(page, RIGHT);
    await button(page, "Submit Answer").click();
    await page.getByText("Correct!", { exact: true }).waitFor();
    await button(page, "Finish").click();

    await page.getByText(/^1 of 2 correct/).waitFor();
    expect(await row("select correct_count from review_sessions where user_id = $1", [student.userId])).toEqual({ correct_count: 1 });
    expect(await row(`select a.confidence from review_answers a join review_sessions s on s.id = a.review_session_id
      where s.user_id = $1 and a.confidence is not null`, [student.userId])).toEqual({ confidence: "unsure" });
    expect(errors).toEqual([]);
    await page.context().close();
  });

  it("quiz: leaving and finishing early both ask first, and skipped questions are marked", async ({ expect }) => {
    const student = await createStudent();
    const { id } = await row<{ id: string }>("insert into quiz_sessions (user_id, topic_id) values ($1, $2) returning id", [student.userId, student.topicId]);
    const topicUrl = `/dashboard/courses/${student.courseId}/topics/${student.topicId}`;
    const { page, errors } = await open(student, `${topicUrl}/quiz/${id}`);

    await question(page, 3, "unanswered").click();
    await question(page, 1, "skipped").waitFor();
    await pick(page, RIGHT);
    await button(page, "Submit Answer").click();
    await page.getByText("Correct!", { exact: true }).waitFor();
    expect(await button(page, /regenerate/i).count()).toBe(0);

    await button(page, "4 left").click();
    await page.getByText("4 unanswered").waitFor();
    await button(page, "Go Back").click();
    await page.getByText("4 unanswered").waitFor({ state: "detached" });
    await button(page, "Leave quiz").first().click();
    await button(page, "Stay").click();
    await button(page, "Leave quiz").first().click();
    await button(page, "Leave Quiz").last().click();
    await page.waitForURL(APP + topicUrl);
    expect(await row("select completed_at from quiz_sessions where id = $1", [id])).toEqual({ completed_at: null });
    expect(errors).toEqual([]);
    await page.context().close();
  });

  it("boss: keeps a written answer when grading fails, then plays to the victory screen", async ({ expect }) => {
    const student = await createStudent();
    await query(
      `insert into boss_fight_questions (episode_id, type, content, options, correct_answer, explanation, created_at) values
       ($1, 'open', 'Explain the subset construction.', null, 'Sets of states.', '', now()),
       ($1, 'mcq', 'Which is true?', $2, $3, '', now() + interval '1 second')`,
      [student.episodeId, options, `A. ${RIGHT}`]);
    const { id } = await row<{ id: string }>(
      "insert into boss_fight_sessions (user_id, episode_id) values ($1, $2) returning id", [student.userId, student.episodeId]);
    const { page, errors } = await open(student, `/dashboard/courses/${student.courseId}/boss/${id}`);
    const enter = () => button(page, "Engage Boss").click();

    await enter();
    let working = false;
    await page.route("**/api/boss-fight/*/answer", (route) => route.request().postDataJSON().userAnswer.startsWith("Sets")
      ? route.fulfill(working
        ? json({ score: 0.9, feedback: "Clear strike." })
        : json({ error: { code: "RATE_LIMIT", userMessage: "Too busy, try again.", retryable: true } }, 429))
      : route.continue());
    await page.getByRole("textbox").fill("Sets of NFA states become DFA states.");
    await button(page, /strike/i).click();
    await page.getByRole("textbox").and(page.locator(":enabled")).waitFor();
    await expect.poll(() => page.evaluate(() => Object.keys(localStorage).some((k) => k.includes("answer-draft")))).toBe(true);
    await page.reload();
    await enter();
    await expect.poll(() => page.getByRole("textbox").inputValue()).toBe("Sets of NFA states become DFA states.");

    working = true;
    await button(page, /strike/i).click();
    await page.getByText("Damage: 90%").waitFor();
    await button(page, /next trial/i).click();
    await pick(page, WRONG);
    await button(page, /strike/i).click();
    await page.getByText("Miss!", { exact: true }).waitFor();
    await button(page, /final strike/i).click();
    await page.getByRole("heading", { name: /^Boss (Defeated|Survives)$/ }).waitFor();
    expect(await page.evaluate(() => Object.keys(localStorage).some((k) => k.includes("answer-draft")))).toBe(false);
    expect((await row("select completed_at from boss_fight_sessions where id = $1", [id])).completed_at).not.toBeNull();
    expect(errors).toEqual([]);
    await page.context().close();
  });

  it("exam: never shows whether an answer was right before the end", async ({ expect }) => {
    const student = await createStudent();
    const file = await row<{ id: string }>(
      "insert into course_files (course_id, file_url, file_name, file_type) values ($1, 'x.pdf', 'Past exam.pdf', 'past_exam') returning id", [student.courseId]);
    await query(
      `insert into exam_questions (course_id, source_file_id, content, topic_ids, marks, order_index, type, options, correct_answer) values
       ($1, $2, 'Exam one', '[]', 10, 0, 'mcq', $3, $4), ($1, $2, 'Exam two', '[]', 10, 1, 'mcq', $3, $4), ($1, $2, 'Exam three', '[]', 10, 2, 'open', null, null), ($1, $2, 'Exam four', '[]', 10, 3, 'open', null, null)`,
      [student.courseId, file.id, options, `A. ${RIGHT}`]);
    const { id } = await row<{ id: string }>(
      "insert into exam_sessions (user_id, source_file_id, mode) values ($1, $2, 'timed') returning id", [student.userId, file.id]);
    const { page, errors } = await open(student, `/dashboard/courses/${student.courseId}/exam/${id}`);
    let completion: unknown;
    await page.route("**/api/exams/*/complete", (route) => {
      completion = route.request().postDataJSON();
      return route.fulfill(json({
        predictedScore: 50, examReadiness: "moderate", strongestAreas: [], criticalGaps: ["Exam two"],
        recommendedTopics: [], summary: "Halfway there.", xpEarned: 100, previousTotalXp: 1000, newAchievements: [] }));
    });

    await page.getByText("Exam one").waitFor();
    for (const answer of [RIGHT, WRONG]) {
      await pick(page, answer);
      await button(page, "Submit Answer").click();
      await page.getByText("Answer locked in. Full results at the end of the exam.").waitFor();
      expect(await page.getByText(/correct!|not quite|correct answer/i).count()).toBe(0);
      await button(page, "Next").click();
    }
    await page.getByText("Exam three").waitFor();
    await question(page, 1, "answered").waitFor();
    await question(page, 2, "answered").click();
    await button(page, "Edit answer").click();
    await pick(page, RIGHT);
    await button(page, "Submit Answer").click();
    await page.getByText("Answer locked in. Full results at the end of the exam.").waitFor();
    const answers = await query("select ai_score::float from exam_answers where exam_session_id = $1", [id]);
    expect(answers).toEqual([{ ai_score: 1 }, { ai_score: 1 }]);

    // A drawing on its own is an answer too.
    await page.route("**/api/exams/*/answer", (route) => route.fulfill(json({ score: 0.9, feedback: "Good drawing." })));
    await question(page, 4, "unanswered").click();
    await page.getByText("Exam four").waitFor();
    await page.locator('input[type="file"]').setInputFiles({ name: "dfa.png", mimeType: "image/png", buffer: Buffer.from("x") });
    await button(page, "Submit Answer").click();
    await page.getByText("Answer locked in. Full results at the end of the exam.").waitFor();

    await button(page, /1 left/).click();
    await button(page, "Finish Anyway").click();
    await page.getByText("Halfway there.").waitFor();
    await page.getByText("Answered with a drawing.").waitFor();
    expect(completion).toEqual({ maxCombo: 2 });
    expect(errors).toEqual([]);
    await page.context().close();
  });
});
