import { beforeEach, describe, expect, it, vi } from "vitest";

const create = vi.hoisted(() => vi.fn());
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    messages = { create };
  },
}));

import { generateScrollInsight } from "./generate-scroll";

const topic = { topicTitle: "אוטומטים", summary: "", keyConcepts: [], courseTitle: "Automata" };

describe("generateScrollInsight", () => {
  beforeEach(() => create.mockReset());

  it("returns the finished text", async () => {
    create.mockResolvedValue({ stop_reason: "end_turn", content: [{ type: "text", text: " תובנה שלמה. " }] });
    await expect(generateScrollInsight(topic)).resolves.toBe("תובנה שלמה.");
  });

  it("refuses text that was cut off, so it is never saved", async () => {
    create.mockResolvedValue({ stop_reason: "max_tokens", content: [{ type: "text", text: "כל השפ" }] });
    await expect(generateScrollInsight(topic)).rejects.toThrow("cut off");
  });
});
