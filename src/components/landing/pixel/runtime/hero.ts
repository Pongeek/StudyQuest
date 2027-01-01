// The hero scene (#scene inside #top): a dusk mountain with a lit path, the
// library village and a campfire. Layers drift with the pointer and the
// scroll, the tower clock shows the visitor's real time, and the cat, the
// fire, the lanterns, the observatory and the sky all answer a click.

import {
  SHOOTING_STAR_SECONDS,
  drawShootingStar,
  fire,
  fit,
  glow,
  seeded,
  type ArtName,
  type Fit,
  type Stage,
} from "./art";
import { MOUNTAIN_PATH, MOUNTAIN_PEAK, MOUNTAIN_POSTS } from "./data/mountain";
import { context2d } from "./dom";
import type { Scope } from "./scope";

type Rect = readonly [x: number, y: number, w: number, h: number];
type Star = readonly [x: number, y: number, phase: number, brightness: number];

type Effect =
  | { kind: "heart"; x: number; y: number; t: number }
  | { kind: "spark"; x: number; y: number; t: number; vx: number; vy: number }
  | { kind: "star"; x: number; y: number; t: number };

type Hit =
  | { what: "cat" | "fire" | "dome"; zone: Rect }
  | { what: "lamp"; index: number }
  | { what: "sky"; x: number; y: number };

interface Zones {
  cat: Rect;
  fire: Rect;
  dome: Rect;
  lamps: Rect[];
  horizon: number;
}

const EFFECT_SECONDS = { heart: 1.3, spark: 0.75, star: SHOOTING_STAR_SECONDS } as const;
/** Pines around the library: [sprite number, x offset, y offset]. */
const PINES = [
  [3, -14, 4],
  [4, -30, 8],
  [2, 2, 2],
  [3, 238, 3],
  [4, 252, 9],
  [2, 226, 1],
] as const;
/** Chimneys on the village sprite: [x, y, phase]. */
const CHIMNEYS = [
  [106, 60, 0],
  [33, 90, 2],
  [199, 86, 4],
] as const;
const CAT_HOP = [-3, -5, -5, -3, -1];
/** How many lantern posts are lit: the visitor's progress up the mountain. */
const LIT_POSTS = 6;

