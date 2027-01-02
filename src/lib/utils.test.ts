import { describe, expect, it } from "vitest";
import { contentDir, isolateEnglishLeadIn } from "./utils";

describe("contentDir", () => {
  it("marks Hebrew text right to left even when it starts with a Latin term", () => {
    expect(contentDir("DFA הוא אוטומט")).toBe("rtl");
  });
  it("leaves English and empty text to the page rule", () => {
    expect(contentDir("Regular languages")).toBeUndefined();
    expect(contentDir(null)).toBeUndefined();
  });
});

describe("isolateEnglishLeadIn", () => {
  it("isolates an English opening before Hebrew", () => {
    expect(isolateEnglishLeadIn('The correct answer was: "B. ארבעה". הסבר')).toBe(
      '\u2066The correct answer was:\u2069 "B. ארבעה". הסבר',
    );
    expect(isolateEnglishLeadIn("Correct! הסבר")).toBe("\u2066Correct!\u2069 הסבר");
  });
  it("does not change English-only text or Hebrew that starts with a term", () => {
    expect(isolateEnglishLeadIn("Correct! Well done.")).toBe("Correct! Well done.");
    expect(isolateEnglishLeadIn("B. ארבעה")).toBe("B. ארבעה");
    expect(isolateEnglishLeadIn("DFA הוא אוטומט. נכון")).toBe("DFA הוא אוטומט. נכון");
  });
});
