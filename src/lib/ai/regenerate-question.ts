import Anthropic from "@anthropic-ai/sdk";
import { COACH_PERSONA_SYSTEM } from "@/lib/ai/coach-persona";
import type { GeneratedQuestion, OutputLanguage } from "@/lib/ai/generate-questions";
import { AI_MODEL } from "./model";

/**
 * Single-question regenerator. Called when a student taps "🔄 regenerate"
 * on a question that's ambiguous, hallucinated, or otherwise busted.
 *
 * Returns ONE replacement question of the same type and roughly the same
 * difficulty, covering the same concept but rephrased / re-angled.
 *
 * Uses Anthropic tool-use for schema-enforced output. Mirrors the full
 * generator's prompt vocabulary (LaTeX rules, language rule, Markdown
 * formatting) so the replacement renders identically in the engine.
 */
function buildLanguageRule(lang: OutputLanguage): string {
  if (lang === "en") {
    return "- CRITICAL LANGUAGE RULE: Write ALL output text (question, options, answer, explanation) in ENGLISH. This overrides any other language signal.";
  }
  if (lang === "he") {
    return "- CRITICAL LANGUAGE RULE: Write ALL output text (question, options, answer, explanation) in HEBREW. This overrides any other language signal.";
  }
  return "- IMPORTANT: All text MUST be in the SAME LANGUAGE as the topic summary and the rejected question.";
}

