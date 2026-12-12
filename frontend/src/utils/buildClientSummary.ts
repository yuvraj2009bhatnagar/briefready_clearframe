import type { Brief, BriefItem, Question } from "../types";

/**
 * A plain-language view of the brief, written for the client rather than the
 * person building the project. Nothing is invented here: every line comes from
 * the brief, and facts are only pulled from items the client has already agreed.
 */

export interface ClientSummaryOptions {
  projectTitle?: string;
  preparedBy?: string;
  preparedFor?: string;
  date?: Date;
  /** Item ids that were filled or edited through the voice session. */
  voiceItemIds?: Set<string> | string[];
}

export interface SummaryFact {
  label: "Budget" | "Deadline" | "Pages" | "Platform";
  value: string;
}

export type QuoteLabel = "You said" | "You told us";

export interface SummaryAgreedItem {
  id: string;
  text: string;
  quote?: string;
  quoteLabel?: QuoteLabel;
}

export interface SummaryCheckItem extends SummaryAgreedItem {
  question: string;
}

export interface SummaryQuestionItem {
  id: string;
  question: string;
}

export interface SummaryDeliverable {
  id: string;
  text: string;
}

export interface ClientSummary {
  title: string;
  projectTitle: string;
  preparedBy: string;
  preparedFor: string;
  dateLabel: string;
  glance: {
    sentence: string;
    facts: SummaryFact[];
  };
  agreed: SummaryAgreedItem[];
  needsCheck: SummaryCheckItem[];
  stillNeed: SummaryQuestionItem[];
  deliver: SummaryDeliverable[];
  nextSteps: string[];
  counts: {
    agreed: number;
    needsCheck: number;
    stillNeed: number;
    open: number;
  };
}

const MONTHS =
  "january|february|march|april|may|june|july|august|september|october|november|december";
// Lowercase "may" is usually the verb, so only a capital "May" counts as a month.
const MONTHS_EXCEPT_MAY =
  "january|february|march|april|june|july|august|september|october|november|december";
const WEEKDAYS = "monday|tuesday|wednesday|thursday|friday|saturday|sunday";
const DATE_WORD = `(?:${MONTHS}|${WEEKDAYS}|\\d{4}|\\d{1,2}(?:st|nd|rd|th)?)`;
const DATE_PHRASE = `(?:the\\s+)?(?:end\\s+of\\s+)?(?:the\\s+)?${DATE_WORD}`;
const DEADLINE_SIGNAL = new RegExp(
  `(?:\\b(?:${MONTHS_EXCEPT_MAY})\\b|\\b(?:${WEEKDAYS})\\b|\\b(?:19|20)\\d{2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)\\b|\\b(?:asap|soon|urgent|today|tomorrow|tonight)\\b|\\b(?:next|this)\\s+(?:week|month|year)\\b|\\b(?:in|within)\\s+\\d+\\s+(?:days?|weeks?|months?)\\b|\\bend\\s+of\\s+(?:the\\s+)?(?:day|month|week|year)\\b|\\bq[1-4]\\b)`,
  "i",
);

const BUDGET_PATTERN =
  /(?:\b(?:budget|cost|price|pricing|spend|afford(?:able)?|usd|inr|eur|gbp|dollars?|rupees?|euros?|pounds?)\b|[$€£₹])/i;
const MONTH_PATTERN = new RegExp(`\\b(?:${MONTHS_EXCEPT_MAY})\\b`, "i");
const CAPITAL_MAY_PATTERN = /\bMay\b/;
const PAGES_PATTERN = /\b(\d{1,3})\s*(?:pages?|screens?)\b/i;
const PLATFORM_PATTERN =
  /\b(?:shopify|woocommerce|wordpress|webflow|squarespace|wix|ios|android|mobile app(?:lication)?|web app(?:lication)?|website|web site|landing page|platform)\b/i;

function normalise(value: string): string {
  return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
}

function quoteIsVerified(quote: string, source: string): boolean {
  const clean = normalise(quote);
  return Boolean(clean) && normalise(source).includes(clean);
}

