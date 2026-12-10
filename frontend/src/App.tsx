import { useCallback, useEffect, useRef, useState } from "react";
import type {
  Brief,
  BriefItem,
  SectionKey,
  ToastState,
  User,
  VoicePatch,
  VoiceStatus,
} from "./types";
import { AccountScreen } from "./components/AccountScreen";
import { AmbientBackground } from "./components/AmbientBackground";
import { AuthScreen } from "./components/AuthScreen";
import { CopyFallback } from "./components/CopyFallback";
import { EmptyResult } from "./components/EmptyResult";
import { ErrorState } from "./components/ErrorState";
import { HistoryScreen } from "./components/HistoryScreen";
import { InputScreen } from "./components/InputScreen";
import { LoadingState } from "./components/LoadingState";
import { NavBar } from "./components/NavBar";
import { ResultScreen } from "./components/ResultScreen";
import { Toast } from "./components/Toast";
import { VoiceModal } from "./components/VoiceModal";
import { SAMPLE_REQUEST } from "./data/sample";
import {
  ApiError,
  generateBrief,
  getHistoryItem,
  getSession,
  logout,
  updateHistoryItem,
} from "./lib/api";
import { loadVoiceCapabilities } from "./hooks/useSpeech";
import {
  addItem,
  applyVoicePatches,
  deleteItem,
  ensureQuestions,
  formatBrief,
  formatQuestions,
  moveItem,
  tidyBrief,
  toggleDeliverable,
  updateItem,
} from "./lib/brief";
import { copyText, legacyCopy } from "./lib/clipboard";

type Screen = "input" | "loading" | "result" | "error" | "history" | "account";
type Theme = "light" | "dark";

function initialTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);

  const [screen, setScreen] = useState<Screen>("input");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [input, setInput] = useState("");
  const [brief, setBrief] = useState<Brief | null>(null);
  const [activeHistoryId, setActiveHistoryId] = useState<string | null>(null);
  const [original, setOriginal] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [fallbackText, setFallbackText] = useState<string | null>(null);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>("ready");
  const [voiceSessionKey, setVoiceSessionKey] = useState(0);
  const [micIds, setMicIds] = useState<Set<string>>(new Set());
  const [voiceUndo, setVoiceUndo] = useState<Brief | null>(null);

  const requestSeq = useRef(0);
  const toastSeq = useRef(0);
  const syncTimer = useRef<number | null>(null);

  useEffect(() => {
    void getSession()
      .then((session) => {
        setUser(session.user);
        if (session.authenticated) {
          void loadVoiceCapabilities(true);
        }
      })
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const notify = useCallback(
    (message: string, actionLabel?: string, action?: () => void) => {
      toastSeq.current += 1;
      setToast({ id: toastSeq.current, message, actionLabel, action });
    },
    [],
  );

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [screen, user]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("briefready-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#070a19" : "#ffcba4");
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((value) => (value === "light" ? "dark" : "light"));
  }, []);

  // Persist edits on the active saved brief automatically.
  const syncHistory = useCallback((historyId: string | null, nextBrief: Brief) => {
    if (!historyId) return;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      void updateHistoryItem(historyId, { brief: nextBrief }).catch(() => undefined);
    }, 450);
  }, []);

  const handleAuthenticated = useCallback(
    (nextUser: User, devVerifyToken?: string) => {
      setUser(nextUser);
      setPendingVerifyToken(devVerifyToken ?? null);
      setScreen("input");
      void loadVoiceCapabilities(true);
      notify(`Welcome, ${nextUser.name}!`);
    },
    [notify],
  );

  const handleLogout = useCallback(async () => {
    await logout().catch(() => undefined);
    setUser(null);
    setPendingVerifyToken(null);
    setBrief(null);
    setActiveHistoryId(null);
    setInput("");
    setOriginal("");
    setVoiceOpen(false);
    setScreen("input");
    notify("Signed out.");
  }, [notify]);

  const generate = useCallback(async () => {
    const text = input.trim();
    if (!text) return;
    requestSeq.current += 1;
    const sequence = requestSeq.current;
    setOriginal(text);
    setError("");
    setScreen("loading");
    setVoiceOpen(false);
    setMicIds(new Set());
    setVoiceUndo(null);
    setActiveHistoryId(null);

    try {
      const result = await generateBrief(text);
      if (sequence !== requestSeq.current) return;
      const { history_id, ...briefPayload } = result;
      setBrief(tidyBrief(briefPayload));
      setActiveHistoryId(history_id ?? null);
      setScreen("result");
      setVoiceSessionKey((value) => value + 1);
      setVoiceStatus("ready");
    } catch (caught) {
      if (sequence !== requestSeq.current) return;
      if (caught instanceof ApiError && caught.status === 401) {
        setUser(null);
        setScreen("input");
        notify("Your session expired. Please sign in again.");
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

  const openSavedBrief = useCallback(
    async (id: string) => {
      try {
        const saved = await getHistoryItem(id);
        setOriginal(saved.original_text);
        setInput(saved.original_text);
        setBrief(tidyBrief(saved.brief));
        setActiveHistoryId(saved.id);
        setMicIds(new Set());
        setVoiceUndo(null);
        setVoiceSessionKey((value) => value + 1);
        setVoiceStatus("ready");
        setScreen("result");
      } catch (caught) {
        notify(caught instanceof ApiError ? caught.message : "Could not open saved brief.");
      }
    },
    [notify],
  );

  const resetToInput = useCallback((clear = false) => {
    requestSeq.current += 1;
    setVoiceOpen(false);
    setVoiceStatus("ready");
    setError("");
    setScreen("input");
    if (clear) {
      setBrief(null);
      setActiveHistoryId(null);
      setInput("");
      setOriginal("");
      setMicIds(new Set());
      setVoiceUndo(null);
    }
  }, []);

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
    setBrief((current) => {
      if (!current) return current;
      const next = { ...current, overview: value };
      syncHistory(activeHistoryId, next);
      return next;
    });
  };

  const updateBriefItem = (section: SectionKey, id: string, patch: Partial<BriefItem>) => {
    setBrief((current) => {
      if (!current) return current;
      const next = updateItem(current, section, id, patch);
      syncHistory(activeHistoryId, next);
      return next;
    });
  };

  const removeBriefItem = (section: SectionKey, id: string) => {
    if (!brief) return;
    const previous = brief;
    const next = deleteItem(brief, section, id);
    setBrief(next);
    syncHistory(activeHistoryId, next);
    setMicIds((current) => {
      const updated = new Set(current);
      updated.delete(id);
      return updated;
    });
    notify("Item deleted.", "Undo", () => {
      setBrief(previous);
      syncHistory(activeHistoryId, previous);
    });
  };

  const moveBriefItem = (section: SectionKey, id: string, to: SectionKey) => {
    if (!brief || section === to) return;
    const previous = brief;
    const next = moveItem(brief, section, id, to);
    setBrief(next);
    syncHistory(activeHistoryId, next);
    notify(`Item moved to ${to[0].toUpperCase()}${to.slice(1)}.`, "Undo", () => {
      setBrief(previous);
      syncHistory(activeHistoryId, previous);
    });
  };

  const addBriefItem = (section: SectionKey, text: string, quote: string) => {
    if (!brief) return;
    const previous = brief;
    const next = addItem(brief, section, text, quote);
    setBrief(next);
    syncHistory(activeHistoryId, next);
    notify(`Item added to ${section[0].toUpperCase()}${section.slice(1)}.`, "Undo", () => {
      setBrief(previous);
      syncHistory(activeHistoryId, previous);
    });
  };

  const toggleItem = (id: string) => {
    setBrief((current) => {
      if (!current) return current;
      const next = toggleDeliverable(current, id);
      syncHistory(activeHistoryId, next);
      return next;
    });
  };

  const updateQuestion = (id: string, text: string) => {
    setBrief((current) => {
      if (!current) return current;
      const next = {
        ...current,
        questions: current.questions.map((question) =>
          question.id === id ? { ...question, text } : question,
        ),
      };
      syncHistory(activeHistoryId, next);
      return next;
    });
  };

  const applyPatches = (patches: VoicePatch[]) => {
    if (!brief) return;
    const next = applyVoicePatches(brief, patches, original);
    setVoiceUndo(brief);
    setBrief(next);
    syncHistory(activeHistoryId, next);
    setMicIds((current) => {
      const updated = new Set(current);
      patches.forEach((patch) => updated.add(patch.item_id));
      return updated;
    });
  };

  const undoVoice = () => {
    if (!voiceUndo) return;
    setBrief(voiceUndo);
    syncHistory(activeHistoryId, voiceUndo);
    setVoiceUndo(null);
    setMicIds(new Set());
  };

  const endVoiceSession = () => {
    setBrief((current) => {
      if (!current) return current;
      const next = ensureQuestions(current);
      syncHistory(activeHistoryId, next);
      return next;
    });
  };

  const openVoice = () => {
    if (!brief) return;
    setVoiceOpen(true);
  };

  const hasBriefItems = brief
    ? brief.confirmed.length + brief.unclear.length + brief.missing.length > 0
    : false;

  const navMode = !user
    ? "auth"
    : screen === "result" || screen === "error"
      ? "result"
      : screen;

  return (
    <div className="min-h-screen flex flex-col">
      <AmbientBackground quiet={screen === "loading"} />
      <NavBar
        mode={navMode}
        theme={theme}
        user={user}
        onToggleTheme={toggleTheme}
        onHome={() => (user ? resetToInput(false) : undefined)}
        onHistory={() => setScreen("history")}
        onAccount={() => setScreen("account")}
        onLogout={() => void handleLogout()}
        onTalk={openVoice}
        onCopyQuestions={copyQuestions}
        onCopyBrief={copyBrief}
        onNewRequest={screen === "result" ? () => resetToInput(true) : undefined}
      />

      {authLoading ? (
        <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4">
          <div className="glass-surface w-full rounded-3xl p-6 text-center">
            <div className="skeleton mx-auto h-5 w-36" />
            <div className="skeleton mt-4 h-10 w-full" />
            <div className="skeleton mt-3 h-10 w-full" />
          </div>
        </main>
      ) : !user ? (
        <AuthScreen onAuthenticated={handleAuthenticated} />
      ) : (
        <>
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

          {screen === "history" && (
            <HistoryScreen
              onOpenBrief={(id) => void openSavedBrief(id)}
              onNewBrief={() => resetToInput(true)}
              onNotice={(msg) => notify(msg)}
            />
          )}

          {screen === "account" && (
            <AccountScreen
              user={user}
              pendingVerifyToken={pendingVerifyToken}
              onUserUpdate={setUser}
              onDeleted={() => {
                setUser(null);
                setBrief(null);
                setActiveHistoryId(null);
                setScreen("input");
                notify("Your account and all saved data have been permanently deleted.");
              }}
              onNotice={(msg) => notify(msg)}
            />
          )}

          {screen === "result" && brief && hasBriefItems && (
            <ResultScreen
              brief={brief}
              original={original}
              micIds={micIds}
              voiceStatus={voiceStatus}
              canUndo={Boolean(voiceUndo)}
              onOverviewChange={updateOverview}
              onUpdateItem={updateBriefItem}
              onDeleteItem={removeBriefItem}
              onMoveItem={moveBriefItem}
              onAddItem={addBriefItem}
              onToggleDeliverable={toggleItem}
              onUpdateQuestion={updateQuestion}
              onCopyQuestions={copyQuestions}
              onTalk={openVoice}
              onTranscript={openVoice}
              onUndo={undoVoice}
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

          {brief && (
            <VoiceModal
              key={voiceSessionKey}
              open={voiceOpen}
              brief={brief}
              canUndo={Boolean(voiceUndo)}
              onClose={() => setVoiceOpen(false)}
              onApplyPatches={applyPatches}
              onUndo={undoVoice}
              onEndSession={endVoiceSession}
              onStatusChange={setVoiceStatus}
              onNotice={notify}
            />
          )}
        </>
      )}

      <CopyFallback text={fallbackText ?? ""} open={Boolean(fallbackText)} onClose={() => setFallbackText(null)} />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
