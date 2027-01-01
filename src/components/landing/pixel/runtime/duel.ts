// The boss fight: three questions, a hit for each correct answer, then the XP
// breakdown worked out by the app's own boss-fight rules.

import type { Stage } from "./art";
import { BOSS_QUESTIONS } from "./data/questions";
import { formatNumber, make, reveal, tween } from "./dom";
import { type FightView, mountFoe } from "./foe";
import { BOSS_HIT_XP, BOSS_PASS_PERCENT, bossResult, levelProgress, rankIndex } from "./rules";
import type { Scope } from "./scope";
import type { Wallet } from "./wallet";

export interface Duel {
  /** Starts the boss canvas once the artwork has loaded. */
  attachFoe(stage: Stage): void;
}

/** 8x8 pixel icons, drawn as a CSS mask so they take the colour of the button. */
const TICK = [
  "........",
  ".......x",
  "......xx",
  "x....xx.",
  "xx..xx..",
  ".xxxx...",
  "..xx....",
  "........",
];
const CROSS = [
  "xx....xx",
  ".xx..xx.",
  "..xxxx..",
  "...xx...",
  "...xx...",
  "..xxxx..",
  ".xx..xx.",
  "xx....xx",
];

const XP_COUNT_MS = 500;
const FLOAT_MS = 1200;
/** The level bar fills after the tally rows have appeared. */
const LEVEL_FILL_DELAY_MS = 700;
/** Height kept clear at the top of the screen for the fixed navigation. */
const NAV_CLEARANCE = 70;

function pixelIcon(rows: readonly string[]): HTMLElement {
  let rects = "";
  rows.forEach((row, y) => {
    [...row].forEach((cell, x) => {
      if (cell === "x") rects += `<rect x="${x}" y="${y}" width="1.05" height="1.05"/>`;
    });
  });
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8">${rects}</svg>`;
  const icon = make("i");
  icon.style.setProperty("--m", `url('data:image/svg+xml,${encodeURIComponent(svg)}')`);
  return icon;
}

/** The text node that holds the running total, created if the markup has none. */
function leadingText(element: HTMLElement): Text {
  if (element.firstChild instanceof Text) return element.firstChild;
  const text = document.createTextNode("");
  element.prepend(text);
  return text;
}

