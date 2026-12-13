import assert from "node:assert/strict";
import test from "node:test";
import {
  buildGoogleCalendarUrl,
  deadlineLabel,
  parseDeadline,
} from "../src/lib/calendar.ts";

const NOW = new Date(2026, 11, 13); // 13 Dec 2026

test("parses an ISO date", () => {
  assert.deepEqual(parseDeadline("Launch by 2026-12-31", NOW), {
    date: "2026-12-31",
    time: null,
  });
});

test("parses a month-name date with a year", () => {
  assert.deepEqual(parseDeadline("Due 31 December 2026", NOW), {
    date: "2026-12-31",
    time: null,
  });
});

test("parses a day-first date", () => {
  assert.deepEqual(parseDeadline("Finish by 15 Jan 2027", NOW), {
    date: "2027-01-15",
    time: null,
  });
});

test("assumes the next occurrence when the year is omitted", () => {
  assert.deepEqual(parseDeadline("Launch by Dec 31", NOW), {
    date: "2026-12-31",
    time: null,
  });
  assert.deepEqual(parseDeadline("Launch by Jan 5", NOW), {
    date: "2027-01-05",
    time: null,
  });
});

test("handles day-first and month-first numeric dates", () => {
  assert.deepEqual(parseDeadline("31/12/2026", NOW), {
    date: "2026-12-31",
    time: null,
  });
  assert.deepEqual(parseDeadline("12/31/2026", NOW), {
    date: "2026-12-31",
    time: null,
  });
});

test("parses 12-hour and 24-hour times", () => {
  assert.deepEqual(parseDeadline("Launch 31 Dec 2026 at 5:30 pm", NOW), {
    date: "2026-12-31",
    time: "17:30",
  });
  assert.deepEqual(parseDeadline("Launch 31 Dec 2026 at 17:00", NOW), {
    date: "2026-12-31",
    time: "17:00",
  });
});

test("rejects impossible dates and vague wording", () => {
  assert.equal(parseDeadline("Send it on 30 February 2026", NOW), null);
  assert.equal(parseDeadline("Finish quickly", NOW), null);
  assert.equal(parseDeadline("Sometime next month", NOW), null);
});

test("builds an all-day Google Calendar link", () => {
  const url = new URL(
    buildGoogleCalendarUrl({
      title: "Bakery website deadline",
      date: "2026-12-31",
      details: "Client said: launch by 31 Dec",
    }),
  );

  assert.equal(url.origin + url.pathname, "https://calendar.google.com/calendar/render");
  assert.equal(url.searchParams.get("action"), "TEMPLATE");
  assert.equal(url.searchParams.get("text"), "Bakery website deadline");
  assert.equal(url.searchParams.get("dates"), "20261231/20270101");
  assert.equal(url.searchParams.get("details"), "Client said: launch by 31 Dec");
});

test("builds a timed Google Calendar link as UTC", () => {
  const url = new URL(
    buildGoogleCalendarUrl({
      title: "Launch",
      date: "2026-12-31",
      time: "17:30",
      durationMinutes: 90,
    }),
  );

  const start = new Date(2026, 11, 31, 17, 30, 0, 0);
  const end = new Date(start.getTime() + 90 * 60_000);
  const stamp = (value: Date) =>
    value.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");

  assert.equal(url.searchParams.get("dates"), `${stamp(start)}/${stamp(end)}`);
});

test("formats a human-readable deadline label", () => {
  assert.match(deadlineLabel("2026-12-31", null), /2026/);
  assert.match(deadlineLabel("2026-12-31", "17:30"), /17:30/);
});
