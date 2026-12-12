import type {
  Brief,
  BriefItem,
  Deliverable,
  Question,
  SectionKey,
  VoicePatch,
} from "../types";

const VAGUE_WORDS = [
  "modern",
  "simple",
  "quickly",
  "quick",
  "asap",
  "soon",
  "fast",
  "clean",
  "nice",
  "minimal",
  "professional",
  "beautiful",
  "stunning",
  "user-friendly",
  "user friendly",
  "easy to use",
  "scalable",
  "affordable",
  "cheap",
  "budget-friendly",
  "high quality",
  "engaging",
  "seamless",
  "robust",
  "flexible",
  "creative",
  "cool",
  "unique",
  "innovative",
  "world-class",
];

export function normalise(value: string): string {
  return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

export function quoteIsVerified(quote: string, source: string): boolean {
  const clean = normalise(quote);
  return Boolean(clean) && normalise(source).includes(clean);
}

const DEADLINE_RESPONSIBILITY_PATTERN =
  /deadline|date|finish|launch|by |responsib|who|owner|approver|decision maker|supply/i;

export function isDeadlineOrResponsibility(text: string, quote = ""): boolean {
  return DEADLINE_RESPONSIBILITY_PATTERN.test(`${text} ${quote}`);
}

const DATE_SIGNAL_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{2,4}\b/i;
const DEADLINE_HINT_RE =
  /\b(?:by|before|due|deadline|launch|finish|deliver|go live|date|timeline)\b/i;
const VAGUE_TIMELINE_RE =
  /\b(?:as soon as possible|asap|quickly|quick|soon|fast)\b/i;
const TIMELINE_CONTEXT_RE =
  /\b(?:timeline|deadline|date|launch|finish|deliver|schedule|turnaround|when|by)\b/i;
const CONCRETE_BUDGET_RE =
  /\$\s?\d[\d,]*(?:\.\d+)?|\b\d[\d,]*\s?(?:usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)\b/i;
const VAGUE_BUDGET_RE =
  /\b(?:affordable|cheap|budget[- ]friendly|low[- ]cost|inexpensive)\b/i;
const BUDGET_CONTEXT_RE = /\b(?:budget|price|pricing|cost|spend)\b/i;
const MISSING_DEADLINE_RE = /\b(?:deadline|timeline|launch date|delivery date)\b/i;
const MISSING_BUDGET_RE = /\bbudget\b/i;

function isVagueTimeline(item: BriefItem): boolean {
  const combined = `${item.text} ${item.quote}`;
  return VAGUE_TIMELINE_RE.test(combined) && TIMELINE_CONTEXT_RE.test(combined);
}

function isVagueBudget(item: BriefItem): boolean {
  const combined = `${item.text} ${item.quote}`;
  return VAGUE_BUDGET_RE.test(combined) && BUDGET_CONTEXT_RE.test(combined);
}

/**
 * Once a concrete deadline or budget is Confirmed, the matching vague
 * Unclear/Missing entries no longer make sense. Drop them so the brief never
 * asks for a date it already has.
 */
function resolveAnsweredCategories(brief: Brief): Brief {
  let next = brief;

  const hasDeadline = brief.confirmed.some((item) => {
    const combined = `${item.text} ${item.quote}`;
    return DATE_SIGNAL_RE.test(combined) && DEADLINE_HINT_RE.test(combined);
  });
  if (hasDeadline) {
    next = {
      ...next,
      unclear: next.unclear.filter((item) => !isVagueTimeline(item)),
      missing: next.missing.filter((item) => !MISSING_DEADLINE_RE.test(item.text)),
    };
  }

  const hasBudget = brief.confirmed.some((item) =>
    CONCRETE_BUDGET_RE.test(`${item.text} ${item.quote}`),
  );
  if (hasBudget) {
    next = {
      ...next,
      unclear: next.unclear.filter((item) => !isVagueBudget(item)),
      missing: next.missing.filter((item) => !MISSING_BUDGET_RE.test(item.text)),
    };
  }

  return next;
}

export function counts(brief: Brief): Record<SectionKey, number> {
  return {
    confirmed: brief.confirmed.length,
    unclear: brief.unclear.length,
    missing: brief.missing.length,
  };
}

function nextId(prefix: "c" | "u" | "m" | "d" | "q", brief: Brief): string {
  const ids =
    prefix === "c"
      ? brief.confirmed.map((item) => item.id)
      : prefix === "u"
        ? brief.unclear.map((item) => item.id)
        : prefix === "m"
          ? brief.missing.map((item) => item.id)
          : prefix === "d"
            ? brief.deliverables.map((item) => item.id)
            : brief.questions.map((item) => item.id);
  const highest = ids.reduce((max, id) => {
    const value = Number.parseInt(id.replace(/\D/g, ""), 10);
    return Number.isFinite(value) ? Math.max(max, value) : max;
  }, 0);
  return `${prefix}${highest + 1}`;
}

export function fallbackQuestion(text: string, section: SectionKey): string {
  const label = text.trim().replace(/\.$/, "").toLowerCase();
  if (section === "unclear") {
    if (/modern|style|design|clean|beautiful|stunning/.test(label)) {
      return "What does that design direction mean to you? Can you share an example?";
    }
    if (/timeline|quick|asap|soon|deadline/.test(label)) {
      return "What date do you need this finished by?";
    }
    if (/budget|affordable|cheap/.test(label)) {
      return "What budget range are you working with?";
    }
    return "Could you give a specific example of what you mean?";
  }
  if (/page|screen/.test(label)) return "How many pages or screens do you need?";
  if (/deadline|date|launch|timeline/.test(label)) return "What date do you need this finished by?";
  if (/budget|price/.test(label)) return "What budget range should the work fit within?";
  if (/photo|image|content|copy|asset/.test(label)) return "Who will provide the photos and written content?";
  if (/ordering|payment|checkout/.test(label)) return "Do you need online ordering or payment?";
  if (/hosting|domain/.test(label)) return "Who will manage the domain and hosting?";
  if (/audience|customer|user/.test(label)) return "Who is the main audience for this?";
  if (/integration|existing tools/.test(label)) return "Which existing tools need to connect to it?";
  if (/success|metric/.test(label)) return "How will you judge whether this project worked?";
  return `What should we decide about ${label}?`;
}

export function ensureQuestions(brief: Brief): Brief {
  const targets = [...brief.unclear, ...brief.missing];
  const kept: Question[] = [];
  for (const target of targets) {
    const existing = brief.questions.find((question) => question.about === target.id);
    kept.push(
      existing
        ? { ...existing, text: existing.text || fallbackQuestion(target.text, brief.unclear.includes(target) ? "unclear" : "missing") }
        : {
            id: nextId("q", { ...brief, questions: [...brief.questions, ...kept] }),
            text: fallbackQuestion(target.text, brief.unclear.includes(target) ? "unclear" : "missing"),
            about: target.id,
          },
    );
  }
  return { ...brief, questions: kept };
}

function traceableToConfirmed(text: string, confirmed: BriefItem[]): boolean {
  const stop = new Set([
    "the", "and", "for", "with", "that", "this", "from", "into", "your",
    "our", "their", "will", "can", "should", "need", "needs", "wants",
    "project", "request", "client", "website", "site", "app", "application",
    "design", "build", "make", "create", "new",
  ]);
  const words = new Set(
    normalise(text)
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length > 2 && !stop.has(word)),
  );
  if (!words.size) return false;
  const confirmedWords = new Set(
    confirmed.flatMap((item) =>
      normalise(item.text)
        .split(/[^a-z0-9]+/)
        .filter((word) => word.length > 2 && !stop.has(word)),
    ),
  );
  return [...words].some((word) => confirmedWords.has(word));
}

