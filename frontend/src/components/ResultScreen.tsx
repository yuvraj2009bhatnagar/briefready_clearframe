import { useRef, useState } from "react";
import type { Brief, BriefItem, SectionKey, VoiceStatus } from "../types";
import { useGsapReveal } from "../hooks/useGsapReveal";
import { isDeadlineOrResponsibility } from "../lib/brief";
import { BriefSection } from "./BriefSection";
import { CalendarDialog } from "./CalendarDialog";
import { Deliverables } from "./Deliverables";
import { OriginalRequest } from "./OriginalRequest";
import { OverviewCard } from "./OverviewCard";
import { Questions } from "./Questions";
import { ScoreSnapshot } from "./ScoreSnapshot";
import { VoicePanel } from "./VoicePanel";

interface ResultScreenProps {
  brief: Brief;
  original: string;
  micIds: Set<string>;
  voiceStatus: VoiceStatus;
  canUndo: boolean;
  onOverviewChange: (value: string) => void;
  onUpdateItem: (section: SectionKey, id: string, patch: Partial<BriefItem>) => void;
  onDeleteItem: (section: SectionKey, id: string) => void;
  onMoveItem: (section: SectionKey, id: string, to: SectionKey) => void;
  onAddItem: (section: SectionKey, text: string, quote: string) => void;
  onToggleDeliverable: (id: string) => void;
  onUpdateQuestion: (id: string, text: string) => void;
  onCopyQuestions: () => void;
  onTalk: () => void;
  onTranscript: () => void;
  onUndo: () => void;
}

export function ResultScreen({
  brief,
  original,
  micIds,
  voiceStatus,
  canUndo,
  onOverviewChange,
  onUpdateItem,
  onDeleteItem,
  onMoveItem,
  onAddItem,
  onToggleDeliverable,
  onUpdateQuestion,
  onCopyQuestions,
  onTalk,
  onTranscript,
  onUndo,
}: ResultScreenProps) {
  const rootRef = useRef<HTMLElement | null>(null);
  useGsapReveal(rootRef, []);
  const [calendarItem, setCalendarItem] = useState<BriefItem | null>(null);

  const sectionOf = (id: string): SectionKey | null => {
    if (brief.confirmed.some((item) => item.id === id)) return "confirmed";
    if (brief.unclear.some((item) => item.id === id)) return "unclear";
    if (brief.missing.some((item) => item.id === id)) return "missing";
    return null;
  };

  return (
    <>
    <main ref={rootRef} className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">
      <section
        aria-label="Project overview and scope summary"
        className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12"
      >
        <div data-gsap="card" data-tour="overview" className="lg:col-span-8">
          <OverviewCard value={brief.overview} onChange={onOverviewChange} />
        </div>
        <div data-gsap="card" data-tour="scope" className="lg:col-span-4">
          <ScoreSnapshot brief={brief} />
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-8">
          <div data-gsap="card" data-tour="confirmed">
            <BriefSection
              section="confirmed"
              title="Confirmed Requirements"
              description="Stated clearly and specifically, with the client's exact words."
              items={brief.confirmed}
              original={original}
              micIds={micIds}
              layout="grid"
              onUpdate={(id, patch) => onUpdateItem("confirmed", id, patch)}
              onDelete={(id) => onDeleteItem("confirmed", id)}
              onMove={(id, to) => onMoveItem("confirmed", id, to)}
              onAdd={(text, quote) => onAddItem("confirmed", text, quote)}
            />
          </div>

          <div data-gsap="card" data-tour="gaps" className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
            <BriefSection
              section="unclear"
              title="Unclear / To Be Confirmed"
              description="Mentioned, but still depends on taste, timing, or scope."
              items={brief.unclear}
              original={original}
              micIds={micIds}
              onUpdate={(id, patch) => onUpdateItem("unclear", id, patch)}
              onDelete={(id) => onDeleteItem("unclear", id)}
              onMove={(id, to) => onMoveItem("unclear", id, to)}
              onAdd={(text, quote) => onAddItem("unclear", text, quote)}
            />
            <BriefSection
              section="missing"
              title="Missing Decisions"
              description="A decision this project needs that the client never mentioned."
              items={brief.missing}
              original={original}
              micIds={micIds}
              onUpdate={(id, patch) => onUpdateItem("missing", id, patch)}
              onDelete={(id) => onDeleteItem("missing", id)}
              onMove={(id, to) => onMoveItem("missing", id, to)}
              onAdd={(text, quote) => onAddItem("missing", text, quote)}
            />
          </div>

          <div data-gsap="card" data-tour="actions" className="grid grid-cols-1 items-stretch gap-6 md:grid-cols-2">
            <Deliverables brief={brief} onToggle={onToggleDeliverable} />
            <Questions brief={brief} onUpdate={onUpdateQuestion} onCopy={onCopyQuestions} />
          </div>

          <BriefSection
            section="missing"
            title="Deadline & Responsibilities"
            description="Timing and ownership items surfaced from Confirmed and Missing."
            items={[
              ...brief.confirmed.filter((item) =>
                isDeadlineOrResponsibility(item.text, item.quote)
              ),
              ...brief.missing.filter((item) =>
                isDeadlineOrResponsibility(item.text)
              ),
            ]}
            original={original}
            micIds={micIds}
            layout="stack"
            onUpdate={(id, patch) => {
              const source = sectionOf(id);
              if (source) onUpdateItem(source, id, patch);
            }}
            onDelete={(id) => {
              const source = sectionOf(id);
              if (source) onDeleteItem(source, id);
            }}
            onMove={(id, to) => {
              const source = sectionOf(id);
              if (source) onMoveItem(source, id, to);
            }}
            onAdd={(text, quote) => onAddItem("missing", text, quote)}
            onCalendar={(item) => setCalendarItem(item)}
          />
        </div>

        <aside data-gsap="card" className="flex flex-col gap-6 lg:sticky lg:top-24 lg:col-span-4">
          <div data-tour="original">
            <OriginalRequest original={original} brief={brief} />
          </div>
          <VoicePanel
            brief={brief}
            status={voiceStatus}
            canUndo={canUndo}
            onOpen={onTalk}
            onTranscript={onTranscript}
            onUndo={onUndo}
          />
        </aside>
      </div>
    </main>

    {calendarItem && (
      <CalendarDialog item={calendarItem} onClose={() => setCalendarItem(null)} />
    )}
    </>
  );
}
