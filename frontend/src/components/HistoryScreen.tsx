import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUpDown,
  CheckCircle2,
  CircleHelp,
  CircleX,
  Clock,
  FolderOpen,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { HistorySummary } from "../types";
import { ApiError, deleteHistoryItem, listHistory } from "../lib/api";
import { useGsapReveal } from "../hooks/useGsapReveal";

interface HistoryScreenProps {
  onOpenBrief: (id: string) => void;
  onNewBrief: () => void;
  onNotice: (message: string) => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}

export function HistoryScreen({ onOpenBrief, onNewBrief, onNotice }: HistoryScreenProps) {
  const [items, setItems] = useState<HistorySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "missing" | "confirmed">("all");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const rootRef = useRef<HTMLElement | null>(null);
  useGsapReveal(rootRef, []);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listHistory({ q: query.trim() || undefined, filter, sort });
      setItems(data);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : "Could not load saved briefs.");
    } finally {
      setLoading(false);
    }
  }, [filter, query, sort]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchItems();
    }, 180);
    return () => window.clearTimeout(timer);
  }, [fetchItems]);

  const handleDelete = async (id: string) => {
    try {
      await deleteHistoryItem(id);
      setItems((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteId(null);
      onNotice("Brief deleted from your history.");
    } catch (caught) {
      onNotice(caught instanceof ApiError ? caught.message : "Could not delete brief.");
    }
  };

  return (
    <main ref={rootRef} className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-8 sm:px-8">
      <div data-gsap="hero" className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-headline text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Saved Briefs
          </h1>
          <p className="mt-1 text-xs text-muted sm:text-sm">
            Every brief you generate and edit is saved privately to your account.
          </p>
        </div>
        <button
          type="button"
          onClick={onNewBrief}
          className="clay-primary inline-flex items-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold text-white transition-transform hover:-translate-y-px"
        >
          <Plus size={15} />
          New brief
        </button>
      </div>

      <section data-gsap="card" className="glass-surface flex flex-wrap items-center gap-3 rounded-3xl p-4">
        <div className="relative min-w-[200px] flex-1">
          <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search briefs by title or request…"
            className="input-well w-full py-2 pl-9 pr-3 text-xs text-ink sm:text-sm"
            aria-label="Search saved briefs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ["all", "All"],
              ["missing", "Has missing"],
              ["confirmed", "All confirmed"],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                filter === key
                  ? "clay-cobalt text-white"
                  : "neu-well text-ink-soft hover:text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setSort((prev) => (prev === "newest" ? "oldest" : "newest"))}
          className="ghost-button !rounded-full"
          title="Toggle sort order"
        >
          <ArrowUpDown size={13} />
          {sort === "newest" ? "Newest first" : "Oldest first"}
        </button>
      </section>

      {error && (
        <div role="alert" className="clay-pill-crimson rounded-2xl px-4 py-3 text-xs font-semibold text-crimson">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="glass-surface rounded-3xl p-5">
              <div className="skeleton h-4 w-2/3" />
              <div className="skeleton mt-3 h-3 w-full" />
              <div className="skeleton mt-2 h-3 w-4/5" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div data-gsap="card" className="glass-surface flex flex-col items-center justify-center rounded-3xl px-6 py-14 text-center">
          <span className="clay-pill-cobalt grid h-12 w-12 place-items-center rounded-2xl text-cobalt">
            <FolderOpen size={22} />
          </span>
          <h2 className="mt-4 font-headline text-lg font-bold text-ink">
            {query || filter !== "all" ? "No matching briefs found" : "No saved briefs yet"}
          </h2>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-muted">
            {query || filter !== "all"
              ? "Try clearing your search or filter to see all saved briefs."
              : "Generate your first project brief and it will automatically appear here."}
          </p>
          <button
            type="button"
            onClick={onNewBrief}
            className="clay-cobalt mt-5 inline-flex items-center gap-1.5 rounded-full px-5 py-2.5 text-xs font-semibold text-white"
          >
            <Plus size={14} />
            Create your first brief
          </button>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {items.map((item) => (
            <article
              key={item.id}
              data-gsap="card"
              className="clay-tile flex flex-col justify-between gap-4 rounded-3xl p-5"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <h2 className="font-headline text-base font-bold leading-snug text-ink line-clamp-2">
                    {item.title}
                  </h2>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-ink-faint">
                    <Clock size={11} />
                    {formatDate(item.updated_at)}
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">
                  “{item.original_text}”
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="clay-pill-mint inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-mint">
                    <CheckCircle2 size={10} />
                    {item.confirmed_count}
                  </span>
                  <span className="clay-pill-amber inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-amber">
                    <CircleHelp size={10} />
                    {item.unclear_count}
                  </span>
                  <span className="clay-pill-crimson inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold text-crimson">
                    <CircleX size={10} />
                    {item.missing_count}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {confirmDeleteId === item.id ? (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="rounded-full bg-crimson px-3 py-1.5 text-[11px] font-bold text-white"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-[11px] font-semibold text-ink-faint hover:text-ink"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="icon-button !h-8 !w-8 text-ink-faint hover:!text-crimson"
                        aria-label={`Delete ${item.title}`}
                        title="Delete brief"
                      >
                        <Trash2 size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBrief(item.id)}
                        className="clay-cobalt rounded-full px-3.5 py-1.5 text-xs font-semibold text-white"
                      >
                        Open
                      </button>
                    </>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