function addMissingDeliverables(brief: Brief): Brief {
  const additions: Deliverable[] = [];
  for (const item of brief.confirmed) {
    const covered = [...brief.deliverables, ...additions].some((deliverable) =>
      traceableToConfirmed(deliverable.text, [item]),
    );
    if (covered) continue;
    additions.push({
      id: nextId("d", { ...brief, deliverables: [...brief.deliverables, ...additions] }),
      text: item.text,
      done: false,
    });
  }
  return additions.length
    ? { ...brief, deliverables: [...brief.deliverables, ...additions] }
    : brief;
}

export function tidyBrief(brief: Brief): Brief {
  const cleaned = ensureQuestions(resolveAnsweredCategories(brief));
  const verifiedDeliverables = cleaned.deliverables.filter((item) =>
    traceableToConfirmed(item.text, cleaned.confirmed),
  );
  return addMissingDeliverables({ ...cleaned, deliverables: verifiedDeliverables });
}

export function addItem(
  brief: Brief,
  section: SectionKey,
  text: string,
  quote = "",
): Brief {
  const item: BriefItem = {
    id: nextId(section === "confirmed" ? "c" : section === "unclear" ? "u" : "m", brief),
    text: text.trim(),
    quote: section === "missing" ? "" : quote.trim(),
  };
  if (!item.text) return brief;
  const next: Brief = {
    ...brief,
    confirmed: section === "confirmed" ? [...brief.confirmed, item] : brief.confirmed,
    unclear: section === "unclear" ? [...brief.unclear, item] : brief.unclear,
    missing: section === "missing" ? [...brief.missing, item] : brief.missing,
  };
  if (section === "confirmed") {
    const deliverable = {
      id: nextId("d", next),
      text: item.text,
      done: false,
    };
    return tidyBrief({ ...next, deliverables: [...next.deliverables, deliverable] });
  }
  return tidyBrief(next);
}

