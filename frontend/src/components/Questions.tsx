import { useState } from "react";
import { Check, ClipboardList, Pencil } from "lucide-react";
import type { Brief } from "../types";

interface QuestionsProps {
  brief: Brief;
  onUpdate: (id: string, text: string) => void;
  onCopy: () => void;
}

export function Questions({ brief, onUpdate, onCopy }: QuestionsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");

  const start = (id: string, text: string) => {
    setEditingId(id);
    setDraft(text);
  };

  const save = (id: string) => {
    if (draft.trim()) onUpdate(id, draft.trim());
    setEditingId(null);
  };

  return (
    <section
      className="glass-surface flex flex-col gap-4 rounded-3xl p-5 sm:p-6"
      aria-labelledby="questions-heading"
    >
      <header className="flex items-center justify-between gap-2">
        <h2 id="questions-heading" className="font-headline text-base font-bold text-ink">
          Questions for the Client
        </h2>
        <div className="flex items-center gap-1.5">
          <span className="clay-pill-amber rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums text-amber">
            {brief.questions.length}
          </span>
          <button
            type="button"
            onClick={onCopy}
            className="icon-button !h-7 !w-7"
            aria-label="Copy all client questions"
            title="Copy all questions"
          >
            <ClipboardList size={13} />
          </button>
        </div>
      </header>

      <ol className="flex flex-col gap-2.5 text-sm text-ink">
        {brief.questions.map((question, index) => (
          <li key={question.id} className="group flex items-start gap-2.5 leading-relaxed">
            <span className="mt-px w-4 shrink-0 text-sm font-bold tabular-nums text-cobalt">
              {index + 1}.
            </span>
            {editingId === question.id ? (
              <div className="mt-1 min-w-0 flex-1">
                <label className="sr-only" htmlFor={`question-${question.id}`}>
                  Edit question
                </label>
                <textarea
                  id={`question-${question.id}`}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={2}
                  autoFocus
                  className="input-well w-full px-2.5 py-2 text-xs leading-relaxed text-ink"
                />
                <div className="mt-1.5 flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-md px-2 py-1 text-[10px] font-semibold text-muted transition hover:bg-white/30 hover:text-ink"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => save(question.id)}
                    className="clay-cobalt inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold text-white"
                  >
                    <Check size={10} />
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <span className="flex min-w-0 flex-1 items-start gap-2">
                <button
                  type="button"
                  onClick={() => start(question.id, question.text)}
                  className="min-w-0 flex-1 rounded text-left transition hover:text-cobalt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt"
                  aria-label={`Edit question: ${question.text}`}
                >
                  {question.text}
                </button>
                <button
                  type="button"
                  onClick={() => start(question.id, question.text)}
                  className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md text-ink-faint opacity-100 transition hover:bg-white/40 hover:text-ink sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                  aria-label={`Edit question: ${question.text}`}
                  tabIndex={-1}
                >
                  <Pencil size={11} />
                </button>
              </span>
            )}
          </li>
        ))}
        {!brief.questions.length && (
          <li className="list-none rounded-2xl border border-dashed border-ink/15 px-3 py-5 text-center text-xs text-muted">
            No open questions. Every important item is resolved or deferred.
          </li>
        )}
      </ol>

      {brief.questions.length > 0 && (
        <p className="mt-auto border-t border-ink/10 pt-3 text-[11px] text-muted">
          One specific question per open item. Click a question to edit it.
        </p>
      )}
    </section>
  );
}
