"use client";

import { useRef, useState } from "react";

/** Guarda una vez por toque y recarga para mostrar lo que quedó en el servidor. */
export function useSave(path: string) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function send(method: "POST" | "PUT" | "PATCH" | "DELETE", body: object) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      // router.refresh() a veces nunca aplica la respuesta en Next 15.5. La recarga siempre muestra lo guardado.
      if (response.ok) return window.location.reload();
      setError((await response.json().catch(() => ({})) as { error?: string }).error ?? "No se pudo guardar.");
    } catch {
      setError("Se perdió la conexión. Puedes repetirlo sin duplicar nada.");
    }
    pending.current = false;
    setBusy(false);
  }
  return { error, setError, busy, send };
}
