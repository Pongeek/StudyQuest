// Shared canvas plumbing for the pixel scenes: loading the sprites, the shared
// 12 fps clock with its list of visible canvases, integer-scale sizing, and
// the few drawing helpers more than one scene uses.

import type { Scope } from "./scope";

export const ART_NAMES = [
  "sky",
  "cloud0",
  "cloud1",
  "cloud2",
  "far",
  "mountain",
  "forest1",
  "town",
  "meadow",
  "pine0",
  "pine1",
  "pine2",
  "pine3",
  "pine4",
  "reader",
  "friend",
  "cat",
  "lantern",
  "books",
  "sign",
  "flag0",
  "flag1",
  "dome",
  "fire",
  "glow",
  "walk0",
  "walk1",
  "map",
  "night",
  "nsky",
  "boss",
] as const;

export type ArtName = (typeof ART_NAMES)[number];
export type Sprite = HTMLImageElement | HTMLCanvasElement;
export type Art = Record<ArtName, Sprite>;
export type Draw = (seconds: number) => void;

/** Milliseconds between frames of the shared clock: pixel art reads best at about 12 fps. */
const FRAME_MS = 82;

function loadSprite(url: string): Promise<Sprite> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    // A sprite that fails to load becomes an empty one, so a scene draws without it
    // instead of throwing on a broken image.
    image.onerror = () => {
      const blank = document.createElement("canvas");
      blank.width = blank.height = 1;
      resolve(blank);
    };
    image.src = url;
  });
}

export async function loadArt(scope: Scope): Promise<Art> {
  const sprites = await Promise.all(
    ART_NAMES.map((name) => loadSprite(`${scope.assets}${name}.png`)),
  );
  return Object.fromEntries(ART_NAMES.map((name, i) => [name, sprites[i]])) as Art;
}

/** The shared clock and the canvases it redraws while they are on screen. */
export interface Stage {
  readonly art: Art;
  /** Seconds since the scenes started, advancing at about 12 fps. */
  readonly clock: number;
  /** Eased horizontal pointer position, -1 (left edge) to 1 (right edge). */
  readonly parallax: number;
  /** Registers a canvas: it is drawn when it scrolls into view and on every tick while visible. */
  add(canvas: HTMLCanvasElement, draw: Draw): void;
  /** Redraws every visible canvas now, without waiting for the next tick. */
  redraw(): void;
}

export function createStage(scope: Scope, art: Art): Stage {
  const live: Array<{ visible: boolean; draw: Draw }> = [];
  let clock = 0;
  let pointer = 0;
  let parallax = 0;

  if (scope.fine && !scope.calm) {
    scope.on<PointerEvent>(
      window,
      "pointermove",
      (event) => {
        if (event.pointerType === "mouse") pointer = (event.clientX / window.innerWidth) * 2 - 1;
      },
      { passive: true },
    );
  }

  const stage: Stage = {
    art,
    get clock() {
      return clock;
    },
    get parallax() {
      return parallax;
    },
    add(canvas, draw) {
      const entry = { visible: false, draw };
      live.push(entry);
      scope.watch(
        canvas,
        (seen) => {
          entry.visible = seen.isIntersecting;
          if (entry.visible) draw(clock);
        },
        { threshold: 0 },
      );
    },
    redraw() {
      for (const entry of live) if (entry.visible) entry.draw(clock);
    },
  };

  // The loop also runs under reduced motion: the scenes keep their small
  // in-place life (flames, twinkles, flags). Only the pointer parallax is off.
  const start = performance.now();
  let last = 0;
  const tick = (now: number) => {
    scope.frame(tick);
    if (now - last < FRAME_MS || document.hidden) return;
    last = now;
    clock = (now - start) / 1000;
    parallax += (pointer - parallax) * 0.3;
    stage.redraw();
  };
  scope.frame(tick);

  return stage;
}

