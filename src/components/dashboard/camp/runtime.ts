// The dashboard's moving parts, in plain TypeScript: the camp scene, the small
// flame on the streak board and the trail strip on every course card. It works
// on the markup the server already rendered (see CampBanner, CampSide and
// CampTrails) and never changes the page's text.
//
// Every number it draws is decided in lib/camp.ts and arrives as data:
// the fire is the streak, the woodpile the streak freezes, the lit lanterns
// the share of topics mastered, the summit flag an exam with a date.

import { createScope } from "@/components/landing/pixel/runtime/scope";
import { seeded } from "@/components/landing/pixel/runtime/art";
import { CAMP_LANTERNS, MASTERED_LEVEL, type FireLevel, type TrailStrip } from "@/lib/camp";

export interface CampSceneData {
  fire: FireLevel;
  /** Spare logs beside the fire, 0 to 3. */
  freezes: number;
  /** Lit lanterns up the mountain, 0 to 8. */
  lit: number;
  /** An exam flag stands on the summit. */
  exam: boolean;
  /** Today's quest is finished: the fire throws more sparks. */
  questDone: boolean;
}

type Sprite = HTMLImageElement | HTMLCanvasElement;

const HOME_ART = [
  "sky", "cloud0", "cloud1", "cloud2", "far", "forest1", "meadow",
  "pine1", "pine2", "pine3", "pine4", "reader", "cat", "books",
  "sign", "lantern", "flag0", "flag1", "fire", "glow", "walk0",
] as const;
const APP_ART = ["mountain", "mountain-s", "tent", "log"] as const;
type ArtName = (typeof HOME_ART)[number] | (typeof APP_ART)[number];
type Art = Record<ArtName, Sprite>;

/** Milliseconds between frames: pixel art reads best at about 12 fps. */
const FRAME_MS = 82;

// The two banner mountains (public/app/mountain*.png): the summit and the
// eight lantern posts up the trail, in image pixels. From the art script.
const MOUNTAIN = {
  big: { art: "mountain", h: 120, peak: [102, 17], posts: [[141, 95], [67, 85], [132, 74], [76, 64], [123, 54], [86, 44], [113, 34], [99, 24]] },
  small: { art: "mountain-s", h: 70, peak: [59, 9], posts: [[83, 56], [38, 50], [78, 44], [43, 39], [72, 33], [48, 27], [66, 22], [56, 16]] },
} as const;

/** Marker colour for a topic's mastery level 0-5 (New ... Master). */
const TIER = ["#74809a", "#ffdf83", "#8fcf7a", "#7db0bd", "#e79ac6", "#f8b24a"];
const TIER_DARK = ["#4a5470", "#c98a3b", "#4f8a4a", "#4a7f96", "#a85f8c", "#c77f35"];

function loadSprite(url: string): Promise<Sprite> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    // A sprite that fails to load becomes an empty one, so the scene draws without it.
    image.onerror = () => {
      const blank = document.createElement("canvas");
      blank.width = blank.height = 1;
      resolve(blank);
    };
    image.src = url;
  });
}

async function loadArt(): Promise<Art> {
  const entries = await Promise.all([
    ...HOME_ART.map(async (name) => [name, await loadSprite(`/home/${name}.png`)] as const),
    ...APP_ART.map(async (name) => [name, await loadSprite(`/app/${name}.png`)] as const),
  ]);
  return Object.fromEntries(entries) as Art;
}

interface Layout {
  W: number;
  H: number;
  k: number;
  /** The short scene with the small mountain (phones). */
  small: boolean;
  /** The identity panel and the captions sit on the scene. */
  wide: boolean;
  M: (typeof MOUNTAIN)[keyof typeof MOUNTAIN];
  campY: number;
  ground: number;
  /** Left edge of the fire. */
  fx: number;
  mX: number;
  mY: number;
  logsX: number;
}

