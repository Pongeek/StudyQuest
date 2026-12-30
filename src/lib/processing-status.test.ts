import { describe, it, expect } from "vitest";
import { effectiveStatus } from "./processing-status";

const now = Date.parse("2026-01-01T12:00:00Z");
describe("effectiveStatus", () => {
  it("keeps a recent upload processing", () => {
    expect(effectiveStatus("processing", "2026-01-01T11:55:00Z", now)).toBe("processing");
  });
  it("reports an interrupted upload as failed", () => {
    expect(effectiveStatus("processing", "2026-01-01T11:40:00Z", now)).toBe("error");
  });
  it("never changes a finished row", () => {
    expect(effectiveStatus("ready", "2020-01-01T00:00:00Z", now)).toBe("ready");
  });
});
