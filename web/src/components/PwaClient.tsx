"use client";

import { useEffect, useState } from "react";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

// Registers the service worker and offers an install button.
// Chrome/Android: real install prompt. iOS Safari: shows the Add to Home Screen steps.
export default function PwaClient() {
  const [deferred, setDeferred] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [standalone, setStandalone] = useState(false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    setStandalone(
      window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true
    );
    setIos(
      /iphone|ipad|ipod/i.test(navigator.userAgent) ||
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    );
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as InstallEvent);
    };
    const onInstalled = () => {
      setDeferred(null);
      setStandalone(true);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (standalone) return null;

  if (deferred) {
    return (
      <button
        type="button"
        className="btn btn-ghost"
        onClick={async () => {
          await deferred.prompt();
          await deferred.userChoice;
          setDeferred(null);
        }}
      >
        Install app
      </button>
    );
  }

  if (ios) {
    return (
      <div className="relative">
        <button type="button" className="btn btn-ghost" aria-expanded={hint} onClick={() => setHint((h) => !h)}>
          Install app
        </button>
        {hint && (
          <p className="glass absolute right-0 z-20 mt-2 w-64 rounded-2xl p-4 text-sm text-soft">
            In Safari, tap the Share button, then <span className="font-semibold text-ink">Add to Home Screen</span>.
          </p>
        )}
      </div>
    );
  }
  return null;
}
