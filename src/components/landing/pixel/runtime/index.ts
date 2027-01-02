// Entry point of the Pixel arcade homepage runtime. The page itself is static
// markup; this starts its interactive parts (canvas scenes, the boss fight,
// the ranks slider and so on) and returns a function that stops all of them.

import { createStage, loadArt } from "./art";
import { mountCamps } from "./camps";
import { mountDuel } from "./duel";
import { mountForge } from "./forge";
import { mountHero } from "./hero";
import { mountNav, mountReveal } from "./nav";
import { mountNight } from "./night";
import { mountRanks } from "./ranks";
import { createScope } from "./scope";
import { mountTabs } from "./tabs";
import { createWallet, mountWalletDisplay } from "./wallet";
import { mountWorld } from "./world";

export interface PixelHomeOptions {
  /** Where the artwork is served from, with a trailing slash. */
  assets?: string;
}

/** One broken section must not take the rest of the page down with it. */
function attempt(name: string, run: () => void) {
  try {
    run();
  } catch (error) {
    console.error(`Pixel homepage: ${name} failed to start`, error);
  }
}

/**
 * Starts the homepage inside `root` and returns its teardown. After teardown
 * nothing keeps running and the markup is back to its resting state, so
 * mounting again on the same elements is safe.
 */
export function mountPixelHome(root: HTMLElement, options: PixelHomeOptions = {}): () => void {
  const { scope, teardown } = createScope(root, options.assets ?? "/home/");
  const wallet = createWallet();
  let duel: ReturnType<typeof mountDuel> | undefined;
  let camps: ReturnType<typeof mountCamps> | undefined;

  // Everything that works without artwork starts right away.
  attempt("navigation", () => mountNav(scope));
  attempt("reveal on scroll", () => mountReveal(scope));
  attempt("ranks", () => mountWalletDisplay(scope, wallet, mountRanks(scope, wallet)));
  attempt("boss fight", () => {
    duel = mountDuel(scope, wallet);
  });
  attempt("review camps", () => {
    camps = mountCamps(scope);
  });
  attempt("screenshot tabs", () => mountTabs(scope));
  attempt("lecture to quest", () => mountForge(scope, wallet));

  // The canvas scenes wait for their sprites.
  void loadArt(scope).then((art) => {
    if (scope.stopped) return;
    const stage = createStage(scope, art);
    attempt("hero scene", () => mountHero(scope, stage));
    attempt("world map", () => mountWorld(scope, stage));
    attempt("boss canvas", () => duel?.attachFoe(stage));
    attempt("camp canvases", () => camps?.attachCanvases(stage));
    attempt("night scene", () => mountNight(scope, stage));
    root.dataset.ready = "1";
    scope.cleanup(() => delete root.dataset.ready);
  });

  return teardown;
}