/** Starts everything inside `root` (the dashboard's `.pxa-page`). Returns a teardown. */
export function mountCamp(root: HTMLElement, data: CampSceneData): () => void {
  const { scope, teardown } = createScope(root, "/home/");
  const sceneBox = root.querySelector<HTMLElement>(".camp-scene");
  const scene = sceneBox?.querySelector("canvas") ?? null;
  const me = root.querySelector<HTMLElement>("[data-me]");
  const flame = root.querySelector<HTMLCanvasElement>("canvas[data-flame]");
  const caps = {
    streak: root.querySelector<HTMLElement>('[data-cap="streak"]'),
    freeze: root.querySelector<HTMLElement>('[data-cap="freeze"]'),
    exam: root.querySelector<HTMLElement>('[data-cap="exam"]'),
    climb: root.querySelector<HTMLElement>('[data-cap="climb"]'),
  };
  const strips = scope.all<HTMLCanvasElement>("canvas[data-trail]").flatMap((canvas) => {
    try {
      return [{ canvas, data: JSON.parse(canvas.dataset.trail ?? "") as TrailStrip }];
    } catch {
      return [];
    }
  });

  const lit = Math.max(0, Math.min(CAMP_LANTERNS, data.lit));
  let art: Art | null = null;
  let S: Layout | null = null;
  let stars: Array<[number, number, number, number]> = [];
  let clock = 0;

  const glow = (g: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number) => {
    if (!art) return;
    g.globalAlpha = alpha;
    g.globalCompositeOperation = "lighter";
    g.drawImage(art.glow, 0, 0, 96, 96, (x - size / 2) | 0, (y - size / 2) | 0, size, size);
    g.globalAlpha = 1;
    g.globalCompositeOperation = "source-over";
  };

  /** Draws a sprite across the whole width: centred, then repeated to both sides (the layers tile). */
  const band = (g: CanvasRenderingContext2D, sprite: Sprite, y: number, W: number) => {
    const w = sprite.width;
    if (w < 2) return;
    for (let x = (W >> 1) - (w >> 1) - Math.ceil(W / w) * w; x < W; x += w) g.drawImage(sprite, x, y);
  };

  // One flame frame on its own canvas with an empty row above and below: a resized
  // draw straight from the sprite sheet picks up a line of the stones beside it.
  const flames: HTMLCanvasElement[] = [];
  const flameOnly = (index: number): HTMLCanvasElement => {
    if (!flames[index]) {
      const canvas = document.createElement("canvas");
      canvas.width = 26;
      canvas.height = 26;
      if (art) canvas.getContext("2d")?.drawImage(art.fire, index * 26, 0, 26, 24, 0, 1, 26, 24);
      flames[index] = canvas;
    }
    return flames[index];
  };

  function campfire(g: CanvasRenderingContext2D, x: number, baseY: number, T: number, level: FireLevel) {
    if (!art) return;
    const sheet = art.fire;
    if (level === 0) {
      // Cold logs and a thread of smoke.
      g.drawImage(sheet, 0, 23, 26, 7, x, baseY - 7, 26, 7);
      g.fillStyle = "#1d1630";
      g.globalAlpha = 0.6;
      g.fillRect(x + 6, baseY - 9, 14, 3);
      for (let q = 0; q < 6; q++) {
        const age = (T * 0.18 + q / 6) % 1;
        g.globalAlpha = (1 - age) * 0.5;
        g.fillStyle = "#98a5b0";
        g.fillRect((x + 12 + Math.sin(age * 6 + q) * 2.5) | 0, (baseY - 10 - age * 26) | 0, 1 + ((age * 2) | 0), 1);
      }
      g.globalAlpha = 1;
      return;
    }
    const index = ((T * 8) | 0) % 6;
    const scale = [0, 0.62, 1, 1.3][level];
    if (scale === 1) {
      g.drawImage(sheet, index * 26, 0, 26, 30, x, baseY - 30, 26, 30);
      return;
    }
    const w = Math.round(26 * scale);
    const h = Math.round(24 * scale);
    g.drawImage(flameOnly(index), 0, 1, 26, 24, x + 13 - (w >> 1), baseY - 6 - h, w, h);
    g.drawImage(sheet, index * 26, 24, 26, 6, x, baseY - 6, 26, 6);
  }

  // ------------------------------------------------------------------ scene

  function layout() {
    if (!sceneBox || !scene) return;
    const w = sceneBox.clientWidth;
    const h = sceneBox.clientHeight;
    if (!w || !h) return;
    const k = 2;
    const W = Math.ceil(w / k);
    const H = Math.ceil(h / k);
    scene.width = W;
    scene.height = H;
    scene.style.width = `${W * k}px`;
    scene.style.height = `${H * k}px`;

    // The stylesheet decides both layouts: the scene is short on phones, and
    // from 1100px it sets --camp-wide to put the panel and captions on the scene.
    const small = h < 280;
    const wide = getComputedStyle(sceneBox).getPropertyValue("--camp-wide").trim() === "1";
    const M = small ? MOUNTAIN.small : MOUNTAIN.big;
    const feet = H - (small ? 8 : 10); // where the figures stand
    const campY = feet - 31;
    const ground = campY - 3; // top of the meadow
    let fx: number;
    let centre: number; // the mountain's summit
    if (wide && me) {
      // The identity panel covers the left of the scene: the camp starts beside it.
      const panelRight = (me.getBoundingClientRect().right - sceneBox.getBoundingClientRect().left) / k;
      fx = Math.round(Math.max(panelRight + 126, W * 0.4));
      centre = Math.round(Math.min(Math.max(W * 0.76, fx + 160), W - 112));
    } else if (small) {
      fx = 42;
      centre = W - 62;
    } else {
      fx = Math.round(W * 0.2 + 36);
      centre = Math.round(Math.min(W * 0.72, W - 108));
    }
    const mX = centre - M.peak[0];
    const mY = ground + (small ? 3 : 4) - M.h; // the forest edge hides the foot of the mountain
    S = { W, H, k, small, wide, M, campY, ground, fx, mX, mY, logsX: wide ? fx - 82 : fx - 15 };

    const random = seeded(77);
    stars = Array.from({ length: ((W * H) / 520) | 0 }, () => [
      (random() * W) | 0,
      (random() ** 1.5 * (ground - 50)) | 0,
      random() * 6,
      random(),
    ]);
    placeCaptions();
  }

  /** Captions point at the part of the scene that shows their number. Below 1100px they are chips under it. */
  function placeCaptions() {
    const all = Object.values(caps).filter((cap) => cap !== null);
    for (const cap of all) {
      cap.style.left = "";
      cap.style.top = "";
      delete cap.dataset.anchor;
    }
    if (!S?.wide) return;
    const { k, fx, campY, logsX, mX, mY, M, W } = S;
    const at = (cap: HTMLElement | null, x: number, y: number, anchor: "above" | "left" | "right") => {
      if (!cap) return;
      cap.style.left = `${x * k}px`;
      cap.style.top = `${y * k}px`;
      cap.dataset.anchor = anchor;
    };
    at(caps.streak, fx + 13, campY - 6, "above");
    at(caps.freeze, logsX + 14, campY + 17, "above");
    if (caps.exam) {
      at(caps.exam, mX + M.peak[0] + 9, mY + M.peak[1] - 9, "right");
      // Near the right edge the exam caption moves to the other side of the flag.
      if ((mX + M.peak[0] + 9) * k + caps.exam.offsetWidth > W * k - 12) {
        at(caps.exam, mX + M.peak[0] - 3, mY + M.peak[1] - 9, "left");
      }
    }
    const post = M.posts[Math.max(0, lit - 1)];
    // The climber's caption goes on the side of the mountain the climber is on.
    const onLeft = post[0] < M.peak[0];
    at(caps.climb, mX + post[0] + (onLeft ? -9 : 10), mY + post[1] - 5, onLeft ? "left" : "right");
    // A caption that would run off the right edge goes to the climber's other side.
    if (caps.climb && !onLeft && (mX + post[0] + 10) * k + caps.climb.offsetWidth > W * k - 12) {
      at(caps.climb, mX + post[0] - 9, mY + post[1] - 5, "left");
    }
  }

  function drawScene(T: number) {
    if (!S || !art || !scene) return;
    const g = scene.getContext("2d");
    if (!g) return;
    const { W, H, small, M, campY, ground, fx, mX, mY, logsX } = S;
    const horizon = ground - 34;
    g.imageSmoothingEnabled = false;

    // Sky, stars, clouds, far range.
    g.fillStyle = "#0c1233";
    g.fillRect(0, 0, W, H);
    for (let x = 0; x < W; x += 16) g.drawImage(art.sky, x, horizon + 24 - 440);
    for (const [x, y, phase, brightness] of stars) {
      const twinkle = 0.5 + 0.5 * Math.sin(T * 1.6 + phase);
      if (brightness > 0.25 || twinkle > 0.4) {
        g.fillStyle = brightness > 0.85 && twinkle > 0.5 ? "#fff6cf" : twinkle > 0.55 ? "#a9c6dc" : "#5a86a8";
        g.fillRect(x, y, 1, 1);
        if (brightness > 0.95 && twinkle > 0.75) {
          g.fillRect(x - 1, y, 3, 1);
          g.fillRect(x, y - 1, 1, 3);
        }
      }
    }
    g.drawImage(art.cloud1, (W * 0.08) | 0, small ? 8 : 18);
    if (!small) g.drawImage(art.cloud0, (W * 0.5) | 0, 30);
    band(g, art.far, ground - 102, W);
    if (!small) g.drawImage(art.cloud2, (W * 0.24) | 0, horizon - 40);

    // The mountain: the climb to the exam.
    const peakX = mX + M.peak[0];
    const peakY = mY + M.peak[1];
    g.drawImage(art[M.art], mX, mY);
    M.posts.forEach(([px, py], i) => {
      const x = mX + px;
      const y = mY + py;
      g.fillStyle = "#1d1630";
      g.fillRect(x, y - 4, 1, 5);
      if (i < lit) {
        glow(g, x, y - 5, small ? 16 : 28, 0.82 + 0.18 * Math.sin(T * 5 + i * 2));
        g.fillStyle = "#ffdf83";
        g.fillRect(x - 1, y - 7, 3, 3);
        g.fillStyle = "#fff6dc";
        g.fillRect(x, y - 6, 1, 1);
      } else {
        g.fillStyle = "#2b3a68";
        g.fillRect(x - 1, y - 6, 3, 2);
      }
    });
    // The climber stands at the last lit lantern.
    const at = lit > 0 ? M.posts[lit - 1] : [M.posts[0][0] + 8, M.posts[0][1] + 8];
    const wx = mX + at[0] + (at[0] < M.peak[0] ? 5 : -5);
    const wy = mY + at[1] + 1 - (((T * 1.2) | 0) % 2);
    if (small) {
      // The walker sprite is too big for the small mountain: a nine-pixel figure instead.
      g.fillStyle = "#1d1630";
      g.fillRect(wx - 1, wy - 10, 3, 1);
      g.fillRect(wx - 2, wy - 9, 5, 2);
      g.fillRect(wx - 3, wy - 7, 7, 4);
      g.fillRect(wx - 2, wy - 3, 5, 3);
      g.fillStyle = "#4a2c1c";
      g.fillRect(wx - 1, wy - 9, 3, 1);
      g.fillStyle = "#eeb08a";
      g.fillRect(wx - 1, wy - 8, 3, 2);
      g.fillStyle = "#e2685a";
      g.fillRect(wx - 2, wy - 6, 5, 2);
      g.fillRect(wx - 1, wy - 4, 3, 1);
      g.fillStyle = "#4f73a3";
      g.fillRect(wx - 1, wy - 3, 1, 3);
      g.fillRect(wx + 1, wy - 3, 1, 3);
    } else {
      g.drawImage(art.walk0, wx - 6, wy - 13);
    }
    // The exam flag on the summit.
    if (data.exam) {
      glow(g, peakX + 4, peakY - 7, 26, 0.45);
      g.fillStyle = "#1d1630";
      g.fillRect(peakX, peakY - 3, 1, 5);
      g.drawImage(((T * 3) | 0) % 2 ? art.flag1 : art.flag0, peakX, peakY - 12);
    }

    // Forest edge, meadow, and the trail from the camp to the foot of the mountain.
    g.fillStyle = "#24476a"; // the forest's own shade, behind any gap between its tips and the meadow
    g.fillRect(0, ground + 6, W, 24);
    band(g, art.forest1, ground - 27, W);
    band(g, art.meadow, ground - 11, W);
    const footX = mX + M.posts[0][0] + (small ? 6 : 14);
    const trailX = fx + 94; // the trail leaves the camp beside the books
    for (let x = trailX; x < footX; x++) {
      const t = (x - trailX) / Math.max(1, footX - trailX);
      const y = Math.round(ground + 30 - t ** 0.7 * 32 + Math.sin(t * 9) * 2 * (1 - t));
      if (y > ground - 3) {
        g.fillStyle = "#8a6a4e";
        g.fillRect(x, y + 2, 1, 1);
        g.fillStyle = x % 7 === 3 ? "#c9a873" : "#e2c48c";
        g.fillRect(x, y, 1, 2);
      }
    }
    const pine = (n: 1 | 2 | 3 | 4, x: number, y: number) => {
      const sprite = art![`pine${n}`];
      g.drawImage(sprite, x - (sprite.width >> 1), y - sprite.height);
    };
    if (small) {
      pine(1, W - 12, ground + 6);
    } else {
      pine(3, fx - 100, ground + 8);
      pine(2, fx - 122, ground + 12);
      pine(2, footX + 30, ground + 2);
      pine(3, footX + 52, ground + 9);
      pine(1, footX - 34, ground - 1);
      pine(4, W - 20, ground + 14);
      pine(3, 26, ground + 12);
      pine(1, 58, ground + 4);
      g.drawImage(art.sign, footX - 14, ground - 8);
      const lampX = Math.round((fx + 100 + footX) / 2);
      g.drawImage(art.lantern, lampX, ground - 9);
      glow(g, lampX + 4, ground - 4, 40, 0.7 + 0.08 * Math.sin(T * 3));
    }

    // The camp. The fire is the streak; the woodpile is the streak freezes.
    const level = data.fire;
    const baseY = campY + 32;
    if (level > 0) {
      const size = [0, 84, 132, 168][level] * (small ? 0.8 : 1);
      glow(g, fx + 13, campY + 20, size, Math.min(1, 0.56 + level * 0.04 + 0.08 * Math.sin(T * 9) + 0.05 * Math.sin(T * 23)));
    }
    g.drawImage(art.tent, fx - 40, baseY - 16);
    // One log per freeze: two on the ground, the third across them.
    for (let i = 0; i < Math.min(3, data.freezes); i++) {
      g.drawImage(art.log, logsX + (i === 2 ? 7 : i * 15), baseY - 6 - (i === 2 ? 5 : 0));
    }
    g.drawImage(art.reader, fx + 28, campY + 7);
    campfire(g, fx, baseY, T, level);
    g.drawImage(art.cat, fx + 58, campY + 22);
    g.drawImage(art.books, fx + (small ? 74 : 76), campY + 22);
    // Sparks: a few on a long streak, more once today's quest is complete.
    const sparks = level === 0 ? 0 : (level === 3 ? 7 : level === 2 ? 4 : 2) + (data.questDone ? 7 : 0);
    const reach = [0, 18, 30, 40][level] + (data.questDone ? 8 : 0);
    for (let q = 0; q < sparks; q++) {
      const age = (T * 0.35 + q / sparks) % 1;
      if (age < 0.92) {
        g.fillStyle = age < 0.5 ? "#ffdf83" : "#e07b32";
        g.fillRect((fx + 13 + Math.sin(q * 2.4 + age * 5) * (4 + age * 7)) | 0, (campY + 16 - age * reach) | 0, 1, 1);
      }
    }

    // Fireflies over the meadow.
    for (let q = 0; q < (small ? 5 : 14); q++) {
      const pulse = Math.sin(T * 1.1 + q * 1.9);
      if (pulse > 0.1) {
        g.fillStyle = pulse > 0.6 ? "#e4f7a0" : "#8fb56a";
        g.fillRect(((q * 97 + Math.sin(T * 0.35 + q) * 9) % W) | 0, (ground + 2 + ((q * 23) % 30) + Math.sin(T * 0.5 + q * 2) * 3) | 0, 1, 1);
      }
    }
  }

  // ------------------------------------------------------- course trail strips

  function sizeStrip(canvas: HTMLCanvasElement) {
    const w = canvas.parentElement?.clientWidth ?? 0;
    if (!w) return;
    const W = Math.floor(w / 2);
    canvas.width = W;
    canvas.height = 34;
    canvas.style.width = `${W * 2}px`;
    canvas.style.height = "68px";
  }

  /** A course in one line: a marker per topic, a tower per chapter boss, the walker on the next topic. */
  function drawStrip(canvas: HTMLCanvasElement, { items, rtl }: TrailStrip, T: number) {
    const W = canvas.width;
    const H = canvas.height;
    const g = canvas.getContext("2d");
    if (!W || !g || !art) return;
    g.imageSmoothingEnabled = false;
    if (art.meadow.width >= 384) {
      for (let x = 0; x < W; x += 384) g.drawImage(art.meadow, (x * 2) % 384, 26, 384, H, x, 0, 384, H);
    }
    g.fillStyle = "rgb(14 22 56 / 0.3)"; // quieter ground, so the markers read first
    g.fillRect(0, 0, W, H);
    if (items.length === 0) return;

    const pad = 16;
    const stepX = items.length > 1 ? (W - pad * 2) / (items.length - 1) : 0;
    const pathY = (x: number) => Math.round(21 + 3 * Math.sin(x / 15 + 1) + 1.5 * Math.sin(x / 6.5));
    const xOf = (i: number) => {
      const x = Math.round(pad + stepX * i);
      return rtl ? W - 1 - x : x;
    };
    const nextIndex = items.findIndex((item) => item.kind === "topic" && item.next);
    const fogIndex = items.findIndex((item) => item.kind === "drawing");
    const reached = nextIndex < 0 ? pad + stepX * (items.length - 1) : pad + stepX * nextIndex;
    const drawnTo = fogIndex < 0 ? W : pad + stepX * (fogIndex - 0.5);

    // The path: solid as far as the student has come, dashed ahead, faint where a chapter is still being read.
    for (let along = 0; along < W; along++) {
      const x = rtl ? W - 1 - along : along;
      const y = pathY(x);
      if (along > drawnTo) {
        if (along % 6 < 2) {
          g.fillStyle = "#5c7d63";
          g.fillRect(x, y + 1, 1, 1);
        }
        continue;
      }
      if (along > reached + 6 && along % 5 > 2) continue;
      g.fillStyle = "#6f5640";
      g.fillRect(x, y + 2, 1, 1);
      g.fillStyle = along > reached + 6 ? "#b89b6e" : x % 7 === 3 ? "#c9a873" : "#e2c48c";
      g.fillRect(x, y, 1, 2);
    }

    items.forEach((item, i) => {
      const x = xOf(i);
      const y = pathY(x);
      if (item.kind === "drawing") {
        for (let q = 0; q < 3; q++) {
          g.fillStyle = ((T * 2) | 0) % 3 === q ? "#fff6dc" : "#86a08a";
          g.fillRect(x - 5 + q * 4, y - 3, 2, 2);
        }
        return;
      }
      if (item.kind === "boss") {
        const ahead = item.state === "ahead";
        g.fillStyle = "#1d1630";
        g.fillRect(x - 4, y - 11, 9, 12);
        g.fillStyle = ahead ? "#566080" : "#98a5b0";
        g.fillRect(x - 3, y - 8, 7, 8);
        g.fillRect(x - 3, y - 10, 2, 2);
        g.fillRect(x, y - 10, 1, 2);
        g.fillRect(x + 2, y - 10, 2, 2);
        g.fillStyle = ahead ? "#3d4568" : "#566080";
        g.fillRect(x + 1, y - 8, 3, 8);
        g.fillStyle = "#1d1630";
        g.fillRect(x - 1, y - 4, 2, 4);
        if (!ahead) {
          const gold = item.state === "defeated";
          const wave = ((T * 3 + i) | 0) % 2;
          g.fillStyle = "#1d1630";
          g.fillRect(x, y - 16, 1, 6);
          g.fillStyle = gold ? "#f8b24a" : "#e2685a";
          g.fillRect(x + 1, y - 16, 4 - wave, 3);
          g.fillRect(x + 1, y - 15 - wave, 5, 1 + wave);
          if (!gold) glow(g, x, y - 8, 22, 0.35 + 0.15 * Math.sin(T * 4));
        }
        return;
      }
      const level = item.level;
      g.fillStyle = "#1d1630";
      if (level < MASTERED_LEVEL) {
        // A lantern: unlit when new, lit once the topic is started.
        g.fillRect(x, y - 5, 1, 6);
        g.fillRect(x - 2, y - 9, 5, 5);
        g.fillStyle = TIER[level];
        g.fillRect(x - 1, y - 8, 3, 3);
        if (level === 1) glow(g, x, y - 7, 18, 0.7 + 0.15 * Math.sin(T * 5 + i));
      } else {
        // A flag in the colour of the mastery level.
        g.fillRect(x - 1, y - 11, 3, 12);
        g.fillRect(x + 1, y - 12, 7, 7);
        g.fillStyle = "#c5d2e2";
        g.fillRect(x, y - 10, 1, 10);
        g.fillStyle = TIER[level];
        g.fillRect(x + 1, y - 11, 6, 5);
        g.fillStyle = TIER_DARK[level];
        g.fillRect(x + 1, y - 8, 6, 2);
        if (level === 5 && ((T * 2) | 0) % 2) {
          g.fillStyle = "#fff6dc";
          g.fillRect(x + 5, y - 13, 1, 3);
          g.fillRect(x + 4, y - 12, 3, 1);
        }
      }
    });

    if (nextIndex >= 0) {
      const x = xOf(nextIndex) + (rtl ? 6 : -6);
      const y = pathY(x) + 3;
      const bob = ((T * 2) | 0) % 2;
      g.save();
      if (rtl) {
        g.translate(x * 2, 0);
        g.scale(-1, 1);
      }
      g.drawImage(art.walk0, x - 6, y - 12 - bob);
      g.restore();
    }
  }

  function drawFlame(T: number) {
    const g = flame?.getContext("2d");
    if (!g) return;
    g.clearRect(0, 0, 26, 30);
    g.imageSmoothingEnabled = false;
    campfire(g, 0, 30, T, data.fire === 0 ? 0 : 2);
  }

  // ------------------------------------------------------------------- loop

  // Only canvases on screen are redrawn.
  const visible = new Set<Element>();
  const watched = [scene, flame, ...strips.map((strip) => strip.canvas)].filter((c) => c !== null);
  /** Draws the canvases on screen; `all` also draws the ones that are not (sizing a canvas clears it). */
  const redraw = (all = false) => {
    if (!art) return;
    if (scene && (all || visible.has(scene))) drawScene(clock);
    if (flame && (all || visible.has(flame))) drawFlame(clock);
    for (const strip of strips) if (all || visible.has(strip.canvas)) drawStrip(strip.canvas, strip.data, clock);
  };
  // A resize that changes none of the measured sizes does nothing: phones fire
  // one every time the address bar slides away.
  let measured = "";
  const resize = () => {
    const sizes = [
      sceneBox?.clientWidth,
      sceneBox?.clientHeight,
      me?.offsetWidth,
      caps.exam?.offsetWidth,
      caps.climb?.offsetWidth,
      ...strips.map((strip) => strip.canvas.parentElement?.clientWidth),
    ].join();
    if (sizes === measured) return;
    measured = sizes;
    layout();
    for (const strip of strips) sizeStrip(strip.canvas);
    redraw(true);
  };
  let resizeQueued = false;
  const queueResize = () => {
    if (resizeQueued) return;
    resizeQueued = true;
    scope.frame(() => {
      resizeQueued = false;
      resize();
    });
  };

  // The loop also runs under reduced motion: flames, twinkles and flags are
  // small in-place loops, which the gentle setting keeps. It stops while no
  // canvas is on screen.
  let running = false;
  let started = 0;
  let last = 0;
  const tick = (now: number) => {
    if (visible.size === 0) {
      running = false;
      return;
    }
    scope.frame(tick);
    if (now - last < FRAME_MS) return;
    last = now;
    clock = (now - started) / 1000;
    redraw();
  };
  const run = () => {
    if (running) return;
    running = true;
    started ||= performance.now();
    scope.frame(tick);
  };

  void loadArt().then((loaded) => {
    if (scope.stopped) return;
    art = loaded;
    for (const canvas of watched) {
      scope.watch(canvas, (entry) => {
        if (entry.isIntersecting) {
          visible.add(canvas);
          run();
        } else {
          visible.delete(canvas);
        }
      });
    }
    resize();
    scope.on(window, "resize", queueResize, { passive: true });
    // The identity panel's width depends on the web font, and the camp is placed beside it.
    void document.fonts?.ready.then(() => !scope.stopped && resize());
    root.dataset.ready = "1";
  });

  return teardown;
}
