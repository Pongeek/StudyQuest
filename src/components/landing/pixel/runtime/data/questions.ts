// The demo questions. They come from the fact-checked question bank used for
// the homepage; `answer` is the index of the correct option.

export interface Question {
  topic: string;
  text: string;
  options: readonly string[];
  answer: number;
  why: string;
}

/** The three-question boss fight. */
export const BOSS_QUESTIONS: readonly Question[] = [
  {
    topic: "Finite automata",
    text: "A DFA accepts exactly the binary strings with an even number of 0s. What is the fewest states it needs?",
    options: ["1", "2", "3", "4"],
    answer: 1,
    why: "Two states are enough: one for “even so far”, one for “odd so far”.",
  },
  {
    topic: "Regular languages",
    text: "Which of these languages is not regular?",
    options: [
      "Strings ending in 01",
      "{ 0ⁿ1ⁿ : n ≥ 0 }",
      "Strings with an even number of 1s",
      "Strings containing 000",
    ],
    answer: 1,
    why: "Matching the 0s to the 1s needs unbounded counting, and a DFA only has finite memory.",
  },
  {
    topic: "Context-free languages",
    text: "Which machine recognises exactly the context-free languages?",
    options: [
      "Deterministic finite automaton",
      "Pushdown automaton",
      "Turing machine",
      "Linear bounded automaton",
    ],
    answer: 1,
    why: "A pushdown automaton is a finite automaton with one stack, and that stack is exactly enough.",
  },
];

/**
 * The practice question in the lecture-to-quest section. Its text and options
 * are in the page markup; the runtime only needs the answer and the feedback.
 */
export const PRACTICE_QUESTION = {
  answer: 1,
  why: "A DFA takes exactly one transition per input symbol.",
  next: "Next stop: Nondeterminism.",
} as const;
