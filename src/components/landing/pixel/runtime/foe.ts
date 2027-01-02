// The boss on its canvas: it bobs, its eyes glow, papers drift past, and it
// shakes and flashes when a correct answer lands.

import { type Stage, glow, seeded } from "./art";
import { context2d } from "./dom";
import type { Scope } from "./scope";

/** What the fight tells the canvas. The duel owns and updates it. */
export interface FightView {
  /** The boss was beaten: it slumps and its eyes go dark. */
  defeated: boolean;
  /** Clock time of the last hit. */
  hitAt: number;
}

const SPRITE_WIDTH = 256;
const SHAKE_SECONDS = 0.5;
const FLASH_SECONDS = 0.17;

/** Starts the boss canvas. Returns a function that redraws it right away. */
export function mountFoe(scope: Scope, stage: Stage, fight: FightView): () => void {
  const canvas = scope.byId<HTMLCanvasElement>("foe");
  const arena = scope.byId("arena");
  const g = context2d(canvas);
  const { art } = stage;
  const random = seeded(9);
  const papers = Array.from({ length: 14 }, () => ({
    x: random(),
    y: random(),
    size: 0.3 + random() * 0.7,
    phase: random() * 6,
  }));
  let W = 0;
  let H = 0;

  const size = () => {
    const k = Math.max(2, Math.ceil(arena.clientWidth / SPRITE_WIDTH));
    W = Math.ceil(arena.clientWidth / k);
    H = Math.ceil(arena.clientHeight / k);
    canvas.width = W;
    canvas.height = H;
    canvas.style.width = `${W * k}px`;
    canvas.style.height = `${H * k}px`;
  };

  const draw = (seconds: number) => {
    const T = seconds;
    const sinceHit = seconds - fight.hitAt;
    const hit = sinceHit >= 0 && sinceHit < SHAKE_SECONDS;
    // Under reduced motion a hit still makes the eyes flare, without the shake and the flash.
    const jolt = hit && !scope.calm;
    const shake = jolt ? (((sinceHit * 24) | 0) % 2 ? 3 : -3) : 0;
    const bob = fight.defeated ? 6 : ((T * 1.2) | 0) % 2;
    const x = ((W - SPRITE_WIDTH) >> 1) + shake;
    const y = Math.round(H * 0.46 - 70) + bob;

    g.imageSmoothingEnabled = false;
    g.fillStyle = "#120d24";
    g.fillRect(0, 0, W, H);
    g.drawImage(art.boss, x, y);

    if (!fight.defeated) {
      const alpha = 0.3 + 0.22 * Math.sin(T * 3) + (hit ? 0.4 : 0);
      glow(g, art, x + 128, y + 68, 30, alpha);
      glow(g, art, x + 147, y + 68, 30, alpha);
    }

    for (const paper of papers) {
      const py = (((paper.y + T * 0.05 * paper.size) % 1) * H) | 0;
      const px = (paper.x * W + Math.sin(T * 0.8 + paper.phase) * 6) | 0;
      g.fillStyle = paper.size > 0.7 ? "#fff6dc" : "#c5d2e2";
      g.globalAlpha = 0.5;
      g.fillRect(px, py, 2, paper.size > 0.6 ? 3 : 2);
      g.globalAlpha = 1;
    }

    if (jolt && sinceHit < FLASH_SECONDS) {
      g.fillStyle = "#fff6dc";
      g.globalAlpha = 0.75;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  };

  size();
  scope.on(window, "resize", () => {
    size();
    draw(stage.clock);
  });
  stage.add(canvas, draw);
  return () => draw(stage.clock);
}
