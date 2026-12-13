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
import { PdfOptionsDialog, type PdfDetails } from "./components/PdfOptionsDialog";
import { ResultScreen } from "./components/ResultScreen";
import { Toast } from "./components/Toast";
import { VoiceModal } from "./components/VoiceModal";
import { Walkthrough } from "./components/Walkthrough";
import { SAMPLE_REQUEST } from "./data/sample";
import {
  ApiError,
  exchangeOAuthTokens,
  generateBrief,
  getHistoryItem,
  getSession,
  logout,
  updateHistoryItem,
} from "./lib/api";
import { loadVoiceCapabilities } from "./hooks/useSpeech";
import { useBackendWake } from "./hooks/useBackendWake";
import { buildClientSummary, summaryFilename } from "./utils/buildClientSummary";
import { printClientSummary } from "./utils/printClientSummary";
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

type Screen = "input" | "auth" | "loading" | "result" | "error" | "history" | "account";
type Theme = "light" | "dark";

const PENDING_GENERATE_KEY = "briefready_pending_generate";
const WALKTHROUGH_KEY = "briefready_brief_tour_seen";

function initialTheme(): Theme {
  return document.documentElement.classList.contains("dark") ? "dark" : "light";
}

function hasSeenWalkthrough(): boolean {
  try {
    return window.localStorage.getItem(WALKTHROUGH_KEY) === "1";
  } catch {
    return false;
  }
}