function cleanText(value: string): string {
  return (value || "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.;,\s]+$/, "")
    .trim();
}

function sentenceCase(value: string): string {
  const text = cleanText(value);
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : "";
}

function stripPrefix(value: string, labels: string[]): string {
  let text = cleanText(value);
  for (const label of labels) {
    const pattern = new RegExp(`^${label}\\s*[:\\-–—]\\s*`, "i");
    text = text.replace(pattern, "");
  }
  return text;
}

function clientText(value: string, labels: string[]): string {
  let text = stripPrefix(value, labels);
  text = text.replace(
    /^(?:the client|client|they|the customer)\s+(?:wants?|needs?|would like)\s+/i,
    "",
  );
  text = text.replace(/^(?:we|i)\s+(?:need|want|would like)\s+/i, "");
  return sentenceCase(text);
}

/** A looser key so "A modern website" and "Modern website" collapse together. */
function meaningKey(value: string): string {
  return normalise(value)
    .replace(/\b(?:a|an|the|our|your|we|i|will|need|needs|want|wants|to|for|of|and)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function dedupeBy<T>(items: T[], ...keys: Array<(item: T) => string>): T[] {
  const seen = new Set<string>();
  const kept: T[] = [];
  for (const item of items) {
    const values = keys
      .map((key) => meaningKey(key(item)))
      .filter(Boolean);
    if (!values.length) continue;
    if (values.some((value) => seen.has(value))) continue;
    values.forEach((value) => seen.add(value));
    kept.push(item);
  }
  return kept;
}

function pickFact(
  items: BriefItem[],
  matches: (item: BriefItem) => boolean,
  score: (item: BriefItem) => number,
): BriefItem | undefined {
  let best: BriefItem | undefined;
  let bestScore = -1;
  for (const item of items) {
    if (!matches(item)) continue;
    const value = score(item);
    if (value > bestScore) {
      best = item;
      bestScore = value;
    }
  }
  return best;
}

function haystack(item: BriefItem): string {
  return `${item.text} ${item.quote}`;
}

function moneyScore(item: BriefItem): number {
  const raw = haystack(item);
  let score = 0;
  if (/[$€£₹]/.test(raw)) score += 4;
  if (/\b\d[\d,.]*\s*(?:k|m|thousand|million)?\b/i.test(raw)) score += 2;
  if (/\b(?:usd|inr|eur|gbp|dollars?|rupees?|euros?|pounds?)\b/i.test(raw)) score += 2;
  if (/\bbudget\b/i.test(raw)) score += 1;
  return score;
}

function deadlineScore(item: BriefItem): number {
  const raw = haystack(item);
  let score = 0;
  if (/\b\d{4}\b/.test(raw)) score += 3;
  if (MONTH_PATTERN.test(raw) || CAPITAL_MAY_PATTERN.test(raw)) score += 2;
  if (/\b(?:deadline|launch|due date|delivery date|go live)\b/i.test(raw)) score += 1;
  if (/\b(?:asap|soon|urgent)\b/i.test(raw)) score += 1;
  return score;
}

function platformScore(item: BriefItem): number {
  const raw = haystack(item);
  if (
    /\b(?:shopify|woocommerce|wordpress|webflow|squarespace|wix|ios|android|mobile app(?:lication)?|web app(?:lication)?)\b/i.test(
      raw,
    )
  ) {
    return 3;
  }
  if (/\b(?:website|web site|landing page)\b/i.test(raw)) return 2;
  if (/\bplatform\b/i.test(raw)) return 1;
  return 0;
}

function isDeadlineStatement(text: string): boolean {
  return DEADLINE_SIGNAL.test(text) || CAPITAL_MAY_PATTERN.test(text);
}

/** Only drop deliverables that are just a fact, not an outcome that mentions one. */
function isPureBudgetLine(text: string): boolean {
  return (
    /^\s*(?:budget|cost|price|pricing|spend)\b/i.test(text) ||
    /^\s*[$€£₹]?\s?\d[\d,.]*\s*(?:usd|inr|eur|gbp|dollars?|rupees?|euros?|pounds?)?\s*$/i.test(
      text,
    )
  );
}

function isPureDeadlineLine(text: string): boolean {
  return (
    /^\s*(?:deadline|timeline|launch date|due date|delivery date)\b/i.test(text) ||
    /^\s*(?:by|before|end of)\b/i.test(text) ||
    new RegExp(`^\\s*(?:${MONTHS}|next week|next month|asap|soon)\\s*$`, "i").test(text)
  );
}

function isPurePagesLine(text: string): boolean {
  return /^\s*\d{1,3}\s*(?:pages?|screens?)\s*$/i.test(text);
}

/** Remove a leading page count so "A 5 page website" becomes "A website". */
function stripPagesClause(value: string): string {
  return cleanText(
    value.replace(
      /^\s*(?:a|an|the)?\s*\d{1,3}\s*(?:pages?|screens?)\s+(?=(?:website|web site|site|web app|app|application|platform)\b)/i,
      "",
    ),
  );
}

/** A line that only states a fact, with no real scope left in it. */
function isBareFactLine(value: string): boolean {
  const text = cleanText(value);
  return (
    text.length < 3 ||
    /^(?:launch|launching|go live|delivery|deadline|timeline|budget|cost|price|pricing|spend)$/i.test(
      text,
    ) ||
    isPureBudgetLine(text) ||
    isPureDeadlineLine(text) ||
    isPurePagesLine(text)
  );
}

/** Keep the outcome, drop any deadline or budget clause attached to it. */
function stripFactClauses(value: string): string {
  let text = value
    .replace(
      new RegExp(
        `\\s+(?:by|before|until|in|on)\\s+(?:the\\s+)?(?:end\\s+of\\s+)?${DATE_WORD}\\b.*$`,
        "i",
      ),
      "",
    )
    .replace(
      /\s+(?:with\s+)?(?:a\s+)?budget(?:\s+(?:of|around|about|up to))?\s*[$€£₹]?\s?\d[\d,.]*(?:\s?(?:k|m|thousand|million))?.*$/i,
      "",
    )
    .replace(/\s+for\s+[$€£₹]\s?\d[\d,.]*.*$/i, "");
  text = text.replace(/\s+that\s+(?:launches|goes live|is live)\s*$/i, "");
  text = text.replace(/\s+(?:launching|going live)\s*$/i, "");
  return cleanText(text);
}

function budgetValue(item: BriefItem): string {
  const quote = cleanText(item.quote);
  const text = cleanText(item.text);
  const hasMoney = (value: string) =>
    /[$€£₹]|\b\d[\d,.]*\s*(?:k|m|thousand|million)?\b/i.test(value);
  const raw = hasMoney(quote) ? quote : text || quote;
  if (!raw) return "";
  const money = raw.match(
    /(?:[$€£₹]\s?\d[\d,.]*(?:\s?(?:k|m|thousand|million))?|\b\d[\d,.]*\s?(?:usd|inr|eur|gbp|dollars?|rupees?|euros?|pounds?)\b)/i,
  );
  if (money) return money[0].replace(/\s+/g, " ").trim();
  const withoutLabel = raw
    .replace(
      /^.*?\bbudget\b(?:\s+(?:of|is|was|around|about|roughly|approx\.?|up to))?\s*/i,
      "",
    )
    .replace(/[.;,]\s*$/, "")
    .trim();
  return sentenceCase(withoutLabel || raw);
}

function deadlineValue(item: BriefItem): string {
  const quote = cleanText(item.quote);
  const text = cleanText(item.text);
  const hasPreciseDate = (value: string) =>
    /\b\d{4}\b/.test(value) ||
    MONTH_PATTERN.test(value) ||
    CAPITAL_MAY_PATTERN.test(value) ||
    /\b(?:next|this)\s+(?:week|month|year)\b/i.test(value);
  const raw = hasPreciseDate(quote) ? quote : text || quote;
  if (!raw) return "";

  const withPreposition = raw.match(
    new RegExp(`\\b(?:by|before|until|in|on|for)\\s+(${DATE_PHRASE})`, "i"),
  );
  if (withPreposition) {
    return sentenceCase(withPreposition[1].replace(/\s+/g, " ").trim());
  }

  const endOf = raw.match(/\b(?:the\s+)?end\s+of\s+(?:the\s+)?(?:month|week|year)\b/i);
  if (endOf) return sentenceCase(endOf[0]);

  const next = raw.match(/\b(?:next|this)\s+(?:week|month|year)\b/i);
  if (next) return sentenceCase(next[0]);

  const within = raw.match(/\b(?:in|within)\s+\d+\s+(?:days?|weeks?|months?)\b/i);
  if (within) return sentenceCase(within[0]);

  const month = raw.match(MONTH_PATTERN);
  if (month) return sentenceCase(month[0]);

  if (CAPITAL_MAY_PATTERN.test(raw)) return "May";

  const year = raw.match(/\b(?:19|20)\d{2}\b/);
  if (year) return year[0];

  const urgent = raw.match(/\b(?:asap|soon|urgent)\b/i);
  if (urgent) return sentenceCase(urgent[0]);

  return sentenceCase(
    raw.replace(
      /^(?:the\s+)?(?:deadline|timeline|launch|due date|delivery date)\s*(?:is|:)?\s*/i,
      "",
    ),
  );
}

function pagesValue(item: BriefItem): string {
  const quote = cleanText(item.quote);
  const text = cleanText(item.text);
  for (const raw of [quote, text]) {
    const match = raw.match(PAGES_PATTERN);
    if (match) {
      const count = Number(match[1]);
      const unit = /screen/i.test(match[0]) ? "screens" : "pages";
      return `${count} ${count === 1 ? unit.slice(0, -1) : unit}`;
    }
  }
  return "";
}

function platformValue(item: BriefItem): string {
  const quote = cleanText(item.quote);
  const text = cleanText(item.text);
  const score = (value: string) => {
    if (
      /\b(?:shopify|woocommerce|wordpress|webflow|squarespace|wix|ios|android|mobile app(?:lication)?|web app(?:lication)?)\b/i.test(
        value,
      )
    ) {
      return 3;
    }
    if (/\b(?:website|web site|landing page)\b/i.test(value)) return 2;
    if (/\bplatform\b/i.test(value)) return 1;
    return 0;
  };
  const raw = score(quote) >= score(text) ? quote || text : text;
  const mapping: Array<[RegExp, string]> = [
    [/\bshopify\b/i, "Shopify"],
    [/\bwoocommerce\b/i, "WooCommerce"],
    [/\bwordpress\b/i, "WordPress"],
    [/\bwebflow\b/i, "Webflow"],
    [/\bsquarespace\b/i, "Squarespace"],
    [/\bwix\b/i, "Wix"],
    [/\bios\b/i, "iOS"],
    [/\bandroid\b/i, "Android"],
    [/\bmobile app(?:lication)?\b/i, "Mobile app"],
    [/\bweb app(?:lication)?\b/i, "Web app"],
    [/\blanding page\b/i, "Landing page"],
    [/\bwebsite\b|\bweb site\b/i, "Website"],
    [/\bplatform\b/i, "Platform"],
  ];
  for (const [pattern, label] of mapping) {
    if (pattern.test(raw)) return label;
  }
  return sentenceCase(raw);
}

function verifiedQuote(
  item: BriefItem,
  original: string,
  voiceIds: Set<string>,
): string {
  const quote = cleanText(item.quote);
  if (!quote) return "";
  // A voice transcript is verbatim by definition, even though it is not part
  // of the typed brief text.
  return quoteIsVerified(quote, original) || voiceIds.has(item.id) ? quote : "";
}

function quoteLabel(id: string, voiceIds: Set<string>): QuoteLabel {
  return voiceIds.has(id) ? "You told us" : "You said";
}

function questionFor(questions: Question[], id: string): string {
  return cleanText(questions.find((question) => question.about === id)?.text || "");
}

function followUpQuestion(text: string, section: "unclear" | "missing"): string {
  const label = cleanText(text).toLowerCase();
  if (section === "unclear") {
    if (/modern|style|design|clean|beautiful|stunning|minimal/.test(label)) {
      return "What does that look and feel like to you? A link or example would help.";
    }
    if (/timeline|quick|asap|soon|deadline|launch/.test(label)) {
      return "What date would you like this finished by?";
    }
    if (/budget|affordable|cheap|cost|price/.test(label)) {
      return "What budget range are you comfortable with?";
    }
    if (/audience|customer|user|people/.test(label)) {
      return "Who is this mainly for?";
    }
    if (/content|copy|photo|image|logo|asset/.test(label)) {
      return "Who will provide the words and pictures?";
    }
    return "Could you say a little more about what you mean?";
  }

  if (/page|screen/.test(label)) return "How many pages or screens do you need?";
  if (/deadline|date|launch|timeline|finish/.test(label)) {
    return "What date would you like this finished by?";
  }
  if (/budget|price|cost/.test(label)) return "What budget range should we work within?";
  if (/photo|image|content|copy|asset|logo/.test(label)) {
    return "Who will provide the photos and written content?";
  }
  if (/ordering|payment|checkout|shop|store/.test(label)) {
    return "Do you need online ordering or payments?";
  }
  if (/hosting|domain/.test(label)) return "Who will manage the domain and hosting?";
  if (/audience|customer|user/.test(label)) return "Who is the main audience for this?";
  if (/integration|tool|system/.test(label)) {
    return "Which existing tools should this connect to?";
  }
  if (/success|metric|goal/.test(label)) {
    return "How will you judge whether this worked?";
  }
  return `What should we decide about ${label}?`;
}

function glanceSentence(
  agreedCount: number,
  needsCheckCount: number,
  stillNeedCount: number,
): string {
  const open = needsCheckCount + stillNeedCount;
  if (!open) {
    return agreedCount
      ? "Everything we discussed is agreed. Here's a clear picture of what we'll do and what happens next."
      : "Here's a clear picture of your project and what happens next.";
  }

  const agreed = agreedCount
    ? `We've agreed ${agreedCount} thing${agreedCount === 1 ? "" : "s"}.`
    : "We're still shaping the plan.";

  const openParts: string[] = [];
  if (needsCheckCount) {
    openParts.push(
      `${needsCheckCount} thing${needsCheckCount === 1 ? "" : "s"} need${
        needsCheckCount === 1 ? "s" : ""
      } a quick check`,
    );
  }
  if (stillNeedCount) {
    openParts.push(
      `${stillNeedCount} ${stillNeedCount === 1 ? "is" : "are"} still to decide`,
    );
  }

  return `${agreed} ${openParts.join(" and ")}.`;
}

function nextSteps(open: number): string[] {
  return open
    ? [
        "Have a read and tell us if anything looks wrong.",
        "Answer the open questions above — a quick reply is enough.",
        "We'll confirm the final plan in writing and book your start date.",
      ]
    : [
        "Have a read and tell us if anything looks wrong.",
        "We'll confirm the final plan in writing.",
        "Once you're happy, we'll book your start date.",
      ];
}

function formatDate(date: Date): string {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

function toIdSet(ids?: Set<string> | string[]): Set<string> {
  if (!ids) return new Set();
  return ids instanceof Set ? ids : new Set(ids);
}

export function buildClientSummary(
  brief: Brief,
  original: string,
  options: ClientSummaryOptions = {},
): ClientSummary {
  const voiceIds = toIdSet(options.voiceItemIds);
  const confirmed = brief.confirmed;

  const budgetItem = pickFact(
    confirmed,
    (item) => BUDGET_PATTERN.test(haystack(item)),
    moneyScore,
  );
  const deadlineItem = pickFact(
    confirmed,
    (item) => isDeadlineStatement(haystack(item)),
    deadlineScore,
  );
  const pagesItem = pickFact(
    confirmed,
    (item) => PAGES_PATTERN.test(haystack(item)),
    () => 1,
  );
  const platformItem = pickFact(
    confirmed,
    (item) => PLATFORM_PATTERN.test(haystack(item)),
    platformScore,
  );

  const facts: SummaryFact[] = [];
  if (budgetItem) {
    const value = budgetValue(budgetItem);
    if (value) facts.push({ label: "Budget", value });
  }
  if (deadlineItem) {
    const value = deadlineValue(deadlineItem);
    if (value) facts.push({ label: "Deadline", value });
  }
  if (pagesItem) {
    const value = pagesValue(pagesItem);
    if (value) facts.push({ label: "Pages", value });
  }
  if (platformItem) {
    const value = platformValue(platformItem);
    if (value) facts.push({ label: "Platform", value });
  }

  // Budget, deadline and page counts live in the key-fact tiles only, so they
  // are not repeated in the agreed list.
  const factIds = new Set(
    [budgetItem?.id, deadlineItem?.id, pagesItem?.id].filter(Boolean) as string[],
  );

  const agreed = dedupeBy(
    confirmed
      .filter((item) => !factIds.has(item.id))
      .map((item) => ({
        id: item.id,
        text: sentenceCase(
          stripPagesClause(
            stripFactClauses(
              clientText(item.text, ["confirmed", "agreed"]),
            ),
          ),
        ),
        quote: verifiedQuote(item, original, voiceIds),
        quoteLabel: quoteLabel(item.id, voiceIds),
      }))
      .filter((item) => item.text && !isBareFactLine(item.text)),
    (item) => item.text,
    (item) => item.quote,
  );

  const needsCheck = dedupeBy(
    brief.unclear
      .map((item) => {
        const text = clientText(item.text, ["unclear", "to confirm", "needs checking"]);
        return {
          id: item.id,
          text,
          quote: verifiedQuote(item, original, voiceIds),
          quoteLabel: quoteLabel(item.id, voiceIds),
          question: questionFor(brief.questions, item.id) || followUpQuestion(text, "unclear"),
        };
      })
      .filter((item) => item.text && item.question),
    (item) => item.text,
    (item) => item.question,
    (item) => item.quote,
  );

  const stillNeed = dedupeBy(
    brief.missing
      .map((item) => ({
        id: item.id,
        question:
          questionFor(brief.questions, item.id) ||
          followUpQuestion(item.text, "missing"),
      }))
      .filter((item) => item.question),
    (item) => item.question,
  );

  const deliver = dedupeBy(
    brief.deliverables
      .map((item) => ({
        id: item.id,
        text: stripFactClauses(
          clientText(item.text, ["deliverable", "deliverables", "outcome", "outcomes"]),
        ),
      }))
      .filter((item) => item.text)
      .filter((item) => !isPureBudgetLine(item.text))
      .filter((item) => !isPureDeadlineLine(item.text))
      .filter((item) => !isPurePagesLine(item.text))
      .filter((item) => !isBareFactLine(item.text))
      .filter((item) => !/\?\s*$/.test(item.text))
      .filter(
        (item) =>
          !/^(?:how|what|who|when|where|why|do|does|can|could|should|would|is|are)\b/i.test(
            item.text,
          ),
      ),
    (item) => item.text,
  );

  // Counts describe the real brief state. The cards above may collapse
  // duplicate wording, but the summary never reports zero open items while
  // open items still exist.
  const open = brief.unclear.length + brief.missing.length;
  const projectTitle = cleanText(options.projectTitle || "");

  return {
    title: projectTitle || "Your project summary",
    projectTitle,
    preparedBy: cleanText(options.preparedBy || ""),
    preparedFor: cleanText(options.preparedFor || ""),
    dateLabel: formatDate(options.date ?? new Date()),
    glance: {
      sentence: glanceSentence(brief.confirmed.length, brief.unclear.length, brief.missing.length),
      facts,
    },
    agreed,
    needsCheck,
    stillNeed,
    deliver,
    nextSteps: nextSteps(open),
    counts: {
      agreed: brief.confirmed.length,
      needsCheck: brief.unclear.length,
      stillNeed: brief.missing.length,
      open,
    },
  };
}

/** Safe filename: BriefReady-<project-title>-summary.pdf */
export function summaryFilename(projectTitle?: string): string {
  const base =
    normalise(projectTitle || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "project";
  return `BriefReady-${base}-summary.pdf`;
}

/** PDF document metadata title. */
export function summaryDocumentTitle(projectTitle?: string): string {
  const title = cleanText(projectTitle || "");
  return title ? `${title} — Project summary` : "Project summary";
}
