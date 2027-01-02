// A stand-in for the AI, so the tests can follow a question from the generator,
// through the second look, into the database. It only answers requests that
// carry MARKER; every other AI call keeps failing, as it does without a key.
export const MARKER = "CHECKED-TOPIC";
/** Add to a topic title to make its answers take a while. */
export const SLOW = "SLOW";
const TRUE = "A. TRUE";
const FALSE = "B. FALSE";

const choice = (name, correct_answer) => ({
  type: "mcq",
  content: `${MARKER} ${name}`,
  options: [TRUE, FALSE],
  explanation: "Because.",
  correct_answer,
  difficulty: 3,
  source_topics: [],
  // Names used by past-exam questions.
  model_answer: "Because.",
  marks: 5,
  key_topics: [],
});
const open = { ...choice("open", "flawed"), type: "open", options: undefined, model_answer: "flawed" };
/** One right, one with the wrong key, one open question with a flawed answer. */
const drafts = [choice("right key", TRUE), choice("wrong key", FALSE), open];

function secondLook(prompt) {
  const numbers = [...prompt.matchAll(/<question number="(\d+)">/g)].map((match) => Number(match[1]));
  const isOpen = prompt.includes("<saved_answer>");
  return {
    results: numbers.map((number) =>
      isOpen
        ? { number, problems: "flawed", verdict: "wrong_answer", corrected_question: "", corrected_answer: "fixed", corrected_explanation: "" }
        : { number, working: "A is true.", correct_options: ["A"] }),
  };
}

/** The reply's content block, or null when this request is not for the stand-in. */
function answer(request) {
  const content = request.messages[0].content;
  const prompt = typeof content === "string" ? content : content.map((block) => block.text ?? "").join("\n");
  if (!prompt.includes(MARKER)) return null;
  const tool = request.tools?.[0]?.name;
  if (tool === "save_quiz_questions") return { tool, value: { questions: drafts } };
  if (tool === "save_replacement_question") return { tool, value: choice("replacement", TRUE) };
  if (tool) return null;
  return { value: request.output_config ? secondLook(prompt) : drafts };
}

/** Writes the reply as the event stream the SDK reads. Returns false when there is none. */
export function replyAsAi(body, res) {
  const request = JSON.parse(body);
  const reply = answer(request);
  if (!reply || !request.stream) return false;
  const json = JSON.stringify(reply.value);
  const events = [
    { type: "message_start", message: { id: "msg", type: "message", role: "assistant", model: request.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } } },
    { type: "content_block_start", index: 0, content_block: reply.tool ? { type: "tool_use", id: "tool", name: reply.tool, input: {} } : { type: "text", text: "" } },
    { type: "content_block_delta", index: 0, delta: reply.tool ? { type: "input_json_delta", partial_json: json } : { type: "text_delta", text: json } },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: reply.tool ? "tool_use" : "end_turn", stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  setTimeout(() => {
    res.writeHead(200, { "content-type": "text/event-stream" });
    res.end(events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join(""));
  }, body.includes(SLOW) ? 1500 : 0);
  return true;
}
