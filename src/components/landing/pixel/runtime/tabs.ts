// The screenshot tabs in "the real app" section: one panel at a time, with the
// arrow keys, Home and End moving between tabs.

import { whenSeen } from "./dom";
import type { Scope } from "./scope";

const KEY_STEP: Record<string, number> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

export function mountTabs(scope: Scope) {
  const box = scope.byId("shots");
  const tabs = scope.all('[role="tab"]', box);
  const panels = scope.all(".shot", box);

  const select = (index: number, moveFocus: boolean) => {
    tabs.forEach((tab, i) => {
      tab.setAttribute("aria-selected", String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
    });
    panels.forEach((panel, i) => {
      panel.hidden = i !== index;
    });
    if (moveFocus) tabs[index].focus();
  };

  tabs.forEach((tab, i) => {
    scope.on(tab, "click", () => select(i, false));
    scope.on<KeyboardEvent>(tab, "keydown", (event) => {
      const step = KEY_STEP[event.key];
      if (step) {
        event.preventDefault();
        select((i + step + tabs.length) % tabs.length, true);
      } else if (event.key === "Home" || event.key === "End") {
        event.preventDefault();
        select(event.key === "Home" ? 0 : tabs.length - 1, true);
      }
    });
  });
  select(0, false);

  // The hidden panels' screenshots start loading as the section comes near,
  // so switching tabs never shows an empty frame.
  whenSeen(
    scope,
    box,
    () => {
      for (const image of scope.all<HTMLImageElement>("img", box)) image.loading = "eager";
    },
    0.05,
  );
}
