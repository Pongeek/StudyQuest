import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { xpProgressInCurrentLevel } from "../src/lib/xp";
import { APP, RIGHT, createStudent, row } from "./helpers";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); });
afterAll(() => browser?.close());

it("a student plays a whole quiz and sees the progress on the dashboard", async () => {
  const student = await createStudent();
  const context = await browser.newContext({ timezoneId: "Asia/Jerusalem", reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  await context.addCookies([{ name: "e2e-user", value: student.clerkId, url: APP }]);
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));

  const topicUrl = `${APP}/dashboard/courses/${student.courseId}/topics/${student.topicId}`;
  await page.goto(topicUrl);
  await page.getByRole("button", { name: /start|begin/i }).first().click();
  await page.getByRole("button", { name: "Practice Same Questions" }).click();
  await page.waitForURL(/\/quiz\//);

  for (let n = 1; n <= 5; n++) {
    await page.getByText(`Question ${n}: which statement is true?`).waitFor();
    if (n === 2) {
      // Polled because the question card slides in from the side.
      await expect.poll(async () => {
        const next = await page.getByRole("button", { name: "Next", exact: true }).boundingBox();
        return next!.x + next!.width;
      }).toBeLessThanOrEqual(390);
    }
    await page.getByText(RIGHT, { exact: true }).first().click();
    await page.getByRole("button", { name: /submit|lock|cast|check/i }).first().click();
    await page.getByRole("button", { name: /next|finish|complete|results/i }).last().click();
  }

  await page.getByText("100%").first().waitFor();
  const session = await row("select score_pct::float, completed_at is not null done from quiz_sessions where user_id = $1", [student.userId]);
  expect(session).toEqual({ score_pct: 100, done: true });

  await page.goto(`${APP}/dashboard`);
  await page.getByText("Automaton Citadel").first().waitFor();
  await page.getByRole("heading", { name: "Today's quest" }).waitFor();
  await page.getByRole("listitem").filter({ hasText: /^Studied .*\(done\)$/ }).waitFor();
  const { current, needed } = xpProgressInCurrentLevel(await student.xp());
  await page.getByText(`${current.toLocaleString("en-US")} / ${needed.toLocaleString("en-US")}`).first().waitFor();

  // The camp: the scene has started, its captions say what it shows, and the
  // course card leads to the course.
  await page.locator(".pxa-page[data-ready]").waitFor();
  await page.getByText("1-day streak").waitFor();
  await page.getByText(/^\d+ of \d+ topics? mastered$/).first().waitFor();
  await page.getByRole("link", { name: /Automaton Citadel/ }).click();
  await page.waitForURL(new RegExp(`/dashboard/courses/${student.courseId}$`));
  expect(errors).toEqual([]);
  await context.close();
}, 120_000);