export function updateItem(
  brief: Brief,
  section: SectionKey,
  id: string,
  patch: Partial<BriefItem>,
): Brief {
  return tidyBrief({
    ...brief,
    [section]: brief[section].map((item) =>
      item.id === id ? { ...item, ...patch } : item,
    ),
  } as Brief);
}

export function deleteItem(brief: Brief, section: SectionKey, id: string): Brief {
  return tidyBrief({
    ...brief,
    [section]: brief[section].filter((item) => item.id !== id),
  } as Brief);
}

export function moveItem(
  brief: Brief,
  from: SectionKey,
  id: string,
  to: SectionKey,
): Brief {
  if (from === to) return brief;
  const item = brief[from].find((candidate) => candidate.id === id);
  if (!item) return brief;
  const moved = to === "missing" ? { ...item, quote: "" } : item;
  const next: Brief = {
    ...brief,
    confirmed: brief.confirmed.filter((candidate) => candidate.id !== id),
    unclear: brief.unclear.filter((candidate) => candidate.id !== id),
    missing: brief.missing.filter((candidate) => candidate.id !== id),
  };
  next[to] = [...next[to], moved];
  next.questions = next.questions.filter((question) => question.about !== id);
  if (to === "confirmed") {
    const deliverable = {
      id: nextId("d", next),
      text: item.text,
      done: false,
    };
    next.deliverables = [...next.deliverables, deliverable];
  }
  return tidyBrief(next);
}

export function toggleDeliverable(brief: Brief, id: string): Brief {
  return {
    ...brief,
    deliverables: brief.deliverables.map((item) =>
      item.id === id ? { ...item, done: !item.done } : item,
    ),
  };
}

function cleanPhrase(text: string): string {
  return text.replace(/\s+/g, " ").trim().replace(/[.;,\s]+$/, "");
}

/**
 * Build a clear, structured overview from the current brief so that details
 * added during a voice session are reflected in the Project brief summary.
 * Uses only what is already recorded in the brief — nothing is invented.
 */
