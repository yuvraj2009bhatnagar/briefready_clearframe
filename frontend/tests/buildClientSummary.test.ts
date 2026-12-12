import assert from "node:assert/strict";
import test from "node:test";
import type { Brief } from "../src/types.ts";
import {
  buildClientSummary,
  summaryDocumentTitle,
  summaryFilename,
} from "../src/utils/buildClientSummary.ts";

const original = [
  "I need a five page website for my bakery.",
  "My budget is $5,000.",
  "We want to launch by March.",
  "I want a modern bakery website.",
  "I want a modern design.",
].join(" ");

function sampleBrief(): Brief {
  return {
    overview: "A bakery website.",
    confirmed: [
      {
        id: "c1",
        text: "A 5 page website",
        quote: "I need a five page website",
      },
      { id: "c2", text: "Budget is $5,000", quote: "My budget is $5,000" },
      { id: "c3", text: "Launch by March", quote: "We want to launch by March" },
      {
        id: "c4",
        text: "A modern bakery website",
        quote: "I want a modern bakery website",
      },
      {
        id: "c5",
        text: "Modern bakery website",
        quote: "I want a modern bakery website",
      },
      { id: "c6", text: "A logo", quote: "I need a logo" },
    ],
    unclear: [
      {
        id: "u1",
        text: "Modern design",
        quote: "I want a modern design",
      },
    ],
    missing: [{ id: "m1", text: "Hosting", quote: "" }],
    deliverables: [
      { id: "d1", text: "A modern bakery website", done: false },
      { id: "d2", text: "Launch by March", done: false },
      { id: "d3", text: "Budget of $5,000", done: false },
      { id: "d4", text: "Who will write the copy?", done: false },
      { id: "d5", text: "A website that launches by March", done: false },
    ],
    questions: [
      { id: "q1", text: "What does modern mean to you?", about: "u1" },
      {
        id: "q2",
        text: "Who will manage the domain and hosting?",
        about: "m1",
      },
    ],
  };
}

test("pulls agreed facts into key-fact tiles and out of the agreed list", () => {
  const brief = sampleBrief();
  brief.unclear.push({
    id: "u2",
    text: "Budget around $3,000",
    quote: "Maybe $3,000",
  });
  brief.questions.push({
    id: "q3",
    text: "What budget should we plan for?",
    about: "u2",
  });
  brief.confirmed.push(
    { id: "c7", text: "Budget around $4,500", quote: "" },
    { id: "c8", text: "Launch in April", quote: "" },
    {
      id: "c9",
      text: "A 6 page website with online ordering",
      quote: "",
    },
  );

  const summary = buildClientSummary(brief, original, { date: new Date("2026-03-12") });
  const fact = (label: string) => summary.glance.facts.find((item) => item.label === label);

  assert.equal(fact("Budget")?.value, "$5,000", "confirmed value wins");
  assert.equal(fact("Deadline")?.value, "March");
  assert.equal(fact("Pages")?.value, "5 pages");
  assert.equal(fact("Platform")?.value, "Website");

  const agreedText = summary.agreed.map((item) => item.text);
  assert.ok(!agreedText.some((text) => /budget/i.test(text)));
  assert.ok(!agreedText.some((text) => /launch/i.test(text)));
  assert.ok(!agreedText.some((text) => /5 page|6 page/i.test(text)));
  assert.ok(
    agreedText.includes("Website with online ordering"),
    "a page count is removed but the outcome stays",
  );
  assert.ok(agreedText.includes("A logo"), "unverified quotes do not remove the item");
});

test("keeps verified quotes, omits unverified ones, and dedupes repeated meanings", () => {
  const summary = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
    voiceItemIds: ["c4"],
  });

  const modern = summary.agreed.filter((item) => /modern bakery website/i.test(item.text));
  assert.equal(modern.length, 1, "same quote and meaning collapses to one card");
  assert.equal(modern[0].quote, "I want a modern bakery website");
  assert.equal(modern[0].quoteLabel, "You told us");

  const logo = summary.agreed.find((item) => item.text === "A logo");
  assert.ok(logo);
  assert.equal(logo?.quote, "", "unverified quote is omitted");
});

