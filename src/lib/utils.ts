import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/**
 * Hebrew/Arabic detection for dir="rtl" decisions. The same Unicode-range
 * test is inlined across many engines/pages — new code should call this
 * instead of re-typing the regex (copies have already drifted once).
 */
export function isRTLText(text: string | null | undefined): boolean {
  return /[֐-׿؀-ۿ]/.test(text || "");
}

/**
 * `dir` for a piece of course text (title, summary, concept, AI list item).
 * A Hebrew line can start with a Latin term ("DFA הוא…"), so its direction
 * must not be guessed from the first letter. English text returns undefined
 * and follows the page rule in `globals.css`.
 */
export function contentDir(text: string | null | undefined): "rtl" | undefined {
  return isRTLText(text) ? "rtl" : undefined;
}

/**
 * Answer feedback can open in English and go on in Hebrew ("The correct answer
 * was: ..."). Unicode isolates keep that opening in one readable piece when the
 * line runs right to left. They are invisible and nothing is stored.
 */
export function isolateEnglishLeadIn(text: string): string {
  if (!isRTLText(text)) return text;
  return text.replace(/^[A-Za-z][A-Za-z' ]{2,}[:!.?](?=\s)/, "\u2066$&\u2069");
}
