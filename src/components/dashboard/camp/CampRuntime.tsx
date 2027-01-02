"use client";

import { useEffect, useRef } from "react";
import type { CampSceneData } from "./runtime";

/**
 * Starts the camp's canvases (scene, streak flame, trail strips) once the
 * server-rendered dashboard is on screen. Renders only a marker element: the
 * runtime draws into canvases that are already in the page, and is loaded as
 * its own chunk so it never blocks first paint.
 */
export default function CampRuntime({ fire, freezes, lit, exam, questDone }: CampSceneData) {
  const marker = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const root = marker.current?.closest<HTMLElement>(".pxa-page");
    if (!root) return;

    // The import can resolve after this effect was cleaned up (a fast
    // navigation, or React StrictMode running effects twice in development).
    let cancelled = false;
    let teardown: (() => void) | undefined;

    import("./runtime")
      .then(({ mountCamp }) => {
        if (!cancelled) teardown = mountCamp(root, { fire, freezes, lit, exam, questDone });
      })
      .catch((error: unknown) => {
        // The page still reads and every link still works without the drawings.
        console.error("Camp scene failed to start", error);
      });

    return () => {
      cancelled = true;
      teardown?.();
    };
  }, [fire, freezes, lit, exam, questDone]);

  return <span ref={marker} hidden />;
}