export interface Fit {
  /** Canvas size in art pixels. */
  W: number;
  H: number;
  /** Screen pixels per art pixel, always a whole number. */
  k: number;
  /** Narrow or portrait window: the scenes switch to their phone composition. */
  phone: boolean;
}

/** The same condition as the phone block in pixel-home.css, so art and text change layout together. */
const PHONE_LAYOUT = "(max-width:900px),(max-aspect-ratio:1/1)";

/** Sizes a canvas to cover `box` at a whole-number scale, so pixels stay square and crisp. */
export function fit(canvas: HTMLCanvasElement, box: HTMLElement): Fit {
  const w = box.clientWidth;
  const h = box.clientHeight;
  let k: number;
  if (w < 700) k = Math.max(2, Math.round(w / 195));
  else if (w < h) k = Math.round(w / 270);
  else k = Math.max(2, Math.round(Math.max(h / 285, w / 560)));
  const W = Math.ceil(w / k);
  const H = Math.ceil(h / k);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${W * k}px`;
  canvas.style.height = `${H * k}px`;
  return { W, H, k, phone: window.matchMedia(PHONE_LAYOUT).matches };
}

/** A soft additive light, `size` art pixels across, centred on (x, y). */
export function glow(
  g: CanvasRenderingContext2D,
  art: Art,
  x: number,
  y: number,
  size: number,
  alpha: number,
) {
  g.globalAlpha = alpha;
  g.globalCompositeOperation = "lighter";
  g.drawImage(art.glow, 0, 0, 96, 96, (x - size / 2) | 0, (y - size / 2) | 0, size, size);
  g.globalAlpha = 1;
  g.globalCompositeOperation = "source-over";
}

/** One frame of the six-frame campfire sheet, 26x30 per frame. */
export function fire(g: CanvasRenderingContext2D, art: Art, x: number, y: number, seconds: number) {
  g.drawImage(art.fire, (((seconds * 8) | 0) % 6) * 26, 0, 26, 30, x, y, 26, 30);
}

/** A small seeded random generator, so star fields look the same on every visit. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

/** A speech bubble over a map stop: a padlock when locked, an exclamation mark otherwise. */
export function bubble(g: CanvasRenderingContext2D, x: number, y: number, locked: boolean) {
  g.fillStyle = "#1d1630";
  g.fillRect(x - 4, y - 8, 9, 8);
  g.fillRect(x - 1, y, 3, 2);
  g.fillStyle = locked ? "#c5d2e2" : "#ffdf83";
  g.fillRect(x - 3, y - 7, 7, 6);
  g.fillRect(x, y - 1, 1, 2);
  g.fillStyle = "#1d1630";
  if (locked) {
    g.fillRect(x - 1, y - 4, 3, 2);
    g.fillRect(x - 1, y - 6, 1, 2);
    g.fillRect(x + 1, y - 6, 1, 2);
    g.fillRect(x, y - 6, 1, 1);
  } else {
    g.fillRect(x, y - 6, 1, 3);
    g.fillRect(x, y - 2, 1, 1);
  }
}

/** A shooting star: a short fading streak that travels down and to the right. */
export interface ShootingStar {
  x: number;
  y: number;
  /** Clock time at which it appeared. */
  t: number;
}

export const SHOOTING_STAR_SECONDS = 0.9;

export function drawShootingStar(g: CanvasRenderingContext2D, star: ShootingStar, age: number) {
  const x = star.x + age * 150;
  const y = star.y + age * 60;
  for (let q = 0; q < 9; q++) {
    g.globalAlpha = (1 - q / 9) * (1 - age / SHOOTING_STAR_SECONDS);
    g.fillStyle = q < 2 ? "#fff6cf" : "#a9c6dc";
    g.fillRect((x - q * 2.4) | 0, (y - q) | 0, q < 2 ? 2 : 1, 1);
  }
  g.globalAlpha = 1;
}
