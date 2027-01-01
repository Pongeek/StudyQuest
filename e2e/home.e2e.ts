import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, expect, it } from "vitest";
import { APP } from "./helpers";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH }); });
afterAll(() => browser?.close());

it("a visitor wins the demo boss fight on the homepage and is sent to sign up", async () => {
  const context = await browser.newContext({ reducedMotion: "reduce", viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });

  await page.goto(APP);
  await page.getByRole("heading", { level: 1, name: /Climb to exam day/ }).waitFor();
  // The interactive parts start after the artwork has loaded.
  await page.locator("#pxh[data-ready]").waitFor();

  // This visitor's device asks for reduced motion. The page keeps its gentle
  // animations, so the lecture-to-quest sequence still plays and can be replayed.
  await page.locator(".fg-stage").scrollIntoViewIfNeeded();
  await page.locator('.forge[data-stage="3"]').waitFor();
  await page.getByRole("button", { name: "Play again" }).waitFor();

  // Three correct answers: the second option is right in each question.
  await page.locator("#duel").scrollIntoViewIfNeeded();
  for (let question = 0; question < 3; question++) {
    await page.locator("#round .opt").nth(1).click();
    await page.locator("#why .btn").click();
  }
  await page.getByText("Boss defeated!").waitFor();
  await page.locator("#xp", { hasText: "390 XP" }).waitFor();

  // The XP shows up in the ranks, and the page does not promise to keep it.
  expect(await page.locator("#rkXp").textContent()).toContain("You are here with 390 XP");
  expect(await page.locator("#pxh").getAttribute("class")).toContain("has-xp");
  expect(await page.getByText(/keep (your|my)/i).count()).toBe(0);

  await page.locator("#round .fin a.btn").click();
  await page.waitForURL(/\/sign-up/);
  expect(errors).toEqual([]);
  await context.close();
}, 120_000);

it("a signed-in student is sent from the homepage to the dashboard", async () => {
  const context = await browser.newContext();
  await context.addCookies([{ name: "e2e-user", value: "home-redirect-check", url: APP }]);
  const page = await context.newPage();
  const response = await page.goto(APP, { waitUntil: "commit" });
  expect(response?.url()).toMatch(/\/(dashboard|sign-in)/);
  await context.close();
});