function composeOverview(brief: Brief): string {
  const deadlinePattern =
    /\b(deadline|launch|finish|deliver|go live|timeline|january|february|march|april|may|june|july|august|september|october|november|december|week|month|\d{4})\b/i;
  const budgetPattern = /\b(budget|cost|price|\$|usd|dollars?|inr|rupees?|eur|euros?|gbp|pounds?)\b/i;

  const isDeadline = (item: BriefItem) => deadlinePattern.test(`${item.text} ${item.quote}`);
  const isBudget = (item: BriefItem) => budgetPattern.test(`${item.text} ${item.quote}`);
  const deadlineValue = (item: BriefItem) => cleanPhrase(item.quote || item.text);
  const budgetValue = (item: BriefItem) => {
    const source = cleanPhrase(item.quote || item.text);
    if (!item.quote) return source;
    return (
      source
        .replace(/^budget(?:\s+(?:of|is|was|around|about|roughly|approx\.?))?\s*/i, "")
        .trim() || source
    );
  };

  const deadlineItems = brief.confirmed.filter((item) => isDeadline(item) && !isBudget(item));
  const budgetItems = brief.confirmed.filter(isBudget);
  const scopeItems = brief.confirmed.filter((item) => !isDeadline(item) && !isBudget(item));
  const openItems = [...brief.unclear, ...brief.missing].filter(
    (item) => !/deferred/i.test(item.text),
  );

  const sentences: string[] = [];

  if (scopeItems.length) {
    const scope = scopeItems.slice(0, 4).map((item) => cleanPhrase(item.text)).filter(Boolean);
    if (scope.length) sentences.push(`Scope: ${scope.join(", ")}.`);
  }
  if (deadlineItems.length) {
    const timeline = deadlineItems.slice(0, 2).map(deadlineValue).filter(Boolean);
    if (timeline.length) sentences.push(`Timeline: ${timeline.join(", ")}.`);
  }
  if (budgetItems.length) {
    const budget = budgetItems.slice(0, 2).map(budgetValue).filter(Boolean);
    if (budget.length) {
      const text = budget.join(", ");
      sentences.push(/^budget\b/i.test(text) ? `${text}.` : `Budget: ${text}.`);
    }
  }
  if (openItems.length) {
    const open = openItems.slice(0, 4).map((item) => cleanPhrase(item.text)).filter(Boolean);
    if (open.length) {
      sentences.push(
        `${openItems.length} decision${openItems.length === 1 ? "" : "s"} still open: ${open.join(", ")}.`,
      );
    }
  } else if (sentences.length) {
    sentences.push("No open decisions remain.");
  }

  if (!sentences.length) return brief.overview;

  const composed = sentences.join(" ");
  return composed.length > 300 ? `${composed.slice(0, 297).trimEnd()}…` : composed;
}

export function applyVoicePatches(
  brief: Brief,
  patches: VoicePatch[],
  original: string,
): Brief {
  let next: Brief = {
    ...brief,
    confirmed: [...brief.confirmed],
    unclear: [...brief.unclear],
    missing: [...brief.missing],
    questions: [...brief.questions],
  };

  for (const patch of patches) {
    if (patch.op === "add") {
      const target: SectionKey = quoteIsVerified(patch.quote, original) ? "confirmed" : "missing";
      next = addItem(next, target, patch.text, patch.quote);
      continue;
    }

    const currentSection: SectionKey | null = next.confirmed.some((item) => item.id === patch.item_id)
      ? "confirmed"
      : next.unclear.some((item) => item.id === patch.item_id)
        ? "unclear"
        : next.missing.some((item) => item.id === patch.item_id)
          ? "missing"
          : null;
    if (!currentSection) continue;
    const item = next[currentSection].find((candidate) => candidate.id === patch.item_id);
    if (!item) continue;

    if (patch.op === "resolve") {
      next = {
        ...next,
        confirmed: [
          ...next.confirmed.filter((candidate) => candidate.id !== patch.item_id),
          { ...item, text: patch.text, quote: patch.quote },
        ],
        unclear: next.unclear.filter((candidate) => candidate.id !== patch.item_id),
        missing: next.missing.filter((candidate) => candidate.id !== patch.item_id),
        questions: next.questions.filter((question) => question.about !== patch.item_id),
      };
    } else if (patch.op === "refine") {
      next = {
        ...next,
        confirmed: next.confirmed.filter((candidate) => candidate.id !== patch.item_id),
        unclear: [
          ...next.unclear.filter((candidate) => candidate.id !== patch.item_id),
          { ...item, text: patch.text, quote: patch.quote },
        ],
        missing: next.missing.filter((candidate) => candidate.id !== patch.item_id),
      };
    } else if (patch.op === "defer") {
      const deferredText = /deferred/i.test(patch.text) ? patch.text : `${patch.text} — Deferred`;
      next = {
        ...next,
        [currentSection]: next[currentSection].map((candidate) =>
          candidate.id === patch.item_id
            ? { ...candidate, text: deferredText, quote: patch.quote }
            : candidate,
        ),
      } as Brief;
      next.questions = next.questions.filter((question) => question.about !== patch.item_id);
    }
  }

  const tidied = tidyBrief(next);
  return { ...tidied, overview: composeOverview(tidied) };
}

