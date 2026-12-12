import { useCallback, useEffect, useRef, useState } from "react";
import {
  dictateAudio,
  getVoiceCapabilities,
  synthesizeSpeech,
  transcribeAudio,
  type VoiceCapabilities,
} from "../lib/api";
import { recordingToWav } from "../lib/audio";

interface VoiceCapabilityState extends VoiceCapabilities {
  loading: boolean;
}

const FALLBACK_CAPABILITIES: VoiceCapabilities = {
  provider: "browser",
  configured: false,
  stt: false,
  tts: false,
};

let capabilitiesPromise: Promise<VoiceCapabilities> | null = null;

/** Load (and cache) whether server-side Gnani voice is configured. */
export function loadVoiceCapabilities(force = false): Promise<VoiceCapabilities> {
  if (!force && capabilitiesPromise) return capabilitiesPromise;
  capabilitiesPromise = getVoiceCapabilities();
  return capabilitiesPromise;
}

export function useVoiceCapabilities(): VoiceCapabilityState {
  const [value, setValue] = useState<VoiceCapabilityState>({
    ...FALLBACK_CAPABILITIES,
    loading: true,
  });

  useEffect(() => {
    let active = true;
    void loadVoiceCapabilities().then((next) => {
      if (active) setValue({ ...next, loading: false });
    });
    return () => {
      active = false;
    };
  }, []);

  return value;
}

function canRecordAudio(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof window.MediaRecorder !== "undefined"
  );
}

function pickRecorderMime(): string | undefined {
  if (typeof window === "undefined" || typeof window.MediaRecorder === "undefined") {
    return undefined;
  }
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  return candidates.find((type) => window.MediaRecorder.isTypeSupported(type));
}

function isPermissionError(error: unknown): boolean {
  if (!(error instanceof DOMException)) return false;
  return (
    error.name === "NotAllowedError" ||
    error.name === "SecurityError" ||
    error.name === "PermissionDeniedError"
  );
}

interface UseSpeechRecognitionOptions {
  lang?: string;
  onFinal?: (transcript: string) => void;
  /** Use Gnani Prisma through the backend instead of the browser recogniser. */
  gnani?: boolean;
  /** Keep listening across pauses (useful for input dictation). */
  continuous?: boolean;
}