export default function App() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [pendingVerifyToken, setPendingVerifyToken] = useState<string | null>(null);
  const [authPrompt, setAuthPrompt] = useState<string | null>(null);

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
  const [pdfDialogOpen, setPdfDialogOpen] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const serverWarming = useBackendWake();

  const requestSeq = useRef(0);
  const toastSeq = useRef(0);
  const syncTimer = useRef<number | null>(null);
  const pdfBusyRef = useRef(false);

  const notify = useCallback(
    (message: string, actionLabel?: string, action?: () => void) => {
      toastSeq.current += 1;
      setToast({ id: toastSeq.current, message, actionLabel, action });
    },
    [],
  );

  const runGenerate = useCallback(async (rawText: string) => {
    const text = rawText.trim();
    if (!text) return;
    requestSeq.current += 1;
    const sequence = requestSeq.current;
    setOriginal(text);
    setError("");
    setScreen("loading");
    setVoiceOpen(false);
    setPdfDialogOpen(false);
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
        window.sessionStorage.setItem(PENDING_GENERATE_KEY, text);
        setAuthPrompt("Your session expired. Sign in to generate your brief.");
        setScreen("auth");
        return;
      }
      const message =
        caught instanceof ApiError && (caught.status === 0 || caught.status === 504)
          ? "I couldn't reach the server — it may still be starting up, which can take up to a minute on the first visit. Your text is safe; try again in a moment."
          : caught instanceof ApiError
            ? caught.message
            : "Something went wrong while building the brief. Your text is safe.";
      setError(message);
      setScreen("error");
    }
  }, []);

  const resumePendingGenerate = useCallback((): boolean => {
    const pending = window.sessionStorage.getItem(PENDING_GENERATE_KEY);
    if (!pending) return false;
    window.sessionStorage.removeItem(PENDING_GENERATE_KEY);
    setInput(pending);
    void runGenerate(pending);
    return true;
  }, [runGenerate]);

  useEffect(() => {
    const initAuth = async () => {
      try {
        const hash = window.location.hash;
        const search = window.location.search;
        const hashParams = hash ? new URLSearchParams(hash.slice(1)) : null;
        const searchParams = search ? new URLSearchParams(search) : null;

        const oauthError =
          hashParams?.get("error_description") ||
          hashParams?.get("error") ||
          searchParams?.get("error_description") ||
          searchParams?.get("error");
        if (oauthError) {
          window.history.replaceState(null, "", window.location.pathname);
          notify(oauthError.replace(/\+/g, " "));
          setScreen("auth");
          setAuthLoading(false);
          return;
        }

        const accessToken = hashParams?.get("access_token");
        const refreshToken = hashParams?.get("refresh_token") || "";
        const type = hashParams?.get("type");
        if (accessToken && type !== "recovery" && type !== "signup" && type !== "email") {
          window.history.replaceState(null, "", window.location.pathname);
          const exchanged = await exchangeOAuthTokens(accessToken, refreshToken);
          setUser(exchanged.user);
          void loadVoiceCapabilities(true);
          if (!resumePendingGenerate()) {
            notify(`Welcome, ${exchanged.user.name}!`);
          }
          setAuthLoading(false);
          return;
        }

        if (accessToken && (type === "recovery" || type === "signup" || type === "email")) {
          setScreen("auth");
          setAuthLoading(false);
          return;
        }

        const session = await getSession();
        setUser(session.user);
        if (session.authenticated) {
          void loadVoiceCapabilities(true);
        }
      } catch {
        setUser(null);
      } finally {
        setAuthLoading(false);
      }
    };
    void initAuth();
  }, [notify, resumePendingGenerate]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [screen, user]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    window.localStorage.setItem("briefready-theme", theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    meta?.setAttribute("content", theme === "dark" ? "#070a19" : "#ffcba4");
  }, [theme]);

  // Open the spotlight tour the first time a brief lands on the result screen.
  useEffect(() => {
    if (authLoading || screen !== "result" || walkthroughOpen || hasSeenWalkthrough()) return;
    const hasItems = brief
      ? brief.confirmed.length + brief.unclear.length + brief.missing.length > 0
      : false;
    if (!hasItems) return;
    const timer = window.setTimeout(() => setWalkthroughOpen(true), 800);
    return () => window.clearTimeout(timer);
  }, [authLoading, screen, brief, walkthroughOpen]);

  // If the screen changes while the tour is open, tuck it away without marking
  // it as seen, so it can still introduce the brief next time.
  useEffect(() => {
    if (screen !== "result" && walkthroughOpen) setWalkthroughOpen(false);
  }, [screen, walkthroughOpen]);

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
      setAuthPrompt(null);
      void loadVoiceCapabilities(true);
      if (resumePendingGenerate()) return;
      setScreen("input");
      notify(`Welcome, ${nextUser.name}!`);
    },
    [notify, resumePendingGenerate],
  );

  const handleLogout = useCallback(async () => {
    await logout().catch(() => undefined);
    setUser(null);
    setPendingVerifyToken(null);
    setAuthPrompt(null);
    setBrief(null);
    setActiveHistoryId(null);
    setInput("");
    setOriginal("");
    setVoiceOpen(false);
    setPdfDialogOpen(false);
    setScreen("input");
    notify("Signed out.");
  }, [notify]);

  const generate = useCallback(async () => {
    const text = input.trim();
    if (!text) return;
    if (!user) {
      window.sessionStorage.setItem(PENDING_GENERATE_KEY, text);
      setAuthPrompt("Sign in or create an account to generate and save your brief.");
      setScreen("auth");
      return;
    }
    await runGenerate(text);
  }, [input, runGenerate, user]);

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
    setPdfDialogOpen(false);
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

  const closeWalkthrough = useCallback(() => {
    try {
      window.localStorage.setItem(WALKTHROUGH_KEY, "1");
    } catch {
      // localStorage can be unavailable in private mode; the tour simply reopens.
    }
    setWalkthroughOpen(false);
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

  const openPdfOptions = useCallback(() => {
    if (!brief) return;
    setPdfDialogOpen(true);
  }, [brief]);

  const generatePdf = useCallback(
    async (details: PdfDetails) => {
      if (!brief || pdfBusyRef.current) return;
      pdfBusyRef.current = true;
      setPdfBusy(true);
      const summary = buildClientSummary(brief, original, {
        ...details,
        voiceItemIds: micIds,
      });

      try {
        const [{ pdf }, { ClientSummaryPdf }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("./components/ClientSummaryPdf"),
        ]);
        const blob = await pdf(<ClientSummaryPdf summary={summary} />).toBlob();
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = summaryFilename(details.projectTitle);
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setPdfDialogOpen(false);
        notify("Client-ready summary downloaded.");
      } catch {
        const opened = printClientSummary(summary);
        setPdfDialogOpen(false);
        notify(
          opened
            ? "Your browser blocked the PDF, so we opened a print-ready version instead."
            : "Could not create the PDF. Please try again.",
        );
      } finally {
        pdfBusyRef.current = false;
        setPdfBusy(false);
      }
    },
    [brief, original, micIds, notify],
  );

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
    const beforeIds = new Set(
      [...brief.confirmed, ...brief.unclear, ...brief.missing].map(
        (item) => item.id,
      ),
    );
    const next = applyVoicePatches(brief, patches, original);
    const addedTexts = new Set(
      patches
        .filter((patch) => patch.op === "add")
        .map((patch) => patch.text.trim()),
    );
    const addedIds = [...next.confirmed, ...next.unclear, ...next.missing]
      .filter(
        (item) => !beforeIds.has(item.id) && addedTexts.has(item.text),
      )
      .map((item) => item.id);
    setVoiceUndo(brief);
    setBrief(next);
    syncHistory(activeHistoryId, next);
    setMicIds((current) => {
      const updated = new Set(current);
      patches.forEach((patch) => updated.add(patch.item_id));
      addedIds.forEach((id) => updated.add(id));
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

  const navMode =
    screen === "auth"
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
        onHome={() => resetToInput(false)}
        onSignIn={() => {
          setAuthPrompt(null);
          setScreen("auth");
        }}
        onHistory={() => setScreen("history")}
        onAccount={() => setScreen("account")}
        onLogout={() => void handleLogout()}
        onTalk={openVoice}
        onDownloadPdf={openPdfOptions}
        onCopyQuestions={copyQuestions}
        onCopyBrief={copyBrief}
        onNewRequest={screen === "result" ? () => resetToInput(true) : undefined}
        onTour={
          screen === "result" && hasBriefItems
            ? () => setWalkthroughOpen(true)
            : undefined
        }
      />

      {authLoading ? (
        <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 items-center justify-center px-4">
          <div className="glass-surface w-full rounded-3xl p-6 text-center">
            <div className="skeleton mx-auto h-5 w-36" />
            <div className="skeleton mt-4 h-10 w-full" />
            <div className="skeleton mt-3 h-10 w-full" />
          </div>
        </main>
      ) : screen === "auth" && !user ? (
        <AuthScreen
          promptMessage={authPrompt}
          onBack={() => {
            setAuthPrompt(null);
            setScreen("input");
          }}
          onAuthenticated={handleAuthenticated}
        />
      ) : (
        <>
          {screen === "input" && (
            <InputScreen
              value={input}
              onChange={setInput}
              onGenerate={() => void generate()}
              onLoadSample={loadSample}
              error={error || null}
              showDemo={!user}
              onSignIn={() => {
                setAuthPrompt(null);
                setScreen("auth");
              }}
            />
          )}

          {user && screen === "loading" && (
            <LoadingState original={original} warming={serverWarming} />
          )}

          {user && screen === "error" && (
            <ErrorState
              message={error}
              original={input}
              onRetry={() => void generate()}
              onEdit={() => resetToInput(false)}
              onLoadSample={loadSample}
            />
          )}

          {user && screen === "history" && (
            <HistoryScreen
              onOpenBrief={(id) => void openSavedBrief(id)}
              onNewBrief={() => resetToInput(true)}
              onNotice={(msg) => notify(msg)}
            />
          )}

          {user && screen === "account" && (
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

          {user && screen === "result" && brief && hasBriefItems && (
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

          {brief && (
            <PdfOptionsDialog
              open={pdfDialogOpen}
              defaultPreparedBy={user?.name ?? ""}
              busy={pdfBusy}
              onClose={() => {
                if (!pdfBusy) setPdfDialogOpen(false);
              }}
              onGenerate={(details) => void generatePdf(details)}
            />
          )}
        </>
      )}

      <Walkthrough open={walkthroughOpen} onClose={closeWalkthrough} />
      <CopyFallback text={fallbackText ?? ""} open={Boolean(fallbackText)} onClose={() => setFallbackText(null)} />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
