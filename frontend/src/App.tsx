import { useCallback, useEffect, useRef, useState } from "react";
import type { Brief, BriefItem, SectionKey, ToastState } from "./types";
import { AmbientBackground } from "./components/AmbientBackground";
import { CopyFallback } from "./components/CopyFallback";
import { EmptyResult } from "./components/EmptyResult";
import { ErrorState } from "./components/ErrorState";
import { InputScreen } from "./components/InputScreen";
import { LoadingState } from "./components/LoadingState";
import { NavBar } from "./components/NavBar";
import { ResultScreen } from "./components/ResultScreen";
import { Toast } from "./components/Toast";
import { SAMPLE_BRIEF, SAMPLE_REQUEST } from "./data/sample";
import { ApiError, generateBrief } from "./lib/api";
import {
  addItem,
  deleteItem,
  formatBrief,
  formatQuestions,
  moveItem,
  normalise,
  tidyBrief,
  toggleDeliverable,
  updateItem,
} from "./lib/brief";
import { copyText, legacyCopy } from "./lib/clipboard";

type Screen = "input" | "loading" | "result" | "error";
type Theme = "light" | "dark";

function cloneSample(): Brief {
  return JSON.parse(JSON.stringify(SAMPLE_BRIEF)) as Brief;
}

function initialTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export default function App() {
  const [screen, setScreen] = useState<Screen>("input");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [original, setOriginal] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);

  const requestSeq = useRef(0);
  const toastSeq = useRef(0);

  const notify = useCallback(
    (message: string, actionLabel?: string, action?: () => void) => {
      toastSeq.current += 1;
      setToast({ id: toastSeq.current, message, actionLabel, action });
    },
    [],
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [screen]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("briefready-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#070a19" : "#ffcba4");
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((value) => (value === "light" ? "dark" : "light"));
  }, []);

  const generate = useCallback(async () => {
    const text = input.trim();
    if (!text) return;
    requestSeq.current += 1;
    const sequence = requestSeq.current;
    setOriginal(text);
    setError("");
    setScreen("loading");

    try {
      const result = await generateBrief(text);
      if (sequence !== requestSeq.current) return;
      setBrief(tidyBrief(result));
      setScreen("result");
    } catch (caught) {
      if (sequence !== requestSeq.current) return;
      const isSample = normalise(text) === normalise(SAMPLE_REQUEST);
      if (isSample) {
        setBrief(cloneSample());
        setScreen("result");
        notify("The live service is unavailable, so the stored sample brief was loaded.");
        return;
      }
      const message =
        caught instanceof ApiError
          ? caught.message
          : "Something went wrong while building the brief. Your text is safe.";
      setError(message);
      setScreen("error");
    }
  }, [input, notify]);

  const resetToInput = useCallback(
    (clear = false) => {
      requestSeq.current += 1;
      setError("");
      setScreen("input");
      if (clear) {
        setBrief(null);
        setInput("");
        setOriginal("");
      }
    },
    [],
  );

  const loadSample = useCallback(() => {
    setInput(SAMPLE_REQUEST);
    setError("");
    setScreen("input");
  }, []);

  const copy = useCallback(
    async (text: string, message: string) => {
      const copied = await copyText(text);
      if (copied) {
        notify(message);
        return;
      }
      if (legacyCopy(text)) {
        notify(message);
        return;
      }
      setFallbackText(text);
    },
    [notify],
  );

  const copyBrief = useCallback(() => {
    if (!brief) return;
    void copy(formatBrief(brief, original), "Brief copied as clean Markdown.");
  }, [brief, original, copy]);

  const copyQuestions = useCallback(() => {
    if (!brief) return;
    void copy(formatQuestions(brief), "Client questions copied.");
  }, [brief, copy]);

  const updateOverview = (value: string) => {
    setBrief((current) => (current ? { ...current, overview: value } : current));
  };

  const updateBriefItem = (section: SectionKey, id: string, patch: Partial<BriefItem>) => {
    setBrief((current) => (current ? updateItem(current, section, id, patch) : current));
  };

  const removeBriefItem = (section: SectionKey, id: string) => {
    if (!brief) return;
    const previous = brief;
    const next = deleteItem(brief, section, id);
    setBrief(next);
    notify("Item deleted.", "Undo", () => setBrief(previous));
  };

  const moveBriefItem = (section: SectionKey, id: string, to: SectionKey) => {
    if (!brief || section === to) return;
    const previous = brief;
    const next = moveItem(brief, section, id, to);
    setBrief(next);
    notify(`Item moved to ${to[0].toUpperCase()}${to.slice(1)}.`, "Undo", () => setBrief(previous));
  };

  const addBriefItem = (section: SectionKey, text: string, quote: string) => {
    if (!brief) return;
    const previous = brief;
    const next = addItem(brief, section, text, quote);
    setBrief(next);
    notify(`Item added to ${section[0].toUpperCase()}${section.slice(1)}.`, "Undo", () => setBrief(previous));
  };

  const toggleItem = (id: string) => {
    setBrief((current) => (current ? toggleDeliverable(current, id) : current));
  };

  const updateQuestion = (id: string, text: string) => {
    setBrief((current) =>
      current
        ? {
            ...current,
            questions: current.questions.map((question) =>
              question.id === id ? { ...question, text } : question,
            ),
          }
        : current,
    );
  };

  const hasBriefItems = brief
    ? brief.confirmed.length + brief.unclear.length + brief.missing.length > 0
    : false;

  return (
    <div className="min-h-screen">
      <AmbientBackground quiet={screen === "loading"} />
      <NavBar
        mode={screen === "result" || screen === "error" ? "result" : screen === "loading" ? "loading" : "input"}
        theme={theme}
        onToggleTheme={toggleTheme}
        onHome={() => resetToInput(false)}
        onCopyQuestions={copyQuestions}
        onCopyBrief={copyBrief}
        onNewRequest={screen === "result" ? () => resetToInput(true) : undefined}
      />

      {screen === "input" && (
        <InputScreen
          value={input}
          onChange={setInput}
          onGenerate={() => void generate()}
          onLoadSample={loadSample}
          error={error || null}
        />
      )}

      {screen === "loading" && <LoadingState original={original} />}

      {screen === "error" && (
        <ErrorState
          message={error}
          original={input}
          onRetry={() => void generate()}
          onEdit={() => resetToInput(false)}
          onLoadSample={loadSample}
        />
      )}

      {screen === "result" && brief && hasBriefItems && (
        <ResultScreen
          brief={brief}
          original={original}
          onOverviewChange={updateOverview}
          onUpdateItem={updateBriefItem}
          onDeleteItem={removeBriefItem}
          onMoveItem={moveBriefItem}
          onAddItem={addBriefItem}
          onToggleDeliverable={toggleItem}
          onUpdateQuestion={updateQuestion}
          onCopyQuestions={copyQuestions}
        />
      )}

      {screen === "result" && brief && !hasBriefItems && (
        <EmptyResult
          overview={brief.overview}
          original={original}
          onLoadSample={loadSample}
          onEdit={() => resetToInput(false)}
        />
      )}

      <CopyFallback text={fallbackText ?? ""} open={Boolean(fallbackText)} onClose={() => setFallbackText(null)} />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
