import type { ClientSummary } from "./buildClientSummary";

/**
 * The PDF renderer is the primary path. If a browser blocks it, this opens the
 * same summary as a clean, print-optimised page and calls window.print().
 */

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}

function factHtml(summary: ClientSummary): string {
  if (!summary.glance.facts.length) return "";
  return `<div class="facts">${summary.glance.facts
    .map(
      (fact) =>
        `<div class="fact"><span class="fact-label">${escapeHtml(
          fact.label,
        )}</span><span class="fact-value">${escapeHtml(fact.value)}</span></div>`,
    )
    .join("")}</div>`;
}

function sectionHeader(
  tone: string,
  symbol: string,
  title: string,
  intro: string,
): string {
  return `<div class="section-head tone-${tone}"><span class="symbol">${escapeHtml(
    symbol,
  )}</span><div><h2>${escapeHtml(title)}</h2><p class="intro">${escapeHtml(
    intro,
  )}</p></div></div>`;
}

function quoteHtml(label: string | undefined, quote: string): string {
  if (!quote) return "";
  return `<p class="quote"><span class="quote-label">${escapeHtml(
    label || "You said",
  )}:</span> &ldquo;${escapeHtml(quote)}&rdquo;</p>`;
}

function agreedHtml(summary: ClientSummary): string {
  if (!summary.agreed.length) return "";
  return `<section>${sectionHeader(
    "mint",
    "✓",
    "What we've agreed",
    "These are the things we both understand the same way.",
  )}${summary.agreed
    .map(
      (item) =>
        `<div class="card tone-mint"><p>${escapeHtml(
          item.text,
        )}</p>${quoteHtml(item.quoteLabel, item.quote || "")}</div>`,
    )
    .join("")}</section>`;
}

function checkHtml(summary: ClientSummary): string {
  if (!summary.needsCheck.length) return "";
  return `<section>${sectionHeader(
    "amber",
    "!",
    "A few things to double-check",
    "You mentioned these, but one quick detail will help us lock them in.",
  )}${summary.needsCheck
    .map(
      (item) =>
        `<div class="card tone-amber"><p>${escapeHtml(
          item.text,
        )}</p>${quoteHtml(item.quoteLabel, item.quote || "")}<p class="question"><span>Quick question:</span> ${escapeHtml(
          item.question,
        )}</p></div>`,
    )
    .join("")}</section>`;
}

function stillNeedHtml(summary: ClientSummary): string {
  if (!summary.stillNeed.length) return "";
  return `<section>${sectionHeader(
    "coral",
    "?",
    "What we still need from you",
    "A few decisions are still open. You can answer below or reply by email.",
  )}${summary.stillNeed
    .map(
      (item) =>
        `<div class="card tone-coral"><p>${escapeHtml(
          item.question,
        )}</p><div class="answer"><span>Your answer</span><i></i></div></div>`,
    )
    .join("")}</section>`;
}

function deliverHtml(summary: ClientSummary): string {
  if (!summary.deliver.length) return "";
  return `<section>${sectionHeader(
    "cobalt",
    "→",
    "What you'll receive",
    "Here's what we'll hand over when the work is done.",
  )}<div class="deliver">${summary.deliver
    .map(
      (item) =>
        `<div class="deliver-row"><span class="tick">✓</span><p>${escapeHtml(
          item.text,
        )}</p></div>`,
    )
    .join("")}</div></section>`;
}

function nextHtml(summary: ClientSummary): string {
  return `<section>${sectionHeader(
    "cobalt",
    "3",
    "What happens next",
    "Three simple steps from here.",
  )}<div class="next">${summary.nextSteps
    .map(
      (step, index) =>
        `<div class="step"><span class="step-num">${index + 1}</span><p>${escapeHtml(
          step,
        )}</p></div>`,
    )
    .join("")}<div class="approval"><div><span>Approved by</span><i></i></div><div><span>Date</span><i></i></div></div></div></section>`;
}

