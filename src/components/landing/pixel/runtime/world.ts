// The world map (#map inside #world): nine stops along a trail. Picking a stop
// (click, arrow keys, or the previous and next buttons) fills the dialog box
// (#say) and sends the walker there. Locked stops shake a padlock instead.

import { bubble, type Stage } from "./art";
import { WORLD_PATH } from "./data/world";
import { clamp, context2d } from "./dom";
import type { Scope } from "./scope";

type StopState = "home" | "done" | "now" | "lock" | "boss";

interface Stop {
  /** Index into WORLD_PATH. */
  at: number;
  name: string;
  state: StopState;
  /** Mastery, 1 to 5, for topics that have been started. */
  mastery?: number;
  text: string;
  /** Ends with a link to the boss fight section. */
  linksToBoss?: boolean;
}

const STOPS: readonly Stop[] = [
  {
    at: 0,
    name: "The library",
    state: "home",
    text: "Lecture 3 - Automata.pdf arrived here and was split into seven topics. The trail starts at the door.",
  },
  {
    at: 16,
    name: "Deterministic automata",
    state: "done",
    mastery: 4,
    text: "Next review in 12 days. Answered correctly three times in a row, so the gaps keep growing.",
  },
  { at: 24, name: "Nondeterminism", state: "done", mastery: 3, text: "Next review in 6 days." },
  {
    at: 48,
    name: "Regular expressions",
    state: "done",
    mastery: 2,
    text: "Review due today. Two questions, about a minute.",
  },
  {
    at: 56,
    name: "Context-free grammars",
    state: "now",
    mastery: 1,
    text: "You are here. Eight questions left, then the next topic opens.",
  },
  {
    at: 64,
    name: "Pushdown automata",
    state: "lock",
    text: "Opens when you finish context-free grammars.",
  },
  { at: 72, name: "Turing machines", state: "lock", text: "Two topics away." },
  { at: 80, name: "Decidability", state: "lock", text: "The last topic before the summit." },
  {
    at: 88,
    name: "The summit",
    state: "boss",
    text: "The chapter boss waits in the observatory. It unlocks when every topic reaches mastery 1.",
    linksToBoss: true,
  },
];

const STATE_LABEL: Record<StopState, string> = {
  home: "Start",
  done: "Cleared",
  now: "Current topic",
  lock: "Locked",
  boss: "Boss fight",
};

/** The walker cannot pass the current topic. */
const CURRENT_AT = 56;
const CURRENT_STOP = 4;
const MAP_WIDTH = 480;
const MAP_HEIGHT = 128;