test("builds plain-language check and answer sections from real questions", () => {
  const summary = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
  });

  assert.equal(summary.needsCheck.length, 1);
  assert.equal(summary.needsCheck[0].text, "Modern design");
  assert.equal(summary.needsCheck[0].question, "What does modern mean to you?");
  assert.equal(summary.needsCheck[0].quoteLabel, "You said");

  assert.deepEqual(summary.stillNeed, [
    { id: "m1", question: "Who will manage the domain and hosting?" },
  ]);
});

test("never repeats budget or deadline facts in what you'll receive", () => {
  const summary = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
  });
  const text = summary.deliver.map((item) => item.text);

  assert.ok(text.includes("A modern bakery website"));
  assert.ok(!text.some((item) => /\$5,000|budget of/i.test(item)));
  assert.ok(!text.some((item) => /^launch$/i.test(item)), "a bare action is not an outcome");
  assert.ok(!text.some((item) => /\?\s*$/.test(item)), "questions are not outcomes");
});

test("does not turn a launch action or a lowercase may into a fact", () => {
  const summary = buildClientSummary(
    {
      overview: "",
      confirmed: [
        { id: "c1", text: "Launch the new site", quote: "" },
        { id: "c2", text: "I may need a logo", quote: "" },
      ],
      unclear: [],
      missing: [],
      deliverables: [],
      questions: [],
    },
    "",
    { date: new Date("2026-03-12") },
  );

  assert.ok(!summary.glance.facts.some((item) => item.label === "Deadline"));
  assert.ok(summary.agreed.some((item) => item.text === "Launch the new site"));
});

test("shows a spoken quote for voice-filled items even when it is not in the typed brief", () => {
  const summary = buildClientSummary(
    {
      overview: "",
      confirmed: [
        {
          id: "c1",
          text: "Online ordering",
          quote: "We'd like online ordering",
        },
      ],
      unclear: [],
      missing: [],
      deliverables: [],
      questions: [],
    },
    "I need a website.",
    {
      date: new Date("2026-03-12"),
      voiceItemIds: ["c1"],
    },
  );

  const item = summary.agreed.find((entry) => entry.id === "c1");
  assert.equal(item?.quote, "We'd like online ordering");
  assert.equal(item?.quoteLabel, "You told us");
});

test("counts stay honest while work is still open", () => {
  const summary = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
  });

  assert.deepEqual(summary.counts, {
    agreed: 6,
    needsCheck: 1,
    stillNeed: 1,
    open: 2,
  });
  assert.match(summary.glance.sentence, /1 thing needs a quick check/);
  assert.match(summary.glance.sentence, /1 is still to decide/);
  assert.doesNotMatch(summary.glance.sentence, /0 |all resolved/i);
});

test("says everything is agreed only when nothing is open", () => {
  const brief = sampleBrief();
  brief.unclear = [];
  brief.missing = [];
  brief.questions = [];

  const summary = buildClientSummary(brief, original, {
    date: new Date("2026-03-12"),
  });

  assert.equal(summary.counts.open, 0);
  assert.match(summary.glance.sentence, /Everything we discussed is agreed/);
});

test("uses optional header fields only when they are provided", () => {
  const without = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
  });
  assert.equal(without.title, "Your project summary");
  assert.equal(without.preparedBy, "");
  assert.equal(without.preparedFor, "");

  const withDetails = buildClientSummary(sampleBrief(), original, {
    date: new Date("2026-03-12"),
    projectTitle: "New bakery website",
    preparedBy: "Sam",
    preparedFor: "Alex",
  });
  assert.equal(withDetails.title, "New bakery website");
  assert.equal(withDetails.preparedBy, "Sam");
  assert.equal(withDetails.preparedFor, "Alex");
  assert.equal(withDetails.dateLabel, "12 March 2026");
});

test("creates a safe filename and metadata title", () => {
  assert.equal(
    summaryFilename("New Bakery Website!"),
    "BriefReady-new-bakery-website-summary.pdf",
  );
  assert.equal(summaryFilename(""), "BriefReady-project-summary.pdf");
  assert.equal(
    summaryDocumentTitle("New bakery website"),
    "New bakery website — Project summary",
  );
  assert.equal(summaryDocumentTitle(""), "Project summary");
});