function buildPrintSummaryHtml(summary: ClientSummary): string {
  const meta = [
    summary.preparedFor
      ? `<div><span>Prepared for</span><strong>${escapeHtml(summary.preparedFor)}</strong></div>`
      : "",
    summary.preparedBy
      ? `<div><span>Prepared by</span><strong>${escapeHtml(summary.preparedBy)}</strong></div>`
      : "",
    `<div><span>Date</span><strong>${escapeHtml(summary.dateLabel)}</strong></div>`,
  ].join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(summary.title)}</title>
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    background: #fbf7f1;
    color: #1e2433;
    font-family: "Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
    font-size: 11pt;
    line-height: 1.5;
  }
  .page { max-width: 720px; margin: 0 auto; padding: 36px 28px 48px; }
  .top-bar { height: 6px; background: #2546c7; border-radius: 0 0 4px 4px; margin: -36px -28px 28px; }
  .eyebrow { font-size: 8pt; letter-spacing: .18em; text-transform: uppercase; color: #2546c7; font-weight: 700; margin: 0 0 8px; }
  h1 { font-size: 23pt; line-height: 1.2; margin: 0 0 10px; }
  .meta { display: flex; flex-wrap: wrap; gap: 8px 26px; margin: 0 0 14px; }
  .meta span, .fact-label, .approval span { display: block; font-size: 7.5pt; letter-spacing: .09em; text-transform: uppercase; color: #596070; margin-bottom: 2px; }
  .meta strong { font-size: 10pt; }
  hr { border: 0; border-top: 1px solid #e4dcd0; margin: 0 0 18px; }
  .glance { font-size: 11pt; margin: 0 0 14px; }
  .facts { display: flex; gap: 8px; flex-wrap: wrap; }
  .fact { flex: 1 1 130px; background: #fff; border: 1px solid #e4dcd0; border-radius: 10px; padding: 9px 10px; }
  .fact-value { font-size: 12pt; font-weight: 700; }
  section { margin-top: 20px; }
  .section-head { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 8px; break-after: avoid; page-break-after: avoid; }
  .symbol { width: 18px; height: 18px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; font-size: 9pt; font-weight: 700; border: 1px solid currentColor; flex: 0 0 auto; margin-top: 2px; }
  .tone-mint .symbol { background: #e7f4ec; color: #1e6b48; border-color: #bfdfc9; }
  .tone-amber .symbol { background: #fff3da; color: #7a4b00; border-color: #edd3a0; }
  .tone-coral .symbol { background: #fce9e3; color: #9e3b2b; border-color: #f0c3b6; }
  .tone-cobalt .symbol { background: #e9eefc; color: #1f3fa8; border-color: #c7d3f4; }
  h2 { font-size: 14pt; margin: 0; line-height: 1.25; }
  .intro { margin: 2px 0 0; font-size: 9.5pt; color: #596070; }
  .card { background: #fff; border: 1px solid #e4dcd0; border-left: 3px solid #e4dcd0; border-radius: 10px; padding: 10px 12px; margin-bottom: 7px; break-inside: avoid; page-break-inside: avoid; }
  .tone-mint.card { border-left-color: #2c7a55; }
  .tone-amber.card { border-left-color: #b7791f; }
  .tone-coral.card { border-left-color: #bc4b37; }
  .card p { margin: 0; }
  .quote { margin-top: 4px !important; font-size: 9.5pt; color: #596070; }
  .quote-label { font-weight: 600; }
  .tone-mint .quote-label { color: #1e6b48; }
  .tone-amber .quote-label { color: #7a4b00; }
  .question { margin-top: 6px !important; font-weight: 600; }
  .question span { color: #7a4b00; }
  .answer { display: flex; align-items: flex-end; gap: 7px; margin-top: 10px; }
  .answer span { font-size: 8pt; color: #596070; white-space: nowrap; }
  .answer i { display: block; flex: 1; height: 12px; border-bottom: 1px solid #d8cfc2; }
  .deliver { background: #e9eefc; border: 1px solid #c7d3f4; border-radius: 11px; padding: 11px 12px; }
  .deliver-row { display: flex; align-items: flex-start; gap: 8px; margin-bottom: 7px; break-inside: avoid; }
  .deliver-row:last-child { margin-bottom: 0; }
  .tick { width: 14px; height: 14px; border-radius: 50%; background: #2546c7; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 8pt; font-weight: 700; flex: 0 0 auto; margin-top: 2px; }
  .deliver-row p { margin: 0; }
  .next { background: #fff; border: 1px solid #e4dcd0; border-radius: 11px; padding: 12px; }
  .step { display: flex; align-items: flex-start; gap: 9px; margin-bottom: 8px; break-inside: avoid; }
  .step p { margin: 0; }
  .step-num { width: 18px; height: 18px; border-radius: 50%; background: #2546c7; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 9pt; font-weight: 700; flex: 0 0 auto; margin-top: 1px; }
  .approval { display: flex; gap: 20px; border-top: 1px solid #e4dcd0; padding-top: 10px; margin-top: 6px; }
  .approval div { flex: 1; }
  .approval i { display: block; height: 1px; background: #cfc6ba; margin-top: 13px; }
  footer { display: flex; justify-content: space-between; border-top: 1px solid #e4dcd0; margin-top: 24px; padding-top: 7px; color: #596070; font-size: 8.5pt; }
  @media print {
    @page { size: A4; margin: 16mm; }
    body { background: #fff; font-size: 10.5pt; }
    .page { max-width: none; padding: 0; }
    .top-bar { margin: 0 0 22px; }
    section { break-inside: auto; }
  }
</style>
</head>
<body>
  <main class="page">
    <div class="top-bar"></div>
    <p class="eyebrow">Project summary</p>
    <h1>${escapeHtml(summary.title)}</h1>
    <div class="meta">${meta}</div>
    <hr />
    <p class="glance">${escapeHtml(summary.glance.sentence)}</p>
    ${factHtml(summary)}
    ${agreedHtml(summary)}
    ${checkHtml(summary)}
    ${stillNeedHtml(summary)}
    ${deliverHtml(summary)}
    ${nextHtml(summary)}
    <footer><span>Prepared with BriefReady</span></footer>
  </main>
</body>
</html>`;
}

export function printClientSummary(summary: ClientSummary): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  const html = buildPrintSummaryHtml(summary);

  try {
    const popup = window.open("", "_blank", "width=900,height=1000");
    if (popup) {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      window.setTimeout(() => {
        try {
          popup.print();
        } catch {
          // The user can still print from the opened tab.
        }
      }, 350);
      return true;
    }
  } catch {
    // Fall through to the hidden iframe.
  }

  try {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);
    const frameWindow = iframe.contentWindow;
    const frameDocument = frameWindow?.document;
    if (!frameWindow || !frameDocument) {
      iframe.remove();
      return false;
    }
    frameDocument.open();
    frameDocument.write(html);
    frameDocument.close();
    window.setTimeout(() => {
      try {
        frameWindow.focus();
        frameWindow.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1000);
      }
    }, 350);
    return true;
  } catch {
    return false;
  }
}
