"use client";

import { useEffect } from "react";

// Starts the homepage's interactive parts once the static page is on screen.
// Renders nothing: the runtime works on the markup that PixelHome already
// rendered, and is loaded as its own chunk so it never blocks first paint.
export default function PixelHomeRuntime() {
  useEffect(() => {
    const root = document.getElementById("pxh");
    if (!root) return;

    // The import can resolve after this effect was cleaned up (a fast
    // navigation, or React StrictMode running effects twice in development).
    let cancelled = false;
    let teardown: (() => void) | undefined;

    import("./runtime")
      .then(({ mountPixelHome }) => {
        if (!cancelled) teardown = mountPixelHome(root);
      })
      .catch((error: unknown) => {
        // The page still reads and links still work without the runtime.
        console.error("Homepage runtime failed to start", error);
      });

    return () => {
      cancelled = true;
      teardown?.();
      teardown = undefined;
    };
  }, []);

  return null;
}