export function mountWorld(scope: Scope, stage: Stage) {
  const { art } = stage;
  const { calm } = scope;
  const canvas = scope.byId<HTMLCanvasElement>("map");
  const g = context2d(canvas);
  const scroller = scope.byId("world");
  const stopsBox = scope.byId("stops");
  const say = scope.byId("say");
  const sayBody = scope.byId("sayBody");
  const sayCount = scope.byId("sayN");

  let startedAt: number | null = null;
  let T = 0;
  let lastDrawn = 0;
  let position = 0; // where the walker is, as a fractional index into WORLD_PATH
  let goal = CURRENT_AT;
  let selected = CURRENT_STOP;
  let shakeAt = -9;
  let intro = true; // the first walk is slower, until the visitor picks a stop

  const centreOn = (stop: Stop) => {
    scroller.scrollTo({
      left: (WORLD_PATH[stop.at][0] / MAP_WIDTH) * scroller.scrollWidth - scroller.clientWidth / 2,
      behavior: calm ? "auto" : "smooth",
    });
  };

  const show = (index: number, byVisitor = false) => {
    selected = index;
    const stop = STOPS[index];
    buttons.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    say.dataset.s = stop.state;
    sayCount.textContent = `Stop ${index + 1} of ${STOPS.length}`;
    sayBody.replaceChildren(...describe(stop));
    if (!byVisitor) return;
    intro = false;
    if (stop.at <= CURRENT_AT) {
      goal = stop.at;
    } else {
      goal = CURRENT_AT;
      shakeAt = T;
    }
    if (calm) {
      position = goal;
      draw(stage.clock);
    }
    // On phones the map is wider than the screen: bring the stop into view.
    if (scroller.scrollWidth > scroller.clientWidth + 4) centreOn(stop);
  };

  // One button per stop, laid over the canvas.
  const buttons = STOPS.map((stop, index) => {
    const button = document.createElement("button");
    const [x, y] = WORLD_PATH[stop.at];
    // The library and the observatory are tall: their buttons sit a little higher.
    const lift = index === 0 ? 14 : index === STOPS.length - 1 ? 10 : 0;
    button.type = "button";
    button.style.left = `${(x / MAP_WIDTH) * 100}%`;
    button.style.top = `${((y - lift) / MAP_HEIGHT) * 100}%`;
    button.setAttribute("aria-label", `${stop.name}: ${STATE_LABEL[stop.state].toLowerCase()}`);
    scope.on(button, "click", () => show(index, true));
    return button;
  });
  stopsBox.replaceChildren(...buttons);
  scope.cleanup(() => stopsBox.replaceChildren());

  scope.on(scope.byId("prev"), "click", () =>
    show((selected + STOPS.length - 1) % STOPS.length, true),
  );
  scope.on(scope.byId("next"), "click", () => show((selected + 1) % STOPS.length, true));
  scope.on<KeyboardEvent>(scope.byId("trail"), "keydown", (event) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    show(clamp(selected + direction, 0, STOPS.length - 1), true);
  });

  const draw = (seconds: number) => {
    if (startedAt === null) startedAt = lastDrawn = seconds;
    T = seconds - startedAt;
    const elapsed = Math.min(0.2, seconds - lastDrawn);
    lastDrawn = seconds;
    if (calm) {
      position = goal;
    } else if (position !== goal) {
      const direction = Math.sign(goal - position);
      position += direction * elapsed * (intro ? 7 : 16);
      if ((goal - position) * direction < 0) position = goal;
    }

    const from = Math.floor(position);
    const between = position - from;
    const [x1, y1] = WORLD_PATH[from];
    const [x2, y2] = WORLD_PATH[Math.min(WORLD_PATH.length - 1, from + 1)];
    const x = Math.round(x1 + (x2 - x1) * between);
    const y = Math.round(y1 + (y2 - y1) * between);
    const walking = position !== goal;
    g.drawImage(art.map, 0, 0);

    // Corner brackets around the selected stop, breathing in and out.
    const stop = STOPS[selected];
    const [stopX, stopY] = WORLD_PATH[stop.at];
    const breathe = ((T * 3) | 0) % 2;
    const bracketColour = stop.state === "lock" ? "#c5d2e2" : "#fff6cf";
    for (const [colour, offset] of [
      ["#1d1630", 1],
      [bracketColour, 0],
    ] as const) {
      g.fillStyle = colour;
      for (const u of [-1, 1]) {
        for (const v of [-1, 1]) {
          const cornerX = stopX + u * (12 + breathe) + offset;
          const cornerY = stopY + v * (10 + breathe) - 1 + offset;
          g.fillRect(u < 0 ? cornerX : cornerX - 4, cornerY, 5, 1);
          g.fillRect(cornerX, v < 0 ? cornerY : cornerY - 4, 1, 5);
        }
      }
    }

    // The walker faces the way it is going.
    const goingBack = walking && goal < position;
    const sprite = walking && ((T * 7) | 0) % 2 ? art.walk1 : art.walk0;
    const idleBob = !walking && ((T * 2) | 0) % 2 ? 1 : 0;
    g.save();
    if (goingBack) {
      g.translate(2 * x, 0);
      g.scale(-1, 1);
    }
    g.drawImage(sprite, x - 6, y - 15 + idleBob);
    g.restore();

    if (stop.state === "lock" || stop.state === "boss") {
      const shaking = T - shakeAt < 0.4;
      const shake = shaking ? (((T * 24) | 0) % 2 ? 1 : -1) : 0;
      bubble(g, stopX + shake, stopY - 12 - (stop.state === "boss" ? 16 : 0), true);
    } else if (!walking && position === CURRENT_AT) {
      bubble(g, x, y - 17 - (((T * 3) | 0) % 2), false);
    }
  };

  stage.add(canvas, draw);
  show(CURRENT_STOP);

  // On small screens, slide the map to the current topic the first time it is seen,
  // unless the visitor has already touched it.
  if (window.innerWidth < 900) {
    let touched = false;
    scope.on(scroller, "pointerdown", () => {
      touched = true;
    });
    scope.watch(
      scroller,
      (entry) => {
        if (entry.isIntersecting && !touched) centreOn(STOPS[CURRENT_STOP]);
      },
      { threshold: 0 },
    );
  }
}

/** The dialog box content for one stop. */
function describe(stop: Stop): HTMLElement[] {
  const state = document.createElement("p");
  state.className = "s-state";
  state.textContent = STATE_LABEL[stop.state];

  const name = document.createElement("h3");
  name.textContent = stop.name;

  const text = document.createElement("p");
  text.textContent = stop.text;
  if (stop.linksToBoss) {
    const link = document.createElement("a");
    link.href = "#boss";
    link.textContent = "Try one below.";
    text.append(" ", link);
  }

  if (!stop.mastery) return [state, name, text];

  const pips = document.createElement("div");
  pips.className = "pips";
  pips.setAttribute("role", "img");
  pips.setAttribute("aria-label", `Mastery ${stop.mastery} of 5`);
  for (let level = 1; level <= 5; level++) {
    const pip = document.createElement("i");
    if (level <= stop.mastery) pip.className = "f";
    pips.append(pip);
  }
  return [state, name, pips, text];
}
