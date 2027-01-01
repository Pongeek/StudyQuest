// The demo wallet: the XP a visitor earned on this page, kept for the browser
// session, and the places that show it (the nav chip, every [data-bank] number
// and the "You" marker on the ranks slider). Only answered questions pay in.

import { BOSS_QUESTIONS } from "./data/questions";
import { formatNumber, replayClass } from "./dom";
import type { Ranks } from "./ranks";
import { PRACTICE_XP, TOP_LEVEL, bossResult, levelProgress, rankIndex } from "./rules";
import type { Scope } from "./scope";

const STORAGE_KEY = "sq-home-xp";

/** One-off rewards outside the boss fight, and what each pays. */
const EXTRAS = { forge: PRACTICE_XP } as const;
export type ExtraSource = keyof typeof EXTRAS;

/** Every total a boss fight can pay, used to reject a tampered stored value. */
const BOSS_TOTALS = Array.from(
  { length: BOSS_QUESTIONS.length + 1 },
  (_, hits) => bossResult(hits, BOSS_QUESTIONS.length).total,
);

export interface Wallet {
  readonly total: number;
  readonly level: number;
  /** Banks the best boss fight: a rematch never stacks, and a worse one takes nothing away. */
  setBoss(xp: number): void;
  /** Pays a one-off reward. Returns false when that reward was already paid. */
  credit(source: ExtraSource): boolean;
  /** Called after every change. */
  subscribe(listener: () => void): void;
}

interface Stored {
  boss: number;
  extra: Partial<Record<ExtraSource, number>>;
}

function isExtraSource(key: string): key is ExtraSource {
  return key in EXTRAS;
}

/** Reads the stored wallet, keeping only values this page could have paid. */
function restore(): Stored {
  const state: Stored = { boss: 0, extra: {} };
  try {
    const saved: unknown = JSON.parse(window.sessionStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof saved !== "object" || saved === null) return state;
    const { boss, extra } = saved as { boss?: unknown; extra?: unknown };
    if (typeof boss === "number" && BOSS_TOTALS.includes(boss)) state.boss = boss;
    if (typeof extra === "object" && extra !== null) {
      for (const [source, amount] of Object.entries(extra)) {
        if (isExtraSource(source) && amount === EXTRAS[source]) state.extra[source] = amount;
      }
    }
  } catch {
    // Storage can be blocked (private mode, embedded pages). The wallet then lasts until reload.
  }
  return state;
}

export function createWallet(): Wallet {
  const state = restore();
  const listeners: Array<() => void> = [];

  const total = () =>
    state.boss + Object.values(state.extra).reduce((sum, amount) => sum + amount, 0);

  const changed = () => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // See restore(): without storage the wallet still works for this visit.
    }
    for (const listener of listeners) listener();
  };

  return {
    get total() {
      return total();
    },
    get level() {
      return levelProgress(total()).level;
    },
    setBoss(xp) {
      if (xp <= state.boss) return;
      state.boss = xp;
      changed();
    },
    credit(source) {
      if (state.extra[source]) return false;
      state.extra[source] = EXTRAS[source];
      changed();
      return true;
    },
    subscribe(listener) {
      listeners.push(listener);
    },
  };
}

/** Keeps the nav chip, the [data-bank] numbers and the ranks section in step with the wallet. */
export function mountWalletDisplay(scope: Scope, wallet: Wallet, ranks: Ranks) {
  const chip = scope.byId("chip");
  const chipCrest = scope.byId<HTMLImageElement>("chipCrest");
  const chipLevel = scope.byId("chipLv");
  const chipFill = scope.byId("chipFill");
  const you = scope.byId("you");
  let shown = -1;

  const sync = (quiet: boolean) => {
    const total = wallet.total;
    const hasXp = total > 0;
    scope.root.classList.toggle("has-xp", hasXp);
    chip.hidden = !hasXp;
    for (const element of scope.all("[data-bank]")) element.textContent = formatNumber(total);
    if (!hasXp || total === shown) return;
    shown = total;

    const { level, floor, ceiling } = levelProgress(total);
    const percent = Math.round(((total - floor) / (ceiling - floor)) * 100);
    chip.setAttribute(
      "aria-label",
      `You have ${formatNumber(total)} XP, level ${level}. See your rank`,
    );
    chipCrest.src = `${scope.assets}crest${rankIndex(level)}.png`;
    chipLevel.textContent = `Level ${level}`;
    chipFill.style.width = `${Math.max(8, percent)}%`;

    you.hidden = false;
    you.style.setProperty("--u", String((level - 1) / (TOP_LEVEL - 1)));
    ranks.showOwnLevel(level);

    if (!quiet && !scope.calm) replayClass(chip, "pop");
  };

  wallet.subscribe(() => {
    if (!scope.stopped) sync(false);
  });
  sync(true);

  scope.cleanup(() => {
    scope.root.classList.remove("has-xp");
    chip.hidden = true;
    chip.classList.remove("pop");
    you.hidden = true;
  });
}