export function useSpeechRecognition({
  lang = "en-IN",
  onFinal,
  gnani = false,
  continuous = false,
}: UseSpeechRecognitionOptions = {}) {
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [permissionDenied, setPermissionDenied] = useState(false);

  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  const browserRef = useRef<SpeechRecognitionLike | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animationRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const activeRef = useRef(false);
  const sessionRef = useRef(0);
  const usingWhisperRef = useRef(false);

  const browserSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const remoteSupported = canRecordAudio();
  const useRemote = gnani && remoteSupported;
  const supported = useRemote || browserSupported || remoteSupported;

  const clearCapture = useCallback(() => {
    if (animationRef.current !== null) {
      window.cancelAnimationFrame(animationRef.current);
      animationRef.current = null;
    }
    if (maxTimerRef.current !== null) {
      window.clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
    if (audioContextRef.current) {
      const context = audioContextRef.current;
      audioContextRef.current = null;
      void context.close().catch(() => undefined);
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setListening(false);
  }, []);

  const finalizeRecording = useCallback(
    async (sessionId: number, useWhisperFallback: boolean) => {
      if (sessionId !== sessionRef.current) return;

      const chunks = chunksRef.current;
      chunksRef.current = [];
      const recorder = recorderRef.current;
      const mime = recorder?.mimeType || "audio/webm";
      recorderRef.current = null;
      usingWhisperRef.current = false;
      clearCapture();

      if (cancelledRef.current) {
        cancelledRef.current = false;
        return;
      }
      if (!chunks.length) {
        setError("I didn't catch that. Try again or type your answer.");
        return;
      }

      const blob = new Blob(chunks, { type: mime });
      if (blob.size < 400) {
        setError("I didn't catch that. Try again or type your answer.");
        return;
      }

      setTranscribing(true);
      try {
        const transcript = useWhisperFallback
          ? await dictateAudio(blob)
          : await transcribeAudio(await recordingToWav(blob), lang);
        if (!transcript) {
          setError("I didn't catch any words. Try again or type your answer.");
          return;
        }
        setError(null);
        onFinalRef.current?.(transcript);
      } catch (caught) {
        setError(
          caught instanceof Error
            ? caught.message
            : "I couldn't transcribe that. Type your answer instead.",
        );
      } finally {
        setTranscribing(false);
      }
    },
    [clearCapture, lang],
  );

  const stopRemote = useCallback(
    (shouldTranscribe: boolean) => {
      if (!activeRef.current) return;
      activeRef.current = false;
      if (maxTimerRef.current !== null) {
        window.clearTimeout(maxTimerRef.current);
        maxTimerRef.current = null;
      }
      if (!shouldTranscribe) cancelledRef.current = true;

      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
          return;
        } catch {
          // Fall through to manual cleanup.
        }
      }
      clearCapture();
      if (!shouldTranscribe) cancelledRef.current = false;
    },
    [clearCapture],
  );

  const startSilenceDetection = useCallback(
    (stream: MediaStream) => {
      const Context =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return;

      try {
        const context = new Context();
        audioContextRef.current = context;
        void context.resume().catch(() => undefined);

        const source = context.createMediaStreamSource(stream);
        const analyser = context.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);

        const data = new Uint8Array(analyser.fftSize);
        const startedAt = performance.now();
        let lastVoice = startedAt;
        let heard = false;

        const tick = () => {
          if (!activeRef.current) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let index = 0; index < data.length; index += 1) {
            const value = (data[index] - 128) / 128;
            sum += value * value;
          }
          const rms = Math.sqrt(sum / data.length);
          const now = performance.now();
          if (rms > 0.015) {
            heard = true;
            lastVoice = now;
          }
          if (heard && now - lastVoice > 1300) {
            stopRemote(true);
            return;
          }
          if (!heard && now - startedAt > 9000) {
            stopRemote(true);
            return;
          }
          animationRef.current = window.requestAnimationFrame(tick);
        };

        animationRef.current = window.requestAnimationFrame(tick);
      } catch {
        // Silence detection is best-effort.
      }
    },
    [stopRemote],
  );

  const beginRecording = useCallback(
    async (sessionId: number, useWhisperFallback: boolean) => {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (caught) {
        if (sessionId !== sessionRef.current) return;
        activeRef.current = false;
        usingWhisperRef.current = false;
        setListening(false);
        if (isPermissionError(caught)) {
          setPermissionDenied(true);
          setError("Microphone access is blocked. You can keep going with typed replies.");
        } else {
          setError("I couldn't reach your microphone. Type your answer instead.");
        }
        return;
      }

      if (!activeRef.current || sessionId !== sessionRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      chunksRef.current = [];

      let recorder: MediaRecorder;
      try {
        const mime = pickRecorderMime();
        recorder = mime
          ? new window.MediaRecorder(stream, { mimeType: mime })
          : new window.MediaRecorder(stream);
      } catch {
        try {
          recorder = new window.MediaRecorder(stream);
        } catch {
          activeRef.current = false;
          usingWhisperRef.current = false;
          stream.getTracks().forEach((track) => track.stop());
          setListening(false);
          setError("I couldn't start recording. Type your answer instead.");
          return;
        }
      }

      recorderRef.current = recorder;
      recorder.ondataavailable = (event: BlobEvent) => {
        if (sessionId === sessionRef.current && event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };
      recorder.onstop = () => {
        void finalizeRecording(sessionId, useWhisperFallback);
      };

      try {
        recorder.start();
      } catch {
        activeRef.current = false;
        usingWhisperRef.current = false;
        recorderRef.current = null;
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        setListening(false);
        setError("I couldn't start recording. Type your answer instead.");
        return;
      }

      if (!continuous) {
        startSilenceDetection(stream);
        maxTimerRef.current = window.setTimeout(() => stopRemote(true), 20000);
      }
    },
    [continuous, finalizeRecording, startSilenceDetection, stopRemote],
  );

  const startRemote = useCallback(
    (useWhisperFallback = false) => {
      if (activeRef.current) return true;
      cancelledRef.current = false;
      activeRef.current = true;
      usingWhisperRef.current = useWhisperFallback;
      sessionRef.current += 1;
      const sessionId = sessionRef.current;
      setError(null);
      setInterim(useWhisperFallback && continuous ? "Listening… click Stop dictation when finished." : "");
      setListening(true);
      void beginRecording(sessionId, useWhisperFallback);
      return true;
    },
    [beginRecording, continuous],
  );

  const ensureBrowserRecognition = useCallback(() => {
    if (!browserSupported) return null;
    if (browserRef.current) return browserRef.current;

    const Constructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Constructor) return null;
    const recognition = new Constructor();
    recognition.continuous = continuous;
    recognition.interimResults = true;
    recognition.lang = lang;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setError(null);
      setListening(true);
    };
    recognition.onresult = (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += text;
        else interimText += text;
      }
      setInterim(interimText);
      if (finalText.trim()) {
        setInterim("");
        onFinalRef.current?.(finalText.trim());
      }
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      if (event.error === "network" && remoteSupported) {
        try {
          recognition.abort();
        } catch {
          // Ignore.
        }
        setListening(false);
        void startRemote(true);
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setPermissionDenied(true);
        setError("Microphone access is blocked. You can keep going with typed replies.");
      } else if (event.error === "audio-capture") {
        setError("I couldn't hear a microphone. Check your device and try again, or type your answer.");
      } else {
        setError("Speech recognition stopped. You can type your answer instead.");
      }
      setListening(false);
      setInterim("");
    };
    recognition.onend = () => {
      if (!usingWhisperRef.current) {
        setListening(false);
        setInterim("");
      }
    };

    browserRef.current = recognition;
    return recognition;
  }, [browserSupported, continuous, lang, remoteSupported, startRemote]);

  const start = useCallback(() => {
    setError(null);
    if (useRemote) return startRemote(false);

    if (browserSupported) {
      const recognition = ensureBrowserRecognition();
      if (recognition) {
        try {
          recognition.start();
          return true;
        } catch {
          return true;
        }
      }
    }

    if (remoteSupported) {
      return startRemote(true);
    }

    setError("Speech recognition isn't supported in this browser. Type your answer instead.");
    return false;
  }, [browserSupported, ensureBrowserRecognition, remoteSupported, startRemote, useRemote]);

  const finishSpeaking = useCallback(() => {
    if (useRemote || usingWhisperRef.current) {
      stopRemote(true);
      return;
    }
    try {
      browserRef.current?.stop();
    } catch {
      // Ignore.
    }
    setListening(false);
  }, [stopRemote, useRemote]);

  const stop = useCallback(() => {
    if (useRemote) {
      stopRemote(false);
      return;
    }
    if (usingWhisperRef.current) {
      stopRemote(true);
      return;
    }
    try {
      browserRef.current?.stop();
    } catch {
      // Ignore.
    }
    setListening(false);
    setInterim("");
  }, [stopRemote, useRemote]);

  const abort = useCallback(() => {
    if (useRemote || usingWhisperRef.current) {
      stopRemote(false);
      setInterim("");
      return;
    }
    try {
      browserRef.current?.abort();
    } catch {
      // Ignore.
    }
    setListening(false);
    setInterim("");
  }, [stopRemote, useRemote]);

  useEffect(() => {
    return () => {
      activeRef.current = false;
      cancelledRef.current = true;
      try {
        browserRef.current?.abort();
      } catch {
        // Ignore.
      }
      browserRef.current = null;
      clearCapture();
    };
  }, [clearCapture]);

  return {
    supported,
    listening,
    transcribing,
    interim,
    error,
    permissionDenied,
    usingGnani: useRemote,
    start,
    finishSpeaking,
    stop,
    abort,
    clearError: () => setError(null),
  };
}

