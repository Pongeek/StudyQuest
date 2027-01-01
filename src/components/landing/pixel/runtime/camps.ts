// Spaced review, shown as three campfires on the way to exam day. Tapping a
// camp skips that review, and the bar shows how much of the lecture is left.

import { type Stage, fire, glow } from "./art";
import { context2d } from "./dom";
import type { Scope } from "./scope";

export interface Camps {
  /** Starts the camp canvases once the artwork has loaded. */
  attachCanvases(stage: Stage): void;
}

/**
 * An illustration, not the app's scheduler: reviews on days 1, 6 and 15, with
 * the exam on day 20. The first two gaps are the ones SM-2 starts with.
 */
const REVIEW_DAYS = [1, 6, 15];
const EXAM_DAY = 20;
/** How many days a fresh memory takes to fade to about a third. */
const FIRST_STABILITY = 2;

/**
 * Share of the lecture still remembered on exam day. Memory fades
 * exponentially; each review that is not skipped restores it and makes it
 * fade three times more slowly from then on.
 */
function keptOnExamDay(reviewed: readonly boolean[]): number {
  let stability = FIRST_STABILITY;
  let last = 0;
  REVIEW_DAYS.forEach((day, i) => {
    const done = reviewed[i] ? 1 : 0;
    const before = Math.exp(-(day - last) / stability);
    const after = before + done * (1 - before);
    stability *= 1 + 2 * done;
    last = day + Math.log(Math.max(after, 1e-4)) * stability;
  });
  return Math.exp(-(EXAM_DAY - last) / stability);
}

export function mountCamps(scope: Scope): Camps {
  const buttons = scope.all<HTMLButtonElement>("#camps button");
  const bar = scope.byId("keep");
  const barLabel = scope.byId("keepT");
  const caption = scope.byId("cSay");
  const reviewed = buttons.map((button) => button.getAttribute("aria-pressed") !== "false");
  let redraw = () => {};

  const update = () => {
    const kept = keptOnExamDay(reviewed);
    const done = reviewed.filter(Boolean).length;
    bar.style.width = `${Math.round(kept * 100)}%`;
    barLabel.setAttribute(
      "aria-label",
      kept > 0.8 ? "Most of it" : kept > 0.3 ? "Some of it" : "Almost nothing",
    );
    if (done === reviewed.length) {
      caption.textContent = "Three short reviews, and it is still there on exam day.";
    } else if (done === 0) {
      caption.textContent = "No reviews: by exam day the lecture is almost gone.";
    } else {
      caption.textContent = "Skip a review and less of it survives to exam day.";
    }
  };

  buttons.forEach((button, i) => {
    scope.on(button, "click", () => {
      reviewed[i] = !reviewed[i];
      button.setAttribute("aria-pressed", String(reviewed[i]));
      update();
      redraw();
    });
  });
  update();

  return {
    attachCanvases(stage) {
      const { art } = stage;
      redraw = () => stage.redraw();

      for (const canvas of scope.all<HTMLCanvasElement>("[data-camp]")) {
        // Camp 0 is the lecture itself; camps 1 to 3 are the reviews.
        const camp = Number(canvas.dataset.camp);
        const g = context2d(canvas);

        stage.add(canvas, (seconds) => {
          const T = scope.calm ? 1 : seconds + camp * 0.31;
          const lit = camp === 0 || reviewed[camp - 1];
          g.clearRect(0, 0, 60, 54);
          if (camp > 0 && lit) {
            glow(g, art, 30, 38, 40 + camp * 12, 0.35 + camp * 0.1 + 0.05 * Math.sin(T * 9));
          }
          g.drawImage(art.meadow, 120 + camp * 70, 6, 60, 14, 0, 40, 60, 14);

          if (camp === 0) {
            g.drawImage(art.books, 23, 34);
            g.drawImage(art.lantern, 8, 24);
            glow(g, art, 12, 29, 34, 0.7);
            return;
          }

          // Later camps are better established: a reader joins, then a flag and the cat.
          const fireX = camp > 1 ? 2 : 17;
          if (camp > 2 && lit) g.drawImage(((T * 4) | 0) % 2 ? art.flag1 : art.flag0, 50, 30);
          if (lit) {
            fire(g, art, fireX, 17, T);
          } else {
            // A skipped review: cold logs and a thread of smoke.
            g.drawImage(art.fire, 0, 23, 26, 7, fireX, 40, 26, 7);
            g.fillStyle = "#1d1630";
            g.globalAlpha = 0.55;
            g.fillRect(fireX + 4, 40, 18, 7);
            for (let puff = 0; puff < 3; puff++) {
              const rise = (T * 0.3 + puff / 3) % 1;
              g.globalAlpha = (1 - rise) * 0.5;
              g.fillStyle = "#7f86a6";
              g.fillRect(
                (fireX + 12 + Math.sin(rise * 5 + puff) * 3) | 0,
                (38 - rise * 18) | 0,
                2,
                2,
              );
            }
            g.globalAlpha = 1;
          }
          if (camp > 1) g.drawImage(art.reader, 28, 22);
          if (camp > 2 && lit) g.drawImage(art.cat, 46, 38);
        });
      }
    },
  };
}
