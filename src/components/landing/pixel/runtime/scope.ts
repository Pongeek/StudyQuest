// One mount of the homepage runtime: lookups scoped to the page root, plus a
// register of everything that has to stop at teardown (listeners, timers,
// animation frames, observers). Every module takes a Scope instead of reaching
// for `document`, so mounting, tearing down and mounting again is safe.

export interface Scope {
  /** The page root. State classes (`js`, `has-xp`) and `data-ready` live here. */
  readonly root: HTMLElement;
  /** Aborted at teardown. */
  readonly signal: AbortSignal;
  /**
   * The visitor's device asks for reduced motion. The page then keeps its
   * gentle animations (fades, counters, small in-place loops) and drops the
   * big movement: parallax, travel, shakes, flashes and smooth scrolling.
   */
  readonly calm: boolean;
  /** A mouse-like pointer that can hover. */
  readonly fine: boolean;
  /** Base path of the artwork, with a trailing slash. */
  readonly assets: string;
  /** True once teardown has run. */
  readonly stopped: boolean;

  /** The element with this id inside the root. Throws when it is missing. */
  byId<T extends HTMLElement = HTMLElement>(id: string): T;
  /** Every match inside the root, or inside `within`. */
  all<T extends Element = HTMLElement>(selector: string, within?: ParentNode): T[];
  /** addEventListener that is removed at teardown. */
  on<E extends Event = Event>(
    target: EventTarget,
    type: string,
    handler: (event: E) => void,
    options?: AddEventListenerOptions,
  ): void;
  /** setTimeout that is cleared at teardown. Returns a cancel function. */
  later(run: () => void, ms: number): () => void;
  /** requestAnimationFrame that is cancelled at teardown. */
  frame(run: (now: number) => void): void;
  /** IntersectionObserver that is disconnected at teardown. */
  watch(
    element: Element,
    onChange: (entry: IntersectionObserverEntry, observer: IntersectionObserver) => void,
    init?: IntersectionObserverInit,
  ): void;
  /** Runs at teardown, last registered first. */
  cleanup(run: () => void): void;
}

export interface ScopeHandle {
  scope: Scope;
  teardown: () => void;
}

export function createScope(root: HTMLElement, assets: string): ScopeHandle {
  const controller = new AbortController();
  const timers = new Set<number>();
  const frames = new Set<number>();
  const observers = new Set<IntersectionObserver>();
  const cleanups: Array<() => void> = [];
  let stopped = false;

  const scope: Scope = {
    root,
    signal: controller.signal,
    calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    fine: window.matchMedia("(hover: hover) and (pointer: fine)").matches,
    assets,
    get stopped() {
      return stopped;
    },

    byId<T extends HTMLElement = HTMLElement>(id: string): T {
      const found = root.querySelector<T>(`#${id}`);
      if (!found) throw new Error(`Pixel homepage: #${id} is missing from the page`);
      return found;
    },

    all<T extends Element = HTMLElement>(selector: string, within: ParentNode = root): T[] {
      return Array.from(within.querySelectorAll<T>(selector));
    },

    on<E extends Event = Event>(
      target: EventTarget,
      type: string,
      handler: (event: E) => void,
      options?: AddEventListenerOptions,
    ) {
      target.addEventListener(type, handler as EventListener, {
        ...options,
        signal: controller.signal,
      });
    },

    later(run, ms) {
      if (stopped) return () => {};
      const id = window.setTimeout(() => {
        timers.delete(id);
        run();
      }, ms);
      timers.add(id);
      return () => {
        window.clearTimeout(id);
        timers.delete(id);
      };
    },

    frame(run) {
      if (stopped) return;
      const id = window.requestAnimationFrame((now) => {
        frames.delete(id);
        if (!stopped) run(now);
      });
      frames.add(id);
    },

    watch(element, onChange, init) {
      if (stopped) return;
      const observer = new IntersectionObserver((entries) => {
        if (stopped) return;
        // Entries arrive oldest first; the newest one is the current state.
        onChange(entries[entries.length - 1], observer);
      }, init);
      observer.observe(element);
      observers.add(observer);
    },

    cleanup(run) {
      cleanups.push(run);
    },
  };

  const teardown = () => {
    if (stopped) return;
    stopped = true;
    controller.abort();
    timers.forEach((id) => window.clearTimeout(id));
    frames.forEach((id) => window.cancelAnimationFrame(id));
    observers.forEach((observer) => observer.disconnect());
    timers.clear();
    frames.clear();
    observers.clear();
    for (const run of cleanups.reverse()) run();
  };

  return { scope, teardown };
}