interface UseSpeechSynthesisOptions {
  lang?: string;
  muted?: boolean;
  /** Use Gnani Timbre through the backend instead of the browser synthesiser. */
  gnani?: boolean;
}

export function useSpeechSynthesis({
  lang = "en-IN",
  muted = false,
  gnani = false,
}: UseSpeechSynthesisOptions = {}) {
  const browserSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const supported = gnani || browserSupported;
  const [speaking, setSpeaking] = useState(false);

  const voiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const fallbackTimer = useRef<number | null>(null);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const requestRef = useRef(0);

  const releaseAudio = useCallback(() => {
    const audio = audioRef.current;
    audioRef.current = null;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
      } catch {
        // Ignore.
      }
      audio.src = "";
    }
    if (urlRef.current) {
      URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!browserSupported) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      if (!voices.length) return;
      const exact = voices.find((voice) => voice.lang.toLowerCase() === lang.toLowerCase());
      const english = voices.find((voice) => voice.lang.toLowerCase().startsWith("en"));
      const preferred =
        voices.find(
          (voice) =>
            /google|natural|samantha|aria|jenny|neerja/i.test(voice.name) &&
            voice.lang.startsWith("en"),
        ) ??
        exact ??
        english ??
        voices[0];
      voiceRef.current = preferred ?? null;
    };
    pickVoice();
    window.speechSynthesis.addEventListener("voiceschanged", pickVoice);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", pickVoice);
      if (fallbackTimer.current) {
        window.clearTimeout(fallbackTimer.current);
        fallbackTimer.current = null;
      }
      window.speechSynthesis.cancel();
    };
  }, [browserSupported, lang]);

  useEffect(() => {
    return () => {
      requestRef.current += 1;
      releaseAudio();
    };
  }, [releaseAudio]);

  const browserSpeak = useCallback(
    (text: string, complete: () => void) => {
      if (!browserSupported) {
        complete();
        return;
      }
      if (fallbackTimer.current) {
        window.clearTimeout(fallbackTimer.current);
        fallbackTimer.current = null;
      }
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore.
      }

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = lang;
      if (voiceRef.current) utterance.voice = voiceRef.current;
      utterance.rate = 1.01;
      utterance.pitch = 1;

      const armTimer = () => {
        if (fallbackTimer.current) window.clearTimeout(fallbackTimer.current);
        fallbackTimer.current = window.setTimeout(
          () => {
            fallbackTimer.current = null;
            complete();
          },
          Math.min(20000, 1500 + text.length * 90),
        );
      };

      utterance.onstart = () => {
        setSpeaking(true);
        armTimer();
      };
      utterance.onend = complete;
      utterance.onerror = complete;

      setSpeaking(true);
      window.speechSynthesis.speak(utterance);
      armTimer();
    },
    [browserSupported, lang],
  );

  const speak = useCallback(
    (text: string, onEnd?: () => void) => {
      const clean = text.trim();
      if (!clean) {
        onEnd?.();
        return;
      }

      requestRef.current += 1;
      const requestId = requestRef.current;
      let done = false;
      let timer: number | null = null;

      const clearTimer = () => {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        if (fallbackTimer.current !== null) {
          window.clearTimeout(fallbackTimer.current);
          fallbackTimer.current = null;
        }
      };

      const complete = () => {
        if (done) return;
        done = true;
        clearTimer();
        if (requestId !== requestRef.current) return;
        setSpeaking(false);
        onEnd?.();
      };

      if (mutedRef.current) {
        complete();
        return;
      }

      if (gnani) {
        setSpeaking(true);
        timer = window.setTimeout(complete, Math.min(30000, 4000 + clean.length * 120));
        void (async () => {
          let stage: "synth" | "play" = "synth";
          try {
            const blob = await synthesizeSpeech(clean, lang);
            if (requestId !== requestRef.current || done) return;
            releaseAudio();
            const url = URL.createObjectURL(blob);
            urlRef.current = url;
            const audio = new Audio(url);
            audioRef.current = audio;
            audio.onended = complete;
            audio.onerror = () => {
              console.warn("[BriefReady TTS] Gnani audio error -> browser fallback", {
                code: audio.error?.code ?? null,
                message: audio.error?.message ?? null,
              });
              if (requestId !== requestRef.current || done) return;
              releaseAudio();
              browserSpeak(clean, complete);
            };
            stage = "play";
            await audio.play();
          } catch (error) {
            console.warn(`[BriefReady TTS] Gnani ${stage} failed -> browser fallback`, error);
            if (requestId !== requestRef.current || done) return;
            browserSpeak(clean, complete);
          }
        })();
        return;
      }

      browserSpeak(clean, complete);
    },
    [browserSpeak, gnani, lang, releaseAudio],
  );

  const cancel = useCallback(() => {
    requestRef.current += 1;
    releaseAudio();
    if (fallbackTimer.current !== null) {
      window.clearTimeout(fallbackTimer.current);
      fallbackTimer.current = null;
    }
    if (browserSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore.
      }
    }
    setSpeaking(false);
  }, [browserSupported, releaseAudio]);

  return { supported, speaking, speak, cancel };
}
