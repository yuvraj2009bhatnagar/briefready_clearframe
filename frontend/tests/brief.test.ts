import assert from "node:assert/strict";
import test from "node:test";
import type { Brief } from "../src/types.ts";
import { tidyBrief } from "../src/lib/brief.ts";

const brief: Brief = {
  overview: "Bakery website.",
  confirmed: [
    { id: "c1", text: "Specific delivery date", quote: "I want it by 20 dec" },
    { id: "c2", text: "Bakery website", quote: "I need a website for my bakery" },
  ],
  unclear: [
    { id: "u1", text: "Timeline described only as quickly", quote: "quickly" },
    { id: "u2", text: "Design style described only as modern", quote: "modern" },
  ],
  missing: [
    { id: "m1", text: "Deadline or launch date", quote: "" },
    { id: "m2", text: "Budget range", quote: "" },
  ],
  deliverables: [],
  questions: [
    { id: "q1", text: "What date do you need this finished by?", about: "u1" },
    { id: "q2", text: "What does modern mean?", about: "u2" },
    { id: "q3", text: "What date do you need this finished by?", about: "m1" },
    { id: "q4", text: "What budget range should the work fit within?", about: "m2" },
  ],
};

test("drops vague timeline and redundant deadline items once a date is confirmed", () => {
  const tidy = tidyBrief(brief);
  assert.deepEqual(tidy.unclear.map((item) => item.text), ["Design style described only as modern"]);
  assert.deepEqual(tidy.missing.map((item) => item.text), ["Budget range"]);
  assert.deepEqual(
    tidy.questions.map((question) => [question.text, question.about]),
    [
      ["What does modern mean?", "u2"],
      ["What budget range should the work fit within?", "m2"],
    ],
  );
});

test("a voice-added deadline clears the vague timeline item", () => {
  const before: Brief = {
    ...brief,
    confirmed: [brief.confirmed[1]],
    unclear: [brief.unclear[0]],
    missing: [],
    questions: [{ id: "q1", text: "What date do you need this finished by?", about: "u1" }],
  };
  const after: Brief = {
    ...before,
    confirmed: [...before.confirmed, { id: "c2", text: "Need it by 20 Dec", quote: "by 20 Dec" }],
  };
  const tidy = tidyBrief(after);
  assert.deepEqual(tidy.unclear, []);
  assert.deepEqual(tidy.questions, []);
});
