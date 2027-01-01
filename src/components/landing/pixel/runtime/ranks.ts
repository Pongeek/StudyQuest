// The ranks section: a level slider from 1 to the top rank, six rank ticks
// built from the app's own tiers, and a crest that changes with the rank.

import { formatNumber, make, replayClass, tween, whenSeen } from "./dom";
import { RANKS, TOP_LEVEL, rankIndex, xpForLevel } from "./rules";
import type { Scope } from "./scope";
import type { Wallet } from "./wallet";

export interface Ranks {
  /** Moves the slider to the visitor's own level, and stops the intro run for good. */
  showOwnLevel(level: number): void;
}

/** How long the move to a clicked rank takes. */
const JUMP_MS = 500;
/** The intro run from level 1 to the second rank, once the crest is in view. */
const INTRO_MS = 1400;
const INTRO_DELAY_MS = 400;
/** Screen readers skip the rank text while the wallet moves the slider by itself. */
const QUIET_MS = 600;

export function mountRanks(scope: Scope, wallet: Wallet): Ranks {
  const slider = scope.byId<HTMLInputElement>("lv");
  const crest = scope.byId("crest");
  const crestImage = scope.byId<HTMLImageElement>("crestImg");
  const levelText = scope.byId("rkLv");
  const nameText = scope.byId("rkName");
  const xpText = scope.byId("rkXp");
  const info = xpText.parentElement ?? xpText;
  const ticksBox = scope.byId("ticks");
  const lastRank = RANKS.length - 1;
  let shownRank = -1;
  let touched = false;

  const ticks = RANKS.map((rank, i) => {
    const button = make(
      "button",
      {
        attrs: {
          type: "button",
          "data-l": String(rank.level),
          "aria-label": `${rank.title}, level ${rank.level}`,
        },
      },
      make("img", {
        attrs: {
          src: `${scope.assets}crest${i}.png`,
          width: "72",
          height: "72",
          loading: "lazy",
          alt: "",
        },
      }),
      make("b", { text: rank.title }),
      make("span", { text: `Level ${rank.level}` }),
    );
    return { button, item: make("li", {}, button), level: rank.level };
  });
  ticksBox.replaceChildren(...ticks.map((tick) => tick.item));
  scope.cleanup(() => ticksBox.replaceChildren());

  const describe = (level: number, rank: number): string => {
    const xp = xpForLevel(level);
    if (rank === lastRank) return `${formatNumber(xp)} XP of real studying. The top rank.`;
    const next = RANKS[rank + 1];
    const own = wallet.total;
    if (own > 0 && level === wallet.level) {
      return `You are here with ${formatNumber(own)} XP. ${formatNumber(xpForLevel(next.level) - own)} more to reach ${next.title}.`;
    }
    return `${formatNumber(xp)} XP earned. ${formatNumber(xpForLevel(next.level) - xp)} more to reach ${next.title}.`;
  };

  const setLevel = (value: number) => {
    const level = Math.round(value);
    const rank = rankIndex(level);
    slider.value = String(level);
    slider.style.setProperty("--p", String((level - 1) / (TOP_LEVEL - 1)));
    slider.setAttribute("aria-valuetext", `Level ${level}, ${RANKS[rank].title}`);
    levelText.textContent = `Level ${level}`;
    xpText.textContent = describe(level, rank);
    ticks.forEach((tick, i) => tick.item.classList.toggle("got", i <= rank));
    if (rank === shownRank) return;
    shownRank = rank;
    nameText.textContent = RANKS[rank].title;
    crestImage.src = `${scope.assets}crest${rank}.png`;
    if (!scope.calm) replayClass(crest, "swap");
  };

  scope.on(slider, "input", () => {
    touched = true;
    setLevel(Number(slider.value));
  });
  for (const tick of ticks) {
    scope.on(tick.button, "click", () => {
      touched = true;
      const from = Number(slider.value);
      tween(scope, JUMP_MS, (k) => setLevel(from + (tick.level - from) * k));
    });
  }

  setLevel(1);

  if (!scope.calm) {
    const introSpan = RANKS[1].level - 1;
    whenSeen(
      scope,
      crest,
      () => {
        scope.later(() => {
          if (touched) return;
          tween(scope, INTRO_MS, (k) => {
            if (!touched) setLevel(1 + introSpan * k);
          });
        }, INTRO_DELAY_MS);
      },
      0.6,
    );
  }

  scope.cleanup(() => {
    info.setAttribute("aria-live", "polite");
    crest.classList.remove("swap");
  });

  return {
    showOwnLevel(level) {
      touched = true;
      info.setAttribute("aria-live", "off");
      setLevel(level);
      scope.later(() => info.setAttribute("aria-live", "polite"), QUIET_MS);
    },
  };
}
