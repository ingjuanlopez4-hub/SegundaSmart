"use client";

import { useSyncExternalStore } from "react";
import { AMOUNTS_CHANGE_EVENT, AMOUNTS_STORAGE_KEY, HIDDEN_AMOUNTS, amountsButtonLabel, applyAmountsHidden, parseAmountsHidden } from "@/lib/amount-privacy";

// Respaldo cuando el navegador bloquea localStorage.
let memoryHidden = false;

function readHidden(): boolean {
  try {
    return parseAmountsHidden(window.localStorage.getItem(AMOUNTS_STORAGE_KEY));
  } catch {
    return memoryHidden;
  }
}

function subscribe(onChange: () => void) {
  // Otra pestaña cambió la preferencia: el documento se actualiza aquí.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== AMOUNTS_STORAGE_KEY) return;
    applyAmountsHidden(document.documentElement, readHidden());
    onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(AMOUNTS_CHANGE_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(AMOUNTS_CHANGE_EVENT, onChange);
  };
}

export function AmountsToggle() {
  const hidden = useSyncExternalStore(subscribe, readHidden, () => false);

  // Sin efecto de sincronización al montar: durante la hidratación React usa el
  // valor del servidor (visible) y mostraría los importes un instante. El atributo
  // lo ponen el script inicial, toggle() y los cambios de otra pestaña.
  function toggle() {
    const next = !hidden;
    memoryHidden = next;
    try {
      if (next) window.localStorage.setItem(AMOUNTS_STORAGE_KEY, HIDDEN_AMOUNTS);
      else window.localStorage.removeItem(AMOUNTS_STORAGE_KEY);
    } catch {
      // Sin almacenamiento: la preferencia dura mientras la página esté abierta.
    }
    applyAmountsHidden(document.documentElement, next);
    window.dispatchEvent(new Event(AMOUNTS_CHANGE_EVENT));
  }

  return <button type="button" className="button secondary amounts-toggle" onClick={toggle}>
    <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {hidden ? <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" /> : <path d="M3 3l18 18 M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1 M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6 M9.9 9.9a3 3 0 0 0 4.2 4.2" />}
    </svg>
    {amountsButtonLabel(hidden)}
  </button>;
}
