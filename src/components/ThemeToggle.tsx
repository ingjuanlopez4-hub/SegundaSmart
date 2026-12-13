"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  THEME_CHANGE_EVENT,
  THEME_LABELS,
  THEME_STORAGE_KEY,
  type ThemePreference,
  applyThemePreference,
  nextThemePreference,
  parseThemePreference,
  themeButtonLabel,
} from "@/lib/theme";

const DARK_QUERY = "(prefers-color-scheme: dark)";
// Respaldo cuando el navegador bloquea localStorage (modo privado estricto).
let memoryPreference: ThemePreference = "sistema";

function readPreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return memoryPreference;
  }
}

function subscribe(onChange: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === null || event.key === THEME_STORAGE_KEY) onChange(); };
  window.addEventListener("storage", onStorage);
  window.addEventListener(THEME_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(THEME_CHANGE_EVENT, onChange);
  };
}

const icons: Record<ThemePreference, string> = {
  sistema: "M12 3a9 9 0 1 0 0 18V3Z M12 3a9 9 0 0 1 0 18",
  claro: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4",
  oscuro: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z",
};

export function ThemeToggle({ className = "" }: { className?: string }) {
  const preference = useSyncExternalStore(subscribe, readPreference, () => "sistema" as const);

  // Mantiene el documento sincronizado, también si cambia el tema del dispositivo.
  useEffect(() => {
    const media = window.matchMedia(DARK_QUERY);
    const apply = () => applyThemePreference(document.documentElement, preference, media.matches);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [preference]);

  function cycle() {
    const next = nextThemePreference(preference);
    memoryPreference = next;
    try {
      if (next === "sistema") window.localStorage.removeItem(THEME_STORAGE_KEY);
      else window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Sin almacenamiento: la preferencia dura mientras la página siga abierta.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }

  return <button type="button" className={`theme-toggle ${className}`.trim()} onClick={cycle} aria-label={themeButtonLabel(preference)} title={themeButtonLabel(preference)}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[preference]} /></svg>
    <span className="theme-toggle-text" aria-hidden="true">{THEME_LABELS[preference]}</span>
  </button>;
}
