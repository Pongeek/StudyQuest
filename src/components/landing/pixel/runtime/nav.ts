// Page chrome: the navigation bar that appears after the hero, the reading
// progress line, the highlighted section link, and sections that fade in as
// they scroll into view.

import { clamp } from "./dom";
import type { Scope } from "./scope";

/** A section counts as current once its top is above this share of the screen. */
const CURRENT_LINE = 0.45;

export function mountNav(scope: Scope) {
  const nav = scope.byId("nav");
  const progress = scope.byId("prog");
  const lastSection = scope.byId("start");
  const links = scope.all<HTMLAnchorElement>(".nav nav a").flatMap((link) => {
    const id = link.hash.slice(1);
    const section = id ? scope.root.querySelector(`#${CSS.escape(id)}`) : null;
    return section ? [{ link, section }] : [];
  });

  const update = () => {
    const y = window.scrollY;
    const screen = window.innerHeight;
    const line = screen * CURRENT_LINE;
    nav.classList.toggle("on", y > screen * 0.7);
    const scrollable = document.documentElement.scrollHeight - screen;
    progress.style.transform = `scaleX(${clamp(y / scrollable, 0, 1)})`;

    let current = -1;
    links.forEach(({ section }, i) => {
      if (section.getBoundingClientRect().top < line) current = i;
    });
    // The closing section has no link of its own: nothing is highlighted there.
    if (lastSection.getBoundingClientRect().top < line) current = -1;
    links.forEach(({ link }, i) => {
      if (i === current) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    });
  };

  let queued = false;
  scope.on(
    window,
    "scroll",
    () => {
      if (queued) return;
      queued = true;
      scope.frame(() => {
        queued = false;
        update();
      });
    },
    { passive: true },
  );
  update();
}

/**
 * Blocks marked [data-rv] fade in the first time they scroll into view. The
 * styles only hide them once the root has the `js` class, so the page reads
 * normally when this code never runs.
 */
export function mountReveal(scope: Scope) {
  const blocks = scope.all("[data-rv]");
  const animate = "IntersectionObserver" in window && !scope.calm;

  // The page was already painted when this runs. Whatever the visitor can see
  // (or has scrolled past) stays as it is, so nothing blinks out and back in.
  for (const block of blocks) {
    if (!animate || block.getBoundingClientRect().top < window.innerHeight)
      block.classList.add("in");
  }
  scope.root.classList.add("js");
  scope.cleanup(() => scope.root.classList.remove("js"));
  if (!animate) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("in");
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
  );
  for (const block of blocks) if (!block.classList.contains("in")) observer.observe(block);
  scope.cleanup(() => observer.disconnect());
}
