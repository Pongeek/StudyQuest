import { describe, it, expect } from "vitest";
import { laterDay, previousDay, studyDayIn } from "./study-day";

describe("studyDayIn", () => {
  const lateEvening = new Date("2026-06-10T22:30:00Z");
  it("uses the student's calendar day", () => {
    expect(studyDayIn("Asia/Jerusalem", lateEvening)).toBe("2026-06-11");
    expect(studyDayIn("America/New_York", lateEvening)).toBe("2026-06-10");
  });
  it("falls back to UTC for a missing or invalid zone", () => {
    expect(studyDayIn(undefined, lateEvening)).toBe("2026-06-10");
    expect(studyDayIn("Not/AZone", lateEvening)).toBe("2026-06-10");
  });
});

describe("day helpers", () => {
  it("steps back across months and daylight-saving changes", () => {
    expect(previousDay("2026-03-01")).toBe("2026-02-28");
    expect(previousDay("2026-03-28")).toBe("2026-03-27");
  });
  it("never moves the last study day backwards", () => {
    expect(laterDay("2026-06-11", "2026-06-10")).toBe("2026-06-11");
    expect(laterDay(null, "2026-06-10")).toBe("2026-06-10");
  });
});
