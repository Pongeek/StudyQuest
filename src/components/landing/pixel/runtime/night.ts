// The closing scene: the camp under northern lights. The aurora is drawn
// procedurally each frame and dithered to a few colours so it stays pixel art.

import {
  type Fit,
  type ShootingStar,
  type Stage,
  SHOOTING_STAR_SECONDS,
  drawShootingStar,
  fire,
  fit,
  glow,
  seeded,
} from "./art";
import { context2d } from "./dom";
import type { Scope } from "./scope";

/** Width of the night sky and foreground sprites; wider canvases tile them. */
const SPRITE_WIDTH = 640;
const SPRITE_HEIGHT = 210;
const AURORA_HEIGHT = 130;
/** How far below its top edge a curtain of light reaches, in art pixels. */
const CURTAIN = 38;

/** 4x4 ordered-dither thresholds. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

type Rgb = readonly [number, number, number];

/** Two curtains of light, each with a dim, a mid and a bright colour. */
const BANDS: ReadonlyArray<{ top: number; sway: number; colours: readonly Rgb[] }> = [
  {
    top: 58,
    sway: 16,
    colours: [
      [31, 111, 115],
      [54, 163, 138],
      [134, 224, 172],
    ],
  },
  {
    top: 86,
    sway: 12,
    colours: [
      [27, 90, 116],
      [47, 138, 147],
      [111, 205, 184],
    ],
  },
];

interface Star {
  x: number;
  y: number;
  phase: number;
}

export function mountNight(scope: Scope, stage: Stage) {
  const canvas = scope.byId<HTMLCanvasElement>("night");
  const box = scope.byId("start");
  const g = context2d(canvas);
  const aurora = document.createElement("canvas");
  const auroraContext = context2d(aurora);
  const { art } = stage;
  const shooting: ShootingStar[] = [];
  let S: Fit = fit(canvas, box);
  let stars: Star[] = [];
  let pixels = auroraContext.createImageData(1, 1);
  let nextShootingStar = 3;

  const size = () => {
    S = fit(canvas, box);
    const random = seeded(5);
    stars = Array.from({ length: ((S.W * S.H) / 700) | 0 }, () => ({
      x: (random() * S.W) | 0,
      y: (random() * S.H * 0.8) | 0,
      phase: random() * 6,
    }));
    aurora.width = S.W;
    aurora.height = AURORA_HEIGHT;
    pixels = auroraContext.createImageData(S.W, AURORA_HEIGHT);
  };

  const drawAurora = (T: number, offsetX: number) => {
    const { W } = S;
    const data = pixels.data;
    data.fill(0);
    BANDS.forEach((band, b) => {
      for (let x = 0; x < W; x++) {
        const X = x + offsetX;
        const edge =
          band.top +
          band.sway * Math.sin(X / 61 + b * 2 + T * 0.21) +
          7 * Math.sin(X / 23 + b - T * 0.33);
        const rays =
          0.55 +
          0.45 *
            (0.5 +
              0.27 * Math.sin(X / 9 + T * 0.7 + b * 3) +
              0.23 * Math.sin(X / 3.7 - T * 1.1 + b));
        const swell = 0.6 + 0.4 * Math.sin(X / 90 + 1 + b + T * 0.12);
        for (let y = Math.max(0, (edge - CURTAIN) | 0); y < edge && y < AURORA_HEIGHT; y++) {
          const dither = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - 0.5) * 0.26;
          const strength = (1 - (edge - y) / CURTAIN) * rays * swell + dither;
          const shade = strength > 0.66 ? 2 : strength > 0.46 ? 1 : strength > 0.26 ? 0 : -1;
          if (shade < 0) continue;
          const at = (y * W + x) * 4;
          const colour = band.colours[shade];
          data[at] = colour[0];
          data[at + 1] = colour[1];
          data[at + 2] = colour[2];
          data[at + 3] = 255;
        }
      }
    });
    auroraContext.putImageData(pixels, 0, 0);
  };

  const draw = (seconds: number) => {
    const { W, H, k, phone } = S;
    const T = scope.calm ? 1 : seconds;
    const wide = W > SPRITE_WIDTH;
    // Narrow canvases show a window onto the sprites; phones centre it on the camp.
    const windowX = phone
      ? Math.min(SPRITE_WIDTH - W, Math.max(0, 452 - (W >> 1)))
      : SPRITE_WIDTH - W;
    const offsetX = wide ? 0 : windowX;
    const top = H - SPRITE_HEIGHT;
    const layer = (sprite: CanvasImageSource) => {
      if (wide) for (let x = 0; x < W; x += SPRITE_WIDTH) g.drawImage(sprite, x, top);
      else g.drawImage(sprite, -windowX, top);
    };

    g.fillStyle = "#0a1030";
    g.fillRect(0, 0, W, H);
    layer(art.nsky);
    drawAurora(T, offsetX);
    g.drawImage(aurora, 0, top);

    for (const star of stars) {
      // No stars behind the headline and the buttons, so the text stays readable.
      const behindText = phone
        ? star.y * k < 430
        : star.x * k < 760 && star.y * k < 520 && star.y * k > 90;
      if (star.y > top + 40 || behindText) continue;
      const twinkle = Math.sin(T * 1.5 + star.phase);
      if (twinkle > 0.2) {
        g.fillStyle = twinkle > 0.7 ? "#fff6cf" : "#7db0bd";
        g.fillRect(star.x, star.y, 1, 1);
      }
    }

    if (!scope.calm && T > nextShootingStar) {
      nextShootingStar = T + 5 + Math.random() * 7;
      shooting.push({
        x: W * (0.2 + Math.random() * 0.6),
        y: top * 0.5 + Math.random() * 60,
        t: T,
      });
    }
    for (let i = shooting.length - 1; i >= 0; i--) {
      const age = T - shooting[i].t;
      if (age > SHOOTING_STAR_SECONDS) shooting.splice(i, 1);
      else drawShootingStar(g, shooting[i], age);
    }

    layer(art.night);
    const campX = (phone ? 400 : 392) - offsetX;
    const campY = 131 + top;
    glow(g, art, 508 - offsetX, 100 + top, 110, 0.5);
    glow(g, art, campX + 13, campY + 18, 130, 0.6 + 0.08 * Math.sin(T * 9));
    g.drawImage(art.friend, campX - 26, campY + 6);
    g.drawImage(art.reader, campX + 27, campY + 1);
    fire(g, art, campX, campY - 1, T);
    g.drawImage(art.cat, campX - (phone ? 40 : 46), campY + 19);
  };

  size();
  // A click anywhere in the sky sends a shooting star across it.
  scope.on<MouseEvent>(canvas, "click", (event) => {
    const rect = canvas.getBoundingClientRect();
    shooting.push({
      x: (event.clientX - rect.left) / S.k - 40,
      y: (event.clientY - rect.top) / S.k - 16,
      t: scope.calm ? 1 : stage.clock,
    });
  });
  scope.on(window, "resize", () => {
    size();
    draw(stage.clock);
  });
  stage.add(canvas, draw);
}
