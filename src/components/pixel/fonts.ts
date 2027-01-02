import { Atkinson_Hyperlegible, Jersey_15, Rubik } from "next/font/google";

// The Pixel arcade look's fonts, shared by the public homepage and the
// signed-in pages. Put `pixelFontVars` on the element that sets the look
// (`.pxh` or the dashboard shell); the stylesheets read the variables.

/** Headings, numbers, labels and buttons. Latin only. */
export const jersey = Jersey_15({
  weight: "400",
  subsets: ["latin"],
  variable: "--font-jersey",
  display: "swap",
});

/** Body copy. */
export const atkinson = Atkinson_Hyperlegible({
  weight: ["400", "700"],
  subsets: ["latin"],
  variable: "--font-atkinson",
  display: "swap",
});

/**
 * Hebrew course titles: the two fonts above have no Hebrew letters. Not
 * preloaded, so a student with English courses never downloads it.
 */
export const rubik = Rubik({
  subsets: ["hebrew"],
  variable: "--font-rubik",
  display: "swap",
  preload: false,
});

export const pixelFontVars = `${jersey.variable} ${atkinson.variable}`;
export const pixelAppFontVars = `${pixelFontVars} ${rubik.variable}`;