export function mountHero(scope: Scope, stage: Stage) {
  const { art } = stage;
  const { calm } = scope;
  const canvas = scope.byId<HTMLCanvasElement>("scene");
  const g = context2d(canvas);
  const box = scope.byId("top");

  let size: Fit;
  let stars: Star[] = [];
  let startedAt: number | null = null;
  let T = 0; // seconds since the scene first drew
  let zones: Zones | null = null;
  let catHopAt = -9;
  let fireBoostAt = -9;
  let poked = false; // the visitor has clicked something, so the hint can go
  let nextStarAt = 7;
  const lanternsOff = new Set<number>();
  const effects: Effect[] = [];

  const resize = () => {
    size = fit(canvas, box);
    const random = seeded(77);
    stars = Array.from({ length: ((size.W * size.H) / 900) | 0 }, () => [
      (random() * size.W) | 0,
      (random() ** 1.6 * size.H * 0.42) | 0,
      random() * 6,
      random(),
    ]);
  };
  resize();

  const draw = (seconds: number) => {
    const { W, H, phone } = size;
    if (startedAt === null) startedAt = seconds;
    T = seconds - startedAt;
    const shift = (depth: number) => Math.round(stage.parallax * depth);
    const scrolled = calm ? 0 : Math.min(window.scrollY / size.k, H);
    g.imageSmoothingEnabled = false;

    // Layout anchors, in art pixels.
    const ground = phone ? H - 104 : H - (H > 280 ? 54 : 50);
    const peak = phone ? Math.max(112, ground - 196) : Math.max(62, ground - 212);
    const centre = phone ? W >> 1 : (W * 0.7) | 0;
    const mountainX = centre - 222 - (phone ? 0 : 4) + shift(3);
    const mountainY = peak - 36 + ((scrolled * 0.32) | 0);
    const horizon = ground - 34;
    const skyDrift = (scrolled * 0.45) | 0;

    // Sky and stars.
    g.fillStyle = "#0c1233";
    g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) g.drawImage(art.sky, x, horizon + 22 - 440 + skyDrift);
    for (const [x, y, phase, brightness] of stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(T * 1.6 + phase);
      if (brightness > 0.25 || twinkle > 0.4) {
        if (brightness > 0.85 && twinkle > 0.5) g.fillStyle = "#fff6cf";
        else g.fillStyle = twinkle > 0.55 ? "#a9c6dc" : "#5a86a8";
        g.fillRect(x, y + skyDrift, 1, 1);
        if (brightness > 0.95 && twinkle > 0.75) {
          g.fillRect(x - 1, y + skyDrift, 3, 1);
          g.fillRect(x, y - 1 + skyDrift, 1, 3);
        }
      }
    }

    // Clouds drift and wrap around.
    const cloud = (name: ArtName, x: number, y: number, speed: number) => {
      const width = art[name].width;
      const span = W + width + 40;
      const wrapped = ((((x + T * speed) % span) + span) % span) - width;
      g.drawImage(art[name], (wrapped | 0) + shift(1), y + ((scrolled * 0.4) | 0));
    };
    cloud("cloud1", W * (phone ? 0.96 : 0.9) + 60, peak + (phone ? 34 : 28), 1.1);
    cloud("cloud0", W * (phone ? 0.1 : 0.98) + 60, horizon - (phone ? 86 : 96), 0.7);
    g.drawImage(art.far, (W >> 1) - 380 + shift(2), horizon - 80 + ((scrolled * 0.38) | 0));
    cloud("cloud2", W * 0.3 + 60, horizon - 58, 0.5);

    g.drawImage(art.mountain, mountainX, mountainY);

    // Lanterns light one after another, from the village to where you are now; the rest wait.
    const posts = MOUNTAIN_POSTS.length;
    for (let i = 0; i < posts - 1; i++) {
      const x = mountainX + MOUNTAIN_POSTS[i][0];
      const y = mountainY + MOUNTAIN_POSTS[i][1];
      if (i < LIT_POSTS && T > 0.5 + i * 0.32) {
        glow(g, art, x, y - 3, 34, 0.85 + 0.15 * Math.sin(T * 5 + i * 2));
        g.drawImage(((T * 4 + i) | 0) % 2 ? art.flag1 : art.flag0, x - 1, y - 10);
      } else {
        g.fillStyle = "#1d2b57";
        g.fillRect(x, y - 7, 1, 8);
        g.fillRect(x + 1, y - 7, 3, 3);
      }
    }

    // The climber walks a stretch of the path, then rests.
    const progress = 0.46 + 0.17 * Math.min(1, Math.max(0, (T - 1.5) / 9));
    const step = Math.min(MOUNTAIN_PATH.length - 1, (MOUNTAIN_PATH.length * progress) | 0);
    const walkerX = mountainX + MOUNTAIN_PATH[step][0];
    const walkerY = mountainY + MOUNTAIN_PATH[step][1];
    const bounce = T < 10.5 ? ((T * 5) | 0) % 2 : 0;
    g.fillStyle = "#1d1630";
    g.fillRect(walkerX - 2, walkerY - 8 - bounce, 5, 8);
    g.fillStyle = "#e2685a";
    g.fillRect(walkerX - 1, walkerY - 5 - bounce, 3, 3);
    g.fillStyle = "#eeb08a";
    g.fillRect(walkerX - 1, walkerY - 7 - bounce, 3, 2);
    g.fillStyle = "#4f73a3";
    g.fillRect(walkerX - 1, walkerY - 2 - bounce, 1, 2);
    g.fillRect(walkerX + 1, walkerY - 2 - bounce, 1, 2);

    // The observatory on the summit, with its beam and the rock it stands on.
    const peakX = mountainX + MOUNTAIN_PEAK[0];
    const peakY = mountainY + MOUNTAIN_PEAK[1];
    g.globalCompositeOperation = "lighter";
    for (let q = 0; q < 3; q++) {
      g.globalAlpha = 0.1 + 0.03 * Math.sin(T * 1.3 + q);
      g.fillStyle = "#ffdf83";
      g.beginPath();
      g.moveTo(peakX - 1, peakY - 29);
      g.lineTo(peakX - 26 + q * 7, -10);
      g.lineTo(peakX + 18 - q * 7, -10);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
    for (let q = 0; q < 9; q++) {
      const half = (19 - q * 1.5) | 0;
      g.fillStyle = "#4a5a86";
      g.fillRect(peakX - 1 - half, peakY + 4 + q, half, 1);
      g.fillStyle = "#b9c6d2";
      g.fillRect(peakX - 1, peakY + 4 + q, half, 1);
      if (q % 3 === 2) {
        g.fillStyle = "#2b2f50";
        g.fillRect(peakX - 1 - half + (q % 5), peakY + 4 + q, half, 1);
      }
    }
    g.drawImage(art.dome, peakX - 23, peakY - 35);
    glow(g, art, peakX, peakY - 27, 60, 0.55);

    g.drawImage(art.forest1, (W >> 1) - 384 + shift(4), ground - 64 + ((scrolled * 0.14) | 0));

    // The library village.
    const townX = centre - 129 + (phone ? -2 : 0) + shift(5);
    const townY = ground - 130 + ((scrolled * 0.06) | 0);
    for (const [pine, x, y] of PINES) {
      const sprite = art[`pine${pine}`];
      g.drawImage(sprite, townX + x - (sprite.width >> 1), townY + 130 - sprite.height + y);
    }
    g.drawImage(art.town, townX, townY);
    drawTowerClock(g, townX + 61, townY + 67);
    glow(g, art, townX + 129, townY + 100, 120, 0.34 + 0.03 * Math.sin(T * 2));
    glow(g, art, townX + 60, townY + 64, 44, 0.5);
    for (const [x, y, phase] of CHIMNEYS) {
      for (let q = 0; q < 6; q++) {
        const age = (T * 0.22 + q / 6 + phase * 0.13) % 1;
        g.globalAlpha = (1 - age) * 0.55;
        g.fillStyle = age < 0.4 ? "#b3949f" : "#7f86a6";
        const puff = (1 + age * 3) | 0;
        g.fillRect(
          (townX + x + Math.sin(age * 5 + phase) * 3 + age * 8) | 0,
          (townY + y - age * 30) | 0,
          puff + 1,
          puff,
        );
      }
    }
    g.globalAlpha = 1;

    g.drawImage(art.meadow, (W >> 1) - 384, ground - 11);
    if (H - ground + 11 > 84) {
      g.fillStyle = "#0f2136";
      g.fillRect(0, ground + 73, W, H);
    }

    // The trail from the library door down to the camp.
    const doorX = townX + 129;
    const trailRows = phone ? 10 : 26;
    for (let y = 0; y < trailRows; y++) {
      const width = (7 + y * 0.35) | 0;
      const bend = phone ? 0 : y * y * 0.055;
      const x = (doorX - width / 2 - bend - (shift(5) * y) / trailRows) | 0;
      g.fillStyle = "#8a6a4e";
      g.fillRect(x - 1, ground - 3 + y, width + 2, 1);
      g.fillStyle = y % 5 === 2 ? "#c9a873" : "#e2c48c";
      g.fillRect(x, ground - 3 + y, width, 1);
    }

    // Lanterns along the meadow. A click switches one off and on.
    const lanterns: Array<readonly [number, number]> = phone
      ? [
          [14, -13],
          [W - 22, -13],
        ]
      : [
          [centre - 36, -3],
          [centre + 34, 0],
          [centre + 112, -5],
        ];
    lanterns.forEach(([x, y], i) => {
      g.drawImage(art.lantern, x, ground + y);
      if (lanternsOff.has(i)) {
        g.fillStyle = "#3d4568";
        g.fillRect(x + 2, ground + y + 3, 5, 5);
      } else {
        glow(g, art, x + 4, ground + y + 5, 44, 0.75 + 0.08 * Math.sin(T * 3 + x));
      }
    });
    if (!phone) g.drawImage(art.sign, centre + 56, ground + 4);

    // The camp: two students, the fire, the cat and a pile of books.
    const campX = phone ? (W >> 1) - 17 : centre - 84;
    const campY = phone ? ground + 3 : ground + 7;
    const boost = Math.max(0, 1 - (T - fireBoostAt) / 0.9);
    const hop = T - catHopAt < 0.42 ? (CAT_HOP[((T - catHopAt) * 12) | 0] ?? 0) : 0;
    const catX = campX + (phone ? 56 : 58);
    glow(
      g,
      art,
      campX + 13,
      campY + 20,
      (phone ? 120 : 150) + boost * 60,
      Math.min(1, 0.62 + 0.08 * Math.sin(T * 9) + 0.05 * Math.sin(T * 23) + boost * 0.3),
    );
    g.drawImage(art.friend, campX - 27, campY + 7);
    g.drawImage(art.reader, campX + 28, campY + 7);
    fire(g, art, campX, campY + 2, T);
    g.drawImage(art.cat, catX, campY + 22 + hop);
    g.drawImage(art.books, campX - (phone ? 44 : 46), campY + 22);
    for (let q = 0; q < 7; q++) {
      const age = (T * 0.35 + q / 7) % 1;
      g.fillStyle = age < 0.5 ? "#ffdf83" : "#e07b32";
      if (age < 0.92) {
        g.fillRect(
          (campX + 13 + Math.sin(q * 2.4 + age * 5) * (4 + age * 7)) | 0,
          (campY + 16 - age * 34) | 0,
          1,
          1,
        );
      }
    }

    // Fireflies over the meadow.
    for (let q = 0; q < (phone ? 7 : 16); q++) {
      const pulse = Math.sin(T * 1.1 + q * 1.9);
      if (pulse > 0.1) {
        g.fillStyle = pulse > 0.6 ? "#e4f7a0" : "#8fb56a";
        g.fillRect(
          ((q * 61 + Math.sin(T * 0.35 + q) * 9) % W) | 0,
          (ground + 8 + ((q * 23) % 44) + Math.sin(T * 0.5 + q * 2) * 4) | 0,
          1,
          1,
        );
      }
    }

    zones = {
      cat: [catX - 5, campY + 16, 22, 20],
      fire: [campX - 2, campY, 30, 32],
      dome: [peakX - 23, peakY - 35, 46, 40],
      lamps: lanterns.map(([x, y]) => [x - 4, ground + y - 3, 17, 26]),
      horizon,
    };

    // After a few seconds a "!" over the cat hints that the scene can be clicked.
    // It blinks, or holds steady under reduced motion.
    if (!poked && T > 5 && (calm || ((T * 2) | 0) % 2)) {
      const x = catX + 6;
      const y = campY + 12;
      g.fillStyle = "#1d1630";
      g.fillRect(x - 3, y - 7, 7, 7);
      g.fillRect(x - 1, y, 3, 2);
      g.fillStyle = "#ffdf83";
      g.fillRect(x - 2, y - 6, 5, 5);
      g.fillStyle = "#1d1630";
      g.fillRect(x, y - 5, 1, 2);
      g.fillRect(x, y - 2, 1, 1);
    }

    if (!calm && T > nextStarAt) {
      nextStarAt = T + 8 + Math.random() * 9;
      effects.push({
        kind: "star",
        x: W * (0.15 + Math.random() * 0.6),
        y: 8 + Math.random() * horizon * 0.3,
        t: T,
      });
    }
    drawEffects();
  };

  /** The tower clock shows the visitor's own time. */
  const drawTowerClock = (c: CanvasRenderingContext2D, x: number, y: number) => {
    const now = new Date();
    const minutes = now.getMinutes();
    const hours = (now.getHours() % 12) + minutes / 60;
    c.fillStyle = "#ffdf83";
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        if (dx * dx + dy * dy <= 27) c.fillRect(x + dx, y + dy, 1, 1);
      }
    }
    c.fillStyle = "#1d1630";
    const hand = (angle: number, length: number) => {
      for (let i = 0; i <= length; i++) {
        c.fillRect(Math.round(x + Math.sin(angle) * i), Math.round(y - Math.cos(angle) * i), 1, 1);
      }
    };
    hand((minutes / 60) * 6.2832, 5);
    hand((hours / 12) * 6.2832, 3);
  };

  /** Hearts from the cat, sparks from the fire and shooting stars. */
  const drawEffects = () => {
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      const age = T - effect.t;
      if (age > EFFECT_SECONDS[effect.kind]) {
        effects.splice(i, 1);
        continue;
      }
      if (effect.kind === "heart") {
        const x = effect.x + Math.round(Math.sin(age * 6) * 2);
        const y = (effect.y - age * 16) | 0;
        g.fillStyle = "#1d1630";
        g.fillRect(x - 1, y - 1, 7, 5);
        g.fillRect(x, y + 4, 5, 1);
        g.fillRect(x + 1, y + 5, 3, 1);
        g.fillStyle = age > 1 ? "#f9c0ac" : "#e2685a";
        g.fillRect(x, y, 2, 3);
        g.fillRect(x + 3, y, 2, 3);
        g.fillRect(x + 1, y + 1, 3, 3);
        g.fillRect(x + 2, y + 4, 1, 1);
      } else if (effect.kind === "spark") {
        if (age < 0.35) g.fillStyle = "#fff6cf";
        else g.fillStyle = age < 0.55 ? "#ffdf83" : "#e07b32";
        const dot = age < 0.3 ? 2 : 1;
        g.fillRect(
          (effect.x + effect.vx * age) | 0,
          (effect.y + effect.vy * age + 30 * age * age) | 0,
          dot,
          dot,
        );
      } else {
        drawShootingStar(g, effect, age);
      }
    }
  };

  /** What the pointer is over, in art pixels. */
  const hitAt = (event: MouseEvent): Hit | null => {
    if (!zones) return null;
    const bounds = canvas.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / size.k;
    const y = (event.clientY - bounds.top) / size.k;
    const inside = (zone: Rect) =>
      x >= zone[0] && x < zone[0] + zone[2] && y >= zone[1] && y < zone[1] + zone[3];
    if (inside(zones.cat)) return { what: "cat", zone: zones.cat };
    if (inside(zones.fire)) return { what: "fire", zone: zones.fire };
    const lamp = zones.lamps.findIndex(inside);
    if (lamp >= 0) return { what: "lamp", index: lamp };
    if (inside(zones.dome)) return { what: "dome", zone: zones.dome };
    return y < zones.horizon - 40 ? { what: "sky", x, y } : null;
  };

  scope.on<MouseEvent>(canvas, "click", (event) => {
    const hit = hitAt(event);
    if (!hit) return;
    poked = true;
    if (hit.what === "cat") {
      catHopAt = T;
      effects.push({ kind: "heart", x: hit.zone[0] + 8, y: hit.zone[1] - 6, t: T });
    } else if (hit.what === "fire") {
      fireBoostAt = T;
      for (let q = 0; q < 16; q++) {
        effects.push({
          kind: "spark",
          x: hit.zone[0] + 15,
          y: hit.zone[1] + 16,
          vx: (Math.random() - 0.5) * 70,
          vy: -30 - Math.random() * 60,
          t: T,
        });
      }
    } else if (hit.what === "lamp") {
      if (lanternsOff.has(hit.index)) lanternsOff.delete(hit.index);
      else lanternsOff.add(hit.index);
    } else if (hit.what === "dome") {
      effects.push({ kind: "star", x: hit.zone[0] - 30, y: hit.zone[1] - 30, t: T });
      effects.push({ kind: "star", x: hit.zone[0] + 30, y: hit.zone[1] - 44, t: T + 0.15 });
    } else if (hit.what === "sky") {
      effects.push({ kind: "star", x: hit.x - 40, y: hit.y - 16, t: T });
    }
    draw(stage.clock);
  });

  if (scope.fine) {
    scope.on<MouseEvent>(canvas, "pointermove", (event) => {
      const hit = hitAt(event);
      canvas.style.cursor = hit && hit.what !== "sky" ? "pointer" : "";
    });
  }
  scope.on(window, "resize", () => {
    resize();
    draw(stage.clock);
  });
  if (!calm) {
    // Scrolling moves the layers, so redraw at once instead of waiting for the next tick.
    scope.on(
      window,
      "scroll",
      () => {
        if (window.scrollY < window.innerHeight) draw(stage.clock);
      },
      { passive: true },
    );
  }
  stage.add(canvas, draw);
}
