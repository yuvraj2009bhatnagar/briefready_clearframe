import { useEffect, useRef, useState } from "react";
import { warmBackend } from "../lib/api";

/** Only admit the server is waking once the ping has been slow enough to notice. */
const SLOW_AFTER_MS = 2500;
/** Re-warm when a backgrounded tab comes back after a long idle period. */
const REWARM_AFTER_MS = 4 * 60 * 1000;

/**
 * Keeps the API warm in the background and reports when it looks like it is
 * still starting up, so the UI can explain the wait instead of looking stuck.
 */
export function useBackendWake(): boolean {
  const [warming, setWarming] = useState(false);
  const lastAttempt = useRef(0);

  useEffect(() => {
    let alive = true;
    let slowTimer: number | null = null;

    const clearSlowTimer = () => {
      if (slowTimer !== null) {
        window.clearTimeout(slowTimer);
        slowTimer = null;
      }
    };

    const warm = () => {
      lastAttempt.current = Date.now();
      clearSlowTimer();
      slowTimer = window.setTimeout(() => {
        if (alive) setWarming(true);
      }, SLOW_AFTER_MS);

      void warmBackend().then(() => {
        if (!alive) return;
        clearSlowTimer();
        setWarming(false);
      });
    };

    warm();

    const onVisibilityChange = () => {
      if (document.visibilityState !== "visible") return;
      if (Date.now() - lastAttempt.current < REWARM_AFTER_MS) return;
      warm();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      alive = false;
      clearSlowTimer();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  return warming;
}