export async function regenerateQuestion(params: {
  topicTitle: string;
  topicSummary: string;
  keyConcepts: string[];
  episodeTitle: string;
  courseSubject: string;
  /** The question the student rejected. We reuse its type + difficulty +
   *  give Claude the original text so it knows what to rephrase / avoid. */
  oldQuestion: {
    type: "mcq" | "open";
    content: string;
    correct_answer: string;
    difficulty: number;
  };
  outputLanguage?: OutputLanguage;
}): Promise<GeneratedQuestion> {
  const {
    topicTitle,
    topicSummary,
    keyConcepts,
    episodeTitle,
    courseSubject,
    oldQuestion,
  } = params;
  const outputLanguage = params.outputLanguage ?? "auto";

  if (!process.env.CLAUDE_API_KEY) {
    throw new Error(
      "CLAUDE_API_KEY is not set. Add it to Vercel project env (Settings → Environment Variables) and redeploy."
    );
  }

  const client = new Anthropic({ apiKey: process.env.CLAUDE_API_KEY });

  // Stream + generous max_tokens because:
  //   - Tool-use output counts schema field names too (overhead).
  //   - Hebrew + LaTeX is token-dense — Hebrew letters are multi-byte and
  //     each LaTeX command (e.g. `\\Sigma`, `\\delta`) is several tokens.
  //   - The previous 2048 cap was truncating mid-tool-input on Hebrew
  //     theory questions (Claude wrote `content` but never reached
  //     `correct_answer` — schema-required field missing → throw).
  // Matches the budget used by the full generator in generate-questions.ts.
  const stream = client.messages.stream({
    model: AI_MODEL,
    max_tokens: 8192,
    // Loremaster persona for tone consistency across the AI surface.
    // Persona has no impact on the schema — it just keeps voice consistent
    // if any of the explanation text leaks into the UI.
    system: COACH_PERSONA_SYSTEM,
    tools: [
      {
        name: "save_replacement_question",
        description:
          "Save ONE replacement question for a topic. Must be the same type as the rejected question.",
        input_schema: {
          type: "object" as const,
          properties: {
            type: {
              type: "string",
              enum: ["mcq", "open"],
              description: "MUST match the rejected question's type.",
            },
            content: {
              type: "string",
              description:
                "Question text in Markdown. Math uses LaTeX in $...$ or $$...$$. Pseudocode in fenced code blocks.",
            },
            options: {
              type: "array",
              items: { type: "string" },
              description:
                "MCQ ONLY: 4 options each starting 'A. ', 'B. ', 'C. ', 'D. '. Omit for open.",
            },
            // Before correct_answer on purpose: fields are written in this
            // order, so the options are worked through before the key.
            explanation: {
              type: "string",
              description:
                "Markdown. MCQ: work through EVERY option and say why it is right or wrong, before you choose. Open: the grading rubric.",
            },
            correct_answer: {
              type: "string",
              description:
                "MCQ: exact text of the correct option (with letter prefix). Open: model answer.",
            },
            difficulty: {
              type: "integer",
              minimum: 1,
              maximum: 5,
              description: "Roughly match the rejected question's difficulty.",
            },
          },
          required: ["type", "content", "explanation", "correct_answer", "difficulty"],
        },
      },
    ],
    tool_choice: { type: "tool", name: "save_replacement_question" },
    messages: [
      {
        role: "user",
        content: `A student rejected the question below as ambiguous, hallucinated, or otherwise low-quality. Generate ONE replacement question on the same concept, of the SAME TYPE (${oldQuestion.type}) and roughly the same difficulty (${oldQuestion.difficulty}/5).

Course Subject: ${courseSubject}
Episode: ${episodeTitle}
Topic: ${topicTitle}
Summary: ${topicSummary}
Key Concepts: ${keyConcepts.join(", ")}

REJECTED QUESTION (do NOT just rephrase its surface text — produce a meaningfully different question on the same concept):
"""
${oldQuestion.content}
"""
Its current correct answer:
"""
${oldQuestion.correct_answer}
"""

Call save_replacement_question with the new question.

Critical rules:
- Same type as rejected (${oldQuestion.type}).
- Same concept — pull a different angle or example from the topic's key concepts.
- Concrete, unambiguous. Single defensible correct answer. If the rejected question was unclear about what is being asked, the replacement MUST make the ask explicit.
- For MCQ: 4 options, all starting "A.", "B.", "C.", "D.". correct_answer = the EXACT option text including the prefix. Distractors must be plausibly wrong, not obviously off-topic.
- Write only the finished version of the explanation and answer: no drafts, failed attempts or second thoughts.
- For open: require conceptual understanding/explanation — NOT a one-word factual recall.
${buildLanguageRule(outputLanguage)}

FORMATTING (the renderer is KaTeX + GFM Markdown — must preserve LaTeX exactly):
- Inline math: $...$ ; display math: $$...$$
- Greek letters, set-builder notation, quantifiers, subscripts/superscripts — keep them in LaTeX (\\Sigma, \\delta, \\forall, q_0, 2^n, |w|, L^*, \\cup, \\in, \\to).
- Pseudocode in fenced \`\`\` blocks, single identifiers in single backticks.
- Tables in GFM pipe syntax.
- Translate any Unicode math symbols (∈ → \\in, ∀ → \\forall, → → \\to) into LaTeX.

CALL the tool. No prose response.`,
      },
    ],
  });

  // Streaming returns the assembled message at the end. The tool_use input
  // is only complete after the stream finishes.
  const message = await stream.finalMessage();

  // Log stop_reason — if it's "max_tokens" the tool input was truncated and
  // we should bump the budget further. Surfaces in the dev log for next time.
  console.log(
    `[regenerate-question] stop_reason=${message.stop_reason}, ` +
    `output_tokens=${message.usage?.output_tokens ?? "?"}`
  );

  const toolUse = message.content.find(
    (b): b is Anthropic.Messages.ToolUseBlock => b.type === "tool_use"
  );
  if (!toolUse) {
    throw new Error(
      `Claude did not call save_replacement_question (stop_reason=${message.stop_reason}, content types=${message.content.map((b) => b.type).join(",")})`
    );
  }
  const input = toolUse.input as Partial<GeneratedQuestion>;
  if (!input.type || !input.content || !input.correct_answer) {
    // If max_tokens hit, the tool input was truncated — surface that
    // explicitly so we know to bump the budget further.
    const truncatedHint =
      message.stop_reason === "max_tokens"
        ? " The response hit the max_tokens limit and was truncated — bump max_tokens in regenerate-question.ts."
        : "";
    throw new Error(
      `Tool input missing required fields (stop_reason=${message.stop_reason}). Got: ${JSON.stringify(input).slice(0, 300)}.${truncatedHint}`
    );
  }
  // Sanitize options: undefined (not empty array) for open questions.
  return {
    type: input.type,
    content: input.content,
    options:
      input.type === "mcq" && Array.isArray(input.options) && input.options.length > 0
        ? input.options
        : undefined,
    correct_answer: input.correct_answer,
    explanation: input.explanation ?? "",
    difficulty: typeof input.difficulty === "number" ? input.difficulty : oldQuestion.difficulty,
  };
}
