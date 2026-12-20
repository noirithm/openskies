"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "openskies:theme";

export default function ThemeToggle() {
  // null until mounted, so we never guess the theme during server render
  const [dark, setDark] = useState<boolean | null>(null);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  useEffect(() => {
    if (dark === null) return;
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? "dark" : "light");
    } catch {
      /* storage unavailable: theme still applies for this session */
    }
  }, [dark]);

  // Follow the system theme live, but only until the user picks explicitly.
  useEffect(() => {
    let hasStoredChoice = false;
    try {
      hasStoredChoice = localStorage.getItem(STORAGE_KEY) !== null;
    } catch {
      /* ignore */
    }
    if (hasStoredChoice) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) => setDark(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  if (dark === null) {
    // Reserve the same footprint to avoid a layout jump once mounted.
    return <span className="inline-block h-11 w-11" />;
  }

  return (
    <button
      type="button"
      onClick={() => setDark((d) => !d)}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="btn-ghost flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-500 ease-expo hover:rotate-[24deg] active:scale-90"
    >
      {dark ? (
        // sun icon (click to go light)
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
          <path d="M12 4.5a1 1 0 0 1-1-1V2a1 1 0 1 1 2 0v1.5a1 1 0 0 1-1 1Zm0 17a1 1 0 0 1 1 1V22a1 1 0 1 1-2 0v-1.5a1 1 0 0 1 1-1ZM4.5 12a1 1 0 0 1-1 1H2a1 1 0 1 1 0-2h1.5a1 1 0 0 1 1 1Zm17 0a1 1 0 0 1 1-1H22a1 1 0 1 1 0 2h-1.5a1 1 0 0 1-1-1ZM6.34 6.34a1 1 0 0 1-1.41 0L3.87 5.29a1 1 0 0 1 1.41-1.41L6.34 4.93a1 1 0 0 1 0 1.41Zm12.73 12.73a1 1 0 0 1-1.41 0l-1.06-1.05a1 1 0 0 1 1.41-1.42l1.06 1.06a1 1 0 0 1 0 1.41ZM6.34 17.66a1 1 0 0 1 0 1.41l-1.06 1.06a1 1 0 1 1-1.41-1.41l1.06-1.06a1 1 0 0 1 1.41 0ZM19.07 4.93a1 1 0 0 1 0 1.41l-1.06 1.06a1 1 0 1 1-1.41-1.41l1.06-1.06a1 1 0 0 1 1.41 0ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Z" />
        </svg>
      ) : (
        // moon icon (click to go dark)
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
          <path d="M20.742 13.045a8.088 8.088 0 0 1-2.077.273c-4.475 0-8.1-3.625-8.1-8.1 0-1.027.19-2.01.541-2.917a.75.75 0 0 0-.98-.95A10.098 10.098 0 0 0 2 11.1C2 16.56 6.44 21 11.9 21a10.098 10.098 0 0 0 9.75-7.126.75.75 0 0 0-.908-.829Z" />
        </svg>
      )}
    </button>
  );
}