export function mountDuel(scope: Scope, wallet: Wallet): Duel {
  const questions = BOSS_QUESTIONS;
  const duel = scope.byId("duel");
  const round = scope.byId("round");
  const arena = scope.byId("arena");
  const health = scope.byId("hp");
  const hearts = scope.all("i", health);
  const xpBox = scope.byId("xp");
  const xpText = leadingText(xpBox);
  const fight: FightView = { defeated: false, hitAt: -9 };

  let stage: Stage | null = null;
  let redrawFoe = () => {};
  let index = 0;
  let hits = 0;
  let xp = 0;
  let xpRun = 0;
  let open = false;
  let inView = false;
  let options: HTMLButtonElement[] = [];
  let why: HTMLElement | null = null;
  let nextButton: HTMLButtonElement | null = null;
  let againButton: HTMLButtonElement | null = null;

  const showHealth = () => {
    const left = questions.length - hits;
    hearts.forEach((heart, i) => heart.classList.toggle("gone", i >= left));
    health.setAttribute("aria-label", `Boss health: ${left} of ${questions.length}`);
  };

  /** Counts the XP readout up (or down) to `value`. A newer count replaces an older one. */
  const countXpTo = (value: number) => {
    const from = xp;
    const run = ++xpRun;
    xp = value;
    tween(scope, XP_COUNT_MS, (k) => {
      if (run === xpRun) xpText.nodeValue = `${Math.round(from + (value - from) * k)} XP`;
    });
  };

  const focusQuestion = () => {
    round.querySelector<HTMLElement>("#q")?.focus({ preventScroll: true });
  };

  const ask = (moveFocus: boolean) => {
    const question = questions[index];
    open = true;
    nextButton = againButton = null;
    options = question.options.map((text, i) => {
      const button = make(
        "button",
        { className: "opt", attrs: { type: "button", "data-n": String(i + 1) } },
        make("span", { text }),
      );
      button.style.setProperty("--k", String(i));
      return button;
    });
    why = make("div", { className: "why", id: "why", attrs: { "aria-live": "polite" } });
    round.replaceChildren(
      make("p", {
        className: "topic",
        text: `Question ${index + 1} of ${questions.length} · ${question.topic}`,
      }),
      make("h3", { id: "q", text: question.text, attrs: { tabindex: "-1" } }),
      make("div", { className: "opts" }, ...options),
      why,
    );
    if (!moveFocus) return;
    focusQuestion();
    if (duel.getBoundingClientRect().top < NAV_CLEARANCE) reveal(scope, duel, "start");
  };

  const landHit = () => {
    hits += 1;
    showHealth();
    if (stage) fight.hitAt = stage.clock;
    redrawFoe();
    const float = make("span", { className: "float", text: `+${BOSS_HIT_XP} XP` });
    xpBox.append(float);
    scope.later(() => float.remove(), FLOAT_MS);
    countXpTo(xp + BOSS_HIT_XP);
  };

  const pick = (choice: number) => {
    if (!open || !why) return;
    open = false;
    const question = questions[index];
    const correct = choice === question.answer;
    const last = index === questions.length - 1;
    for (const option of options) option.disabled = true;
    options[question.answer].classList.add("ok");
    options[question.answer].append(pixelIcon(TICK));
    if (correct) {
      landHit();
    } else {
      options[choice].classList.add("no");
      options[choice].append(pixelIcon(CROSS));
    }

    const verdict = correct
      ? make("b", { text: `Direct hit! +${BOSS_HIT_XP} XP` })
      : make("b", {
          className: "bad",
          text: "Blocked. In your course this one would come back tomorrow.",
        });
    nextButton = make("button", {
      className: "btn",
      text: last ? "See the result" : "Next question",
      attrs: { type: "button" },
    });
    why.replaceChildren(make("p", {}, verdict, make("br"), question.why), nextButton);
    nextButton.focus({ preventScroll: true });
    if (why.getBoundingClientRect().bottom > window.innerHeight - 12) reveal(scope, why, "end");
  };

  const finish = () => {
    const result = bossResult(hits, questions.length);
    fight.defeated = result.won;
    arena.classList.toggle("dead", result.won);
    redrawFoe();
    wallet.setBoss(result.total);

    const total = wallet.total;
    const { level, floor, ceiling } = levelProgress(total);
    const rows: Array<[label: string, xp: number]> = [
      [`${hits} ${hits === 1 ? "hit" : "hits"} at ${BOSS_HIT_XP} XP`, result.hitsXp],
      ["Finishing the fight", result.finishXp],
    ];
    if (result.flawlessXp) rows.push(["Flawless: everything doubles", result.flawlessXp]);

    const tally = make("ul", { className: "tally" });
    rows.forEach(([label, amount], i) => {
      const row = make(
        "li",
        {},
        make("span", { text: label }),
        make("b", { text: `+${amount} XP` }),
      );
      row.style.setProperty("--k", String(i));
      tally.append(row);
    });
    const totalRow = make(
      "li",
      {},
      make("span", {}, make("strong", { text: "Total" })),
      make("b", { text: `${result.total} XP` }),
    );
    totalRow.style.setProperty("--k", String(rows.length));
    tally.append(totalRow);

    const fill = make("i", { id: "lvfill" });
    againButton = make("button", {
      className: "btn alt",
      id: "again",
      text: "Fight again",
      attrs: { type: "button" },
    });
    const actions = make(
      "div",
      { className: "fin" },
      make("a", { className: "btn", text: "Start studying", attrs: { href: "/sign-up" } }),
      againButton,
      make(
        "a",
        { className: "fin-link", attrs: { href: "#ranks" } },
        make(
          "span",
          {},
          "See where ",
          make("span", { text: formatNumber(total), attrs: { "data-bank": "" } }),
          " XP puts you",
        ),
      ),
    );

    nextButton = null;
    round.replaceChildren(
      make(
        "div",
        { className: "win" },
        make("img", {
          attrs: {
            src: `${scope.assets}crest${rankIndex(level)}.png`,
            width: "72",
            height: "72",
            alt: "",
          },
        }),
        make(
          "div",
          {},
          make("p", {
            className: "res",
            text: result.won
              ? "Boss defeated!"
              : `${hits} of ${questions.length} hits. The boss survives`,
          }),
          make("h3", { id: "q", text: `Level ${level}`, attrs: { tabindex: "-1" } }),
        ),
      ),
      tally,
      make(
        "div",
        {
          className: "track",
          attrs: {
            role: "img",
            "aria-label": `${formatNumber(total - floor)} of ${formatNumber(ceiling - floor)} XP towards level ${level + 1}`,
          },
        },
        fill,
      ),
      make("p", {
        className: "lvnote",
        text: result.won
          ? `One fight, and you are ${formatNumber(ceiling - total)} XP short of Level ${level + 1}.`
          : `You still keep the XP. A win needs ${BOSS_PASS_PERCENT}%, and you can rematch as often as you like.`,
      }),
      actions,
    );

    countXpTo(result.total);
    scope.later(
      () => {
        fill.style.width = `${((total - floor) / (ceiling - floor)) * 100}%`;
      },
      scope.calm ? 0 : LEVEL_FILL_DELAY_MS,
    );

    // Bring the result into view: the whole card when it fits, otherwise its top.
    focusQuestion();
    const duelTop = duel.getBoundingClientRect().top;
    const actionsBottom = (actions.lastElementChild ?? actions).getBoundingClientRect().bottom;
    if (duelTop < NAV_CLEARANCE || actionsBottom > window.innerHeight - 10) {
      const tooTall = actionsBottom - duelTop > window.innerHeight - 90;
      reveal(scope, tooTall ? round : duel, "start");
    }
  };

  const restart = (moveFocus: boolean) => {
    index = 0;
    hits = 0;
    xp = 0;
    xpRun += 1;
    xpText.nodeValue = "0 XP";
    fight.defeated = false;
    arena.classList.remove("dead");
    showHealth();
    redrawFoe();
    ask(moveFocus);
  };

  scope.on<MouseEvent>(round, "click", (event) => {
    const button = event.target instanceof Element ? event.target.closest("button") : null;
    if (!button) return;
    const choice = options.indexOf(button);
    if (choice >= 0) {
      pick(choice);
    } else if (button === nextButton) {
      if (index === questions.length - 1) {
        finish();
      } else {
        index += 1;
        ask(true);
      }
    } else if (button === againButton) {
      restart(true);
    }
  });

  // Number keys answer, but only while the fight is what the visitor is looking at.
  if ("IntersectionObserver" in window) {
    scope.watch(
      duel,
      (entry) => {
        inView = entry.isIntersecting;
      },
      { threshold: 0.5 },
    );
  } else {
    inView = true;
  }
  scope.on<KeyboardEvent>(window, "keydown", (event) => {
    if (!inView || !open || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    if (target instanceof Element && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const choice = Number(event.key) - 1;
    if (Number.isInteger(choice) && choice >= 0 && choice < questions[index].options.length) {
      event.preventDefault();
      pick(choice);
    }
  });

  restart(false);

  scope.cleanup(() => {
    round.replaceChildren();
    for (const float of scope.all(".float", xpBox)) float.remove();
    xpText.nodeValue = "0 XP";
    arena.classList.remove("dead");
    for (const heart of hearts) heart.classList.remove("gone");
    health.setAttribute("aria-label", `Boss health: ${questions.length} of ${questions.length}`);
  });

  return {
    attachFoe(newStage) {
      stage = newStage;
      redrawFoe = mountFoe(scope, newStage, fight);
    },
  };
}