export function formatQuestions(brief: Brief): string {
  if (!brief.questions.length) return "No open questions.";
  return brief.questions.map((question) => `- ${question.text}`).join("\n");
}

export function formatBrief(brief: Brief, original: string): string {
  const lines: string[] = ["# Project Brief", "", "## Project Overview", brief.overview || "No overview yet.", ""];

  const itemLines = (items: BriefItem[], withQuotes: boolean) => {
    if (!items.length) return "- None yet.";
    return items
      .map((item) =>
        withQuotes && item.quote
          ? `- ${item.text} — “${item.quote}”`
          : `- ${item.text}`,
      )
      .join("\n");
  };

  lines.push("## Confirmed Requirements", itemLines(brief.confirmed, true), "");
  lines.push("## Unclear / To Be Confirmed", itemLines(brief.unclear, true), "");
  lines.push("## Missing Decisions", itemLines(brief.missing, false), "");
  lines.push(
    "## Deliverables Checklist",
    brief.deliverables.length
      ? brief.deliverables.map((item) => `- [${item.done ? "x" : " "}] ${item.text}`).join("\n")
      : "- None yet.",
    "",
  );
  lines.push("## Questions for the Client", formatQuestions(brief), "");

  const deadlineResponsibilityItems = [
    ...brief.confirmed,
    ...brief.missing,
  ].filter(
    (item) => isDeadlineOrResponsibility(item.text, item.quote)
  );

  lines.push("## Deadline & Responsibilities");
  if (deadlineResponsibilityItems.length) {
    lines.push(
      deadlineResponsibilityItems
        .map((item) =>
          item.quote ? `- ${item.text} — “${item.quote}”` : `- ${item.text}`
        )
        .join("\n")
    );
  } else {
    lines.push("- None stated yet.");
  }
  lines.push("");

  lines.push("## Original Request (quoted)");
  if (original.trim()) {
    lines.push(
      ...original
        .trim()
        .split(/\r?\n/)
        .map((line) => `> ${line}`),
    );
  } else {
    lines.push("> No original request available.");
  }
  lines.push("");
  return lines.join("\n");
}

interface HighlightSegment {
  text: string;
  kind: "plain" | "quote" | "vague";
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function findQuoteRange(text: string, quote: string): [number, number] | null {
  const trimmed = quote.trim();
  if (!trimmed) return null;
  const pattern = trimmed
    .split(/\s+/)
    .map(escapeRegExp)
    .join("\\s+");
  const match = new RegExp(pattern, "i").exec(text);
  return match ? [match.index, match.index + match[0].length] : null;
}

export function highlightSegments(
  text: string,
  brief: Brief,
  vagueWords: string[] = VAGUE_WORDS,
): HighlightSegment[] {
  if (!text) return [];
  const marks: Array<"plain" | "quote" | "vague"> = Array(text.length).fill("plain");

  for (const item of [...brief.confirmed, ...brief.unclear]) {
    if (!quoteIsVerified(item.quote, text)) continue;
    const range = findQuoteRange(text, item.quote);
    if (!range) continue;
    for (let index = range[0]; index < range[1]; index += 1) {
      if (marks[index] === "plain") marks[index] = "quote";
    }
  }

  for (const word of vagueWords) {
    const pattern = new RegExp(`(?<![A-Za-z])${escapeRegExp(word)}(?![A-Za-z])`, "gi");
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(text))) {
      for (let index = match.index; index < match.index + match[0].length; index += 1) {
        marks[index] = "vague";
      }
      if (match[0].length === 0) pattern.lastIndex += 1;
    }
  }

  const segments: HighlightSegment[] = [];
  let start = 0;
  for (let index = 1; index <= text.length; index += 1) {
    if (index === text.length || marks[index] !== marks[start]) {
      segments.push({ text: text.slice(start, index), kind: marks[start] });
      start = index;
    }
  }
  return segments;
}
