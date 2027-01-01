// "A lecture goes in. A quest comes out." Drives the section through its
// stages: 0 the untouched page, 1 scanned, 2 the trail, 3 the practice
// question. All motion is CSS keyed on data-stage; this module sequences the
// stages, measures the passages that fly from the page to the trail, and
// handles the answer.

import { PRACTICE_QUESTION } from "./data/questions";
import { make } from "./dom";
import { PRACTICE_XP } from "./rules";
import type { Scope } from "./scope";
import type { Wallet } from "./wallet";

type StageNumber = 0 | 1 | 2 | 3;

/** How long autoplay stays on a stage before moving on. The last stage stays. */
const HOLD_MS: Record<StageNumber, number> = { 0: 0, 1: 2300, 2: 2500, 3: 0 };
const LAST_STAGE: StageNumber = 3;
/** The stage counts as on screen once this much of it is visible. */
const LIVE_RATIO = 0.35;
/** Room left above the stage when "Play again" scrolls back to it. */
const SCROLL_CLEARANCE = 88;

export function mountForge(scope: Scope, wallet: Wallet) {
  const root = scope.root.querySelector<HTMLElement>(".forge");
  if (!root) return;
  const stage = root.querySelector<HTMLElement>(".fg-stage");
  const paper = root.querySelector<HTMLElement>(".fg-paper");
  const why = root.querySelector<HTMLElement>(".fg-why");
  const again = root.querySelector<HTMLElement>(".fg-again");
  const steps = scope.all(".fg-steps button", root);
  const marks = scope.all(".fg-mk", root);
  const stops = scope.all(".fg-node", root);
  const options = scope.all(".fg-opt", root);
  if (!stage || !paper || !why || marks.length !== stops.length) return;

  const hint = Array.from(why.childNodes, (node) => node.cloneNode(true));
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let current: StageNumber = 0;
  let autoplay = false;
  let cancelTimer: (() => void) | null = null;
  let dueAt = 0;
  let remaining = 0;
  let live = false;
  let started = false;
  let tried = false;

  // One flying copy per highlighted passage: it travels from the passage to its stop on the trail.
  for (const stale of scope.all(".fg-fly", stage)) stale.remove();
  const flies = marks.map((mark, i) => {
    const fly = make(
      "i",
      { className: "fg-fly", attrs: { "aria-hidden": "true" } },
      make("span", { text: mark.textContent ?? "" }),
    );
    fly.style.setProperty("--i", String(i));
    stage.append(fly);
    return fly;
  });

  const measure = () => {
    const stageBox = stage.getBoundingClientRect();
    const paperBox = paper.getBoundingClientRect();
    marks.forEach((mark, i) => {
      const from = mark.getBoundingClientRect();
      const to = stops[i].getBoundingClientRect();
      const style = flies[i].style;
      if (!from.width || !paperBox.height) return;
      // When the scan bar reaches this passage, as a share of the page height.
      mark.style.setProperty(
        "--at",
        ((from.top + from.height * 0.6 - paperBox.top) / paperBox.height).toFixed(3),
      );
      style.left = `${from.left - stageBox.left}px`;
      style.top = `${from.top - stageBox.top}px`;
      style.width = `${from.width}px`;
      style.height = `${from.height}px`;
      style.setProperty("--dx", `${(to.left - from.left).toFixed(1)}px`);
      style.setProperty("--dy", `${(to.top - from.top).toFixed(1)}px`);
      style.setProperty("--sx", (to.width / from.width).toFixed(4));
      style.setProperty("--sy", (to.height / from.height).toFixed(4));
    });
  };

  const stopTimer = () => {
    cancelTimer?.();
    cancelTimer = null;
  };

  const arm = () => {
    dueAt = Date.now() + remaining;
    cancelTimer = scope.later(() => {
      cancelTimer = null;
      if (current < LAST_STAGE) go((current + 1) as StageNumber);
    }, remaining);
  };

  function go(next: StageNumber) {
    stopTimer();
    root?.classList.remove("fg-just");
    // A neutral state first: measure with nothing mid-animation, and restart the animations.
    root?.setAttribute("data-stage", "x");
    measure();
    root?.setAttribute("data-stage", String(next));
    current = next;
    steps.forEach((step, i) => {
      if (i + 1 === next) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
      step.parentElement?.classList.toggle("fg-past", i + 1 < next);
    });
    if (autoplay && HOLD_MS[next]) {
      remaining = HOLD_MS[next];
      if (live) arm();
    } else {
      autoplay = false;
    }
  }

  const pause = () => {
    if (cancelTimer) {
      stopTimer();
      remaining = Math.max(0, dueAt - Date.now());
    }
    root.classList.add("fg-paused");
  };

  const resume = () => {
    root.classList.remove("fg-paused");
    if (autoplay && !cancelTimer) arm();
  };

  const play = () => {
    started = true;
    if (motion.matches) {
      autoplay = false;
      go(LAST_STAGE);
      return;
    }
    autoplay = true;
    go(1);
  };

  const resetAnswer = () => {
    root.removeAttribute("data-answer");
    root.classList.remove("fg-just");
    for (const option of options) {
      option.classList.remove("fg-ok", "fg-no");
      option.removeAttribute("aria-disabled");
      option.querySelector(".fg-sr")?.remove();
    }
    why.replaceChildren(...hint.map((node) => node.cloneNode(true)));
  };

  /** Adds words only a screen reader announces, after the option's own text. */
  const annotate = (option: HTMLElement, text: string) => {
    option.append(make("span", { className: "fg-sr", text }));
  };

  const pick = (choice: number) => {
    if (root.hasAttribute("data-answer")) return;
    const correct = choice === PRACTICE_QUESTION.answer;
    // Only a correct first answer pays, and the wallet pays it once per visit.
    const paid = correct && !tried && wallet.credit("forge");
    tried = true;

    for (const option of options) option.setAttribute("aria-disabled", "true");
    const right = options[PRACTICE_QUESTION.answer];
    right.classList.add("fg-ok");
    annotate(right, ", correct answer");
    if (!correct) {
      options[choice].classList.add("fg-no");
      annotate(options[choice], ", your answer");
    }

    why.replaceChildren(
      correct
        ? make("b", { text: "Correct!" })
        : make("b", { className: "fg-bad", text: "Not quite." }),
    );
    if (paid) why.append(make("span", { className: "fg-xp", text: `+${PRACTICE_XP} XP` }));
    why.append(make("p", { text: PRACTICE_QUESTION.why }));
    if (correct) why.append(make("p", { className: "fg-next", text: PRACTICE_QUESTION.next }));
    root.classList.add("fg-just");
    root.setAttribute("data-answer", correct ? "ok" : "no");
  };

  steps.forEach((step, i) => {
    scope.on(step, "click", () => {
      started = true;
      autoplay = false;
      go((i + 1) as StageNumber);
    });
  });
  options.forEach((option, i) => scope.on(option, "click", () => pick(i)));
  if (again) {
    scope.on(again, "click", () => {
      resetAnswer();
      play();
      if (live) return;
      // The button can sit below the stage: bring the stage back before it plays.
      const top =
        (steps[0] ?? stage).getBoundingClientRect().top + window.scrollY - SCROLL_CLEARANCE;
      window.scrollTo({ top, behavior: "smooth" });
    });
  }

  scope.on(motion, "change", () => {
    if (!motion.matches) return;
    autoplay = false;
    go(LAST_STAGE);
  });

  scope.cleanup(() => {
    resetAnswer();
    for (const fly of flies) fly.remove();
    root.removeAttribute("data-stage");
    root.classList.remove("fg-paused");
    for (const step of steps) {
      step.removeAttribute("aria-current");
      step.parentElement?.classList.remove("fg-past");
    }
    for (const mark of marks) mark.style.removeProperty("--at");
  });

  // Under reduced motion the finished state shows at once. Otherwise the
  // sequence starts the first time the stage scrolls into view, and holds
  // while it is off screen.
  if (motion.matches || !("IntersectionObserver" in window)) {
    started = true;
    go(LAST_STAGE);
    return;
  }
  go(0);
  scope.watch(
    stage,
    (entry) => {
      const onScreen = entry.intersectionRatio >= LIVE_RATIO;
      if (onScreen === live) return;
      live = onScreen;
      if (!onScreen) {
        pause();
        return;
      }
      resume();
      if (!started && !motion.matches) play();
    },
    { threshold: [0, LIVE_RATIO, 0.6] },
  );
}
