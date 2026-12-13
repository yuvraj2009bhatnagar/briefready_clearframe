import { useState } from "react";
import type { FormEvent } from "react";
import {
  AlertTriangle,
  CalendarPlus,
  Check,
  CheckCircle2,
  CircleHelp,
  CircleX,
  Mic,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { BriefItem, SectionKey } from "../types";
import { quoteIsVerified } from "../lib/brief";

interface BriefItemCardProps {
  section: SectionKey;
  item: BriefItem;
  original: string;
  mic?: boolean;
  onUpdate: (patch: Partial<BriefItem>) => void;
  onDelete: () => void;
  onMove: (to: SectionKey) => void;
  onCalendar?: () => void;
}

function BriefItemCard({
  section,
  item,
  original,
  mic = false,
  onUpdate,
  onDelete,
  onMove,
  onCalendar,
}: BriefItemCardProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.text);
  const [draftQuote, setDraftQuote] = useState(item.quote);
  const [error, setError] = useState<string | null>(null);
  const verified = quoteIsVerified(item.quote, original);
  const grid = section === "confirmed";

  const beginEdit = () => {
    setDraftText(item.text);
    setDraftQuote(item.quote);
    setError(null);
    setEditing(true);
  };

  const save = () => {
    if (!draftText.trim()) {
      setError("Add some text before saving.");
      return;
    }
    if (section !== "missing" && draftQuote.trim() && !quoteIsVerified(draftQuote, original)) {
      setError("That quote is not in the original request. Copy it exactly, or leave it blank.");
      return;
    }
    onUpdate({ text: draftText.trim(), quote: section === "missing" ? "" : draftQuote.trim() });
    setError(null);
    setEditing(false);
  };

  const quoteLine = () => {
    if (section === "missing") {
      return (
        <p className="text-xs italic text-muted">
          client said: <span className="not-italic opacity-80">(not mentioned)</span>
        </p>
      );
    }
    if (!item.quote) {
      return (
        <p className="flex items-center gap-1 text-xs italic text-muted">
          <AlertTriangle size={11} className="text-amber" aria-hidden="true" />
          No verified quote yet
        </p>
      );
    }
    return (
      <p className="text-xs italic leading-relaxed text-muted">
        {section === "unclear" && <span className="not-italic">client said: </span>}“{item.quote}”
        <span
          className={`ml-1 inline-flex translate-y-px items-center ${
            verified ? "text-mint" : "text-crimson"
          }`}
          title={verified ? "Verified against the original request" : "Quote not found in the original request"}
        >
          {verified ? (
            <CheckCircle2 size={11} aria-label="Verified quote" />
          ) : (
            <AlertTriangle size={11} aria-label="Unverified quote" />
          )}
        </span>
      </p>
    );
  };

  return (
    <article
      className={`neu-well group relative flex flex-col gap-2 rounded-2xl ${
        grid ? "p-4" : "p-3.5"
      } ${mic ? "animate-flash ring-1 ring-cobalt/30" : ""}`}
    >
      {mic && (
        <span className="absolute -top-2 left-3 inline-flex items-center gap-1 rounded-full bg-cobalt px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wider text-white shadow-soft">
          <Mic size={8} />
          Voice
        </span>
      )}

      {editing ? (
        <div className="flex flex-col gap-2">
          <label className="sr-only" htmlFor={`edit-text-${item.id}`}>
            Edit item text
          </label>
          <textarea
            id={`edit-text-${item.id}`}
            value={draftText}
            onChange={(event) => setDraftText(event.target.value)}
            rows={2}
            autoFocus
            className="w-full resize-none rounded-lg border border-ink/10 bg-transparent px-2 py-1.5 text-sm font-semibold leading-snug text-ink outline-none focus:border-cobalt/40 focus:bg-white/20 focus:ring-2 focus:ring-cobalt/20"
          />
          {section !== "missing" && (
            <div>
              <label className="sr-only" htmlFor={`edit-quote-${item.id}`}>
                Exact client quote
              </label>
              <input
                id={`edit-quote-${item.id}`}
                value={draftQuote}
                onChange={(event) => setDraftQuote(event.target.value)}
                placeholder="Exact client quote (optional)"
                className="w-full rounded-lg border border-ink/10 bg-transparent px-2 py-1.5 text-xs italic text-muted outline-none placeholder:not-italic placeholder:text-ink-faint/70 focus:border-cobalt/40 focus:bg-white/20 focus:ring-2 focus:ring-cobalt/20"
              />
              {draftQuote.trim() && (
                <p
                  className={`mt-1 flex items-center gap-1 text-[10px] ${
                    quoteIsVerified(draftQuote, original) ? "text-mint" : "text-crimson"
                  }`}
                >
                  {quoteIsVerified(draftQuote, original) ? <Check size={10} /> : <AlertTriangle size={10} />}
                  {quoteIsVerified(draftQuote, original)
                    ? "Found in the original request"
                    : "Not found in the original request"}
                </p>
              )}
            </div>
          )}
          {error && (
            <p role="alert" className="text-[10px] leading-relaxed text-crimson">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-white/30 hover:text-ink"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              className="clay-cobalt inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white"
            >
              <Check size={12} />
              Save
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={beginEdit}
              className="min-w-0 flex-1 rounded text-left text-sm font-semibold leading-snug text-ink transition hover:text-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
              aria-label={`Edit item: ${item.text}`}
              title="Edit this item"
            >
              {item.text}
            </button>
            <div className="flex shrink-0 items-center gap-0.5 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button
                type="button"
                onClick={beginEdit}
                className="grid h-6 w-6 place-items-center rounded-md text-ink-faint transition hover:bg-white/40 hover:text-ink"
                aria-label={`Edit item: ${item.text}`}
              >
                <Pencil size={11} />
              </button>
              <button
                type="button"
                onClick={onDelete}
                className="grid h-6 w-6 place-items-center rounded-md text-ink-faint transition hover:bg-crimson-50 hover:text-crimson"
                aria-label={`Delete item: ${item.text}`}
              >
                <Trash2 size={11} />
              </button>
            </div>
          </div>

          {quoteLine()}

          <div
            className={`mt-auto flex items-center gap-2 border-t border-ink/5 pt-1.5 transition ${
              onCalendar
                ? "justify-end opacity-100"
                : "justify-between opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
            }`}
          >
            {onCalendar ? (
              <button
                type="button"
                onClick={onCalendar}
                className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-[10px] font-bold uppercase tracking-wider text-cobalt transition hover:bg-cobalt/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                aria-label={`Add ${item.text} to Google Calendar`}
                title="Add this deadline to Google Calendar"
              >
                <CalendarPlus size={12} aria-hidden="true" />
                Add to Google Calendar
              </button>
            ) : (
              <>
                <label className="sr-only" htmlFor={`move-${item.id}`}>
                  Move item to another section
                </label>
                <select
                  id={`move-${item.id}`}
                  value={section}
                  onChange={(event) => onMove(event.target.value as SectionKey)}
                  className="rounded-md border-0 bg-transparent py-0.5 pl-0 pr-4 text-[9px] font-bold uppercase tracking-wider text-ink-faint outline-none transition hover:text-ink focus:bg-white/30 focus:text-ink"
                  aria-label={`Move ${item.text} to another section`}
                >
                  <option value="confirmed">Confirmed</option>
                  <option value="unclear">Unclear</option>
                  <option value="missing">Missing</option>
                </select>
                <span className="text-[9px] font-medium text-ink-faint">Reclassify</span>
              </>
            )}
          </div>
        </>
      )}
    </article>
  );
}

interface AddItemFormProps {
  section: SectionKey;
  original: string;
  onAdd: (text: string, quote: string) => void;
  onClose: () => void;
}

function AddItemForm({ section, original, onAdd, onClose }: AddItemFormProps) {
  const [text, setText] = useState("");
  const [quote, setQuote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setError("Add a short description first.");
      return;
    }
    if (section !== "missing" && quote.trim() && !quoteIsVerified(quote, original)) {
      setError("That quote is not in the original request. Copy it exactly, or leave it blank.");
      return;
    }
    onAdd(text.trim(), section === "missing" ? "" : quote.trim());
    setText("");
    setQuote("");
    setError(null);
    onClose();
  };

  return (
    <form onSubmit={submit} className="neu-well rounded-2xl p-3">
      <label htmlFor={`new-text-${section}`} className="sr-only">
        New item text
      </label>
      <input
        id={`new-text-${section}`}
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Add a short, neutral item…"
        autoFocus
        className="input-well w-full px-2.5 py-2 text-xs text-ink"
      />
      {section !== "missing" && (
        <>
          <label htmlFor={`new-quote-${section}`} className="sr-only">
            Exact client quote
          </label>
          <input
            id={`new-quote-${section}`}
            value={quote}
            onChange={(event) => setQuote(event.target.value)}
            placeholder="Exact quote from the request (optional)"
            className="input-well mt-2 w-full px-2.5 py-2 text-[11px] text-ink"
          />
          {quote.trim() && (
            <p className={`mt-1 text-[10px] ${quoteIsVerified(quote, original) ? "text-mint" : "text-crimson"}`}>
              {quoteIsVerified(quote, original)
                ? "Quote found — it will be marked verified."
                : "Quote not found in the original request."}
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-[10px] leading-relaxed text-crimson">
          {error}
        </p>
      )}
      <div className="mt-2 flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg px-2 py-1 text-[11px] font-semibold text-muted transition hover:bg-white/30 hover:text-ink"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="clay-cobalt inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold text-white"
        >
          <Check size={12} />
          Add item
        </button>
      </div>
    </form>
  );
}

interface BriefSectionProps {
  section: SectionKey;
  title: string;
  description: string;
  items: BriefItem[];
  original: string;
  micIds?: Set<string>;
  layout?: "grid" | "stack";
  onUpdate: (id: string, patch: Partial<BriefItem>) => void;
  onDelete: (id: string) => void;
  onMove: (id: string, to: SectionKey) => void;
  onAdd: (text: string, quote: string) => void;
  onCalendar?: (item: BriefItem) => void;
}

export function BriefSection({
  section,
  title,
  description,
  items,
  original,
  micIds,
  layout = "stack",
  onUpdate,
  onDelete,
  onMove,
  onAdd,
  onCalendar,
}: BriefSectionProps) {
  const [adding, setAdding] = useState(false);
  const grid = layout === "grid";

  const addButton = (
    <button
      type="button"
      onClick={() => setAdding((value) => !value)}
      className="clay-cobalt inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white transition-transform hover:-translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
      aria-expanded={adding}
    >
      {adding ? <X size={12} /> : <Plus size={12} />}
      {adding ? "Close" : "Add item"}
    </button>
  );

  return (
    <section
      id={`${section}-section`}
      className="glass-surface flex scroll-mt-28 flex-col gap-4 rounded-3xl p-5 sm:p-6"
      aria-labelledby={`${section}-heading`}
    >
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {section === "confirmed" && (
            <CheckCircle2 size={20} className="text-mint" aria-hidden="true" />
          )}
          <h2
            id={`${section}-heading`}
            className={`font-headline font-bold text-ink ${grid ? "text-lg" : "text-base"}`}
          >
            {title}
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {section === "unclear" && (
            <span className="clay-pill-amber inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-amber">
              <CircleHelp size={12} aria-hidden="true" />
              Unclear
            </span>
          )}
          {section === "missing" && (
            <span className="clay-pill-crimson inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-crimson">
              <CircleX size={12} aria-hidden="true" />
              Missing
            </span>
          )}
          {addButton}
        </div>
      </header>

      <p className="-mt-1 text-xs leading-relaxed text-muted">{description}</p>

      <div className={`grid gap-3 ${grid ? "grid-cols-1 md:grid-cols-3 md:gap-4" : "grid-cols-1"}`}>
        {items.map((item) => (
          <BriefItemCard
            key={item.id}
            section={section}
            item={item}
            original={original}
            mic={micIds?.has(item.id) ?? false}
            onUpdate={(patch) => onUpdate(item.id, patch)}
            onDelete={() => onDelete(item.id)}
            onMove={(to) => onMove(item.id, to)}
            onCalendar={onCalendar ? () => onCalendar(item) : undefined}
          />
        ))}
        {!items.length && (
          <div
            className={`flex min-h-[92px] flex-col items-center justify-center rounded-2xl border border-dashed border-ink/15 px-3 py-5 text-center ${
              grid ? "md:col-span-3" : ""
            }`}
          >
            <p className="text-xs text-muted">
              {section === "confirmed"
                ? "Nothing is clearly confirmed yet."
                : section === "unclear"
                  ? "No vague wording found yet."
                  : "No missing decisions found yet."}
            </p>
            <p className="mt-0.5 text-[10px] text-ink-faint">Add one when you see it.</p>
          </div>
        )}
      </div>

      {adding && (
        <AddItemForm
          section={section}
          original={original}
          onAdd={onAdd}
          onClose={() => setAdding(false)}
        />
      )}
    </section>
  );
}
