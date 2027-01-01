// Small helpers shared by the homepage modules: number formatting, easing,
// "run once when seen" and scrolling something into view.

import type { Scope } from "./scope";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

/** 1234 becomes "1,234". Fixed locale, so the server and the browser agree. */
export const formatNumber = (value: number) => value.toLocaleString("en-US");

/** Scrolls an element into view, without animation under reduced motion. */
export function reveal(scope: Scope, element: Element, block: ScrollLogicalPosition) {
  element.scrollIntoView({ block, behavior: scope.calm ? "auto" : "smooth" });
}

/**
 * Eases from 0 to 1 over `ms` (cubic ease-out), calling `step` each frame.
 * Under reduced motion it jumps straight to the end.
 */
export function tween(scope: Scope, ms: number, step: (k: number) => void, done?: () => void) {
  if (scope.calm) {
    step(1);
    done?.();
    return;
  }
  const start = performance.now();
  const tick = (now: number) => {
    const k = clamp((now - start) / ms, 0, 1);
    step(1 - Math.pow(1 - k, 3));
    if (k < 1) scope.frame(tick);
    else done?.();
  };
  scope.frame(tick);
}

/** Runs `run` the first time `element` is at least `threshold` visible. */
export function whenSeen(scope: Scope, element: Element, run: () => void, threshold = 0.35) {
  if (!("IntersectionObserver" in window)) {
    run();
    return;
  }
  scope.watch(
    element,
    (entry, observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      run();
    },
    { threshold },
  );
}

/** Restarts a one-shot CSS animation that is keyed on a class. */
export function replayClass(element: HTMLElement, className: string) {
  element.classList.remove(className);
  void element.offsetWidth; // flush styles so the animation starts over
  element.classList.add(className);
}

/** The 2D context of a canvas. Every browser that runs this page has one. */
export function context2d(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Pixel homepage: 2D canvas is not available");
  return context;
}

interface MakeOptions {
  className?: string;
  id?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** Creates an element. Children are appended in order; strings become text nodes. */
export function make<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: MakeOptions = {},
  ...children: Array<Node | string>
): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  if (options.className) element.className = options.className;
  if (options.id) element.id = options.id;
  if (options.text !== undefined) element.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {}))
    element.setAttribute(name, value);
  element.append(...children);
  return element;
}
