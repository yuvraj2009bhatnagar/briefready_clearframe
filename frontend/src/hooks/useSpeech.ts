import { useCallback, useEffect, useRef, useState } from "react";
import { dictateAudio } from "../lib/api";

interface UseSpeechRecognitionOptions {
  lang?: string;
  onFinal?: (transcript: string) => void;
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

export function useSpeechRecognition({
  lang = "en-IN",
  onFinal,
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
  const usingRecorderRef = useRef(false);

  const browserSupported =
    typeof window !== "undefined" &&
    Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
  const recorderSupported = canRecordAudio();
  const supported = browserSupported || recorderSupported;

  const stopMediaStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }, []);

  const startRecorder = useCallback(async () => {
    if (!recorderSupported) {
      setError("Microphone recording is not supported in this browser.");
      return false;
    }
    usingRecorderRef.current = true;
    setError(null);
    setInterim("Listening… click Stop dictation when finished.");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      usingRecorderRef.current = false;
      setInterim("");
      setPermissionDenied(true);
      setError("Microphone access is blocked. Allow microphone permission and try again.");
      return false;
    }

    streamRef.current = stream;
    chunksRef.current = [];
    const mime = pickRecorderMime();
    const recorder = mime
      ? new window.MediaRecorder(stream, { mimeType: mime })
      : new window.MediaRecorder(stream);

    recorderRef.current = recorder;
    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const chunks = chunksRef.current;
      chunksRef.current = [];
      const recMime = recorder.mimeType || "audio/webm";
      recorderRef.current = null;
      usingRecorderRef.current = false;
      stopMediaStream();
      setListening(false);
      setInterim("");

      if (!chunks.length) return;
      const blob = new Blob(chunks, { type: recMime });
      if (blob.size < 400) return;

      setTranscribing(true);
      void dictateAudio(blob)
        .then((text) => {
          if (text) onFinalRef.current?.(text);
          else setError("No speech detected. Try again.");
        })
        .catch((caught: unknown) => {
          setError(caught instanceof Error ? caught.message : "Could not transcribe audio.");
        })
        .finally(() => setTranscribing(false));
    };

    recorder.start();
    setListening(true);
    return true;
  }, [recorderSupported, stopMediaStream]);

  const ensureBrowserRecognition = useCallback(() => {
    if (!browserSupported) return null;
    if (browserRef.current) return browserRef.current;

    const Constructor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Constructor) return null;
    const recognition = new Constructor();
    recognition.continuous = true;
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
      if (event.error === "network" && recorderSupported) {
        try {
          recognition.abort();
        } catch {
          // Ignore.
        }
        setListening(false);
        void startRecorder();
        return;
      }
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setPermissionDenied(true);
        setError("Microphone access is blocked. Allow microphone permission and try again.");
      } else if (event.error === "audio-capture") {
        setError("No microphone was detected. Check your device and try again.");
      } else {
        setError("Speech recognition stopped. You can type or try again.");
      }
      setListening(false);
      setInterim("");
    };
    recognition.onend = () => {
      if (!usingRecorderRef.current) {
        setListening(false);
        setInterim("");
      }
    };

    browserRef.current = recognition;
    return recognition;
  }, [browserSupported, lang, recorderSupported, startRecorder]);

  const start = useCallback(() => {
    setError(null);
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
    if (recorderSupported) {
      void startRecorder();
      return true;
    }
    setError("Speech recognition isn't supported in this browser.");
    return false;
  }, [browserSupported, ensureBrowserRecognition, recorderSupported, startRecorder]);

  const stop = useCallback(() => {
    if (usingRecorderRef.current && recorderRef.current && recorderRef.current.state !== "inactive") {
      try {
        recorderRef.current.stop();
      } catch {
        stopMediaStream();
        setListening(false);
      }
      return;
    }
    try {
      browserRef.current?.stop();
    } catch {
      // Ignore.
    }
    setListening(false);
    setInterim("");
  }, [stopMediaStream]);

  const abort = useCallback(() => {
    if (usingRecorderRef.current && recorderRef.current && recorderRef.current.state !== "inactive") {
      chunksRef.current = [];
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore.
      }
    }
    stopMediaStream();
    try {
      browserRef.current?.abort();
    } catch {
      // Ignore.
    }
    setListening(false);
    setInterim("");
  }, [stopMediaStream]);

  useEffect(() => {
    return () => {
      stopMediaStream();
      try {
        browserRef.current?.abort();
      } catch {
        // Ignore.
      }
      browserRef.current = null;
    };
  }, [stopMediaStream]);

  return {
    supported,
    listening,
    transcribing,
    interim,
    error,
    permissionDenied,
    start,
    stop,
    abort,
    clearError: () => setError(null),
  };
}
