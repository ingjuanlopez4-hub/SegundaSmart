"use client";

import { useRef, useState, type FormEvent } from "react";
import { replyInput } from "@/lib/messaging/input";
import { newRequestKey } from "@/lib/request-key";

/** Cualquier recarga borra la respuesta a medio escribir. */
export function confirmDiscard() {
  const draft = document.querySelector<HTMLTextAreaElement>("textarea[name=body]")?.value.trim();
  return !draft || window.confirm("¿Actualizar los mensajes? Se borrará la respuesta que estás escribiendo.");
}

/** Recarga completa: router.refresh() a veces nunca aplica la respuesta en Next 15.5. */
export function RefreshMessages() {
  const [busy, setBusy] = useState(false);
  return <button type="button" className="button secondary" disabled={busy} onClick={() => {
    if (!confirmDiscard()) return;
    setBusy(true);
    window.location.reload();
  }}>{busy ? "Actualizando…" : "Actualizar mensajes"}</button>;
}

export function ReplyForm({ businessId, conversationId }: { businessId: string; conversationId: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const retry = useRef({ body: "", key: "" });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const body = String(new FormData(form).get("body")).trim();
    // Si se pierde la respuesta HTTP, el mismo texto conserva la clave y no se envía dos veces.
    if (body !== retry.current.body) retry.current = { body, key: newRequestKey() };
    const input = replyInput.safeParse({ businessId, conversationId, requestKey: retry.current.key, body });
    if (!input.success) return setError(input.error.issues[0].message);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mensajes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data) });
      const result = await response.json() as { status?: string; reason?: string; error?: string };
      if (response.ok && result.status !== "rechazado") {
        form.reset();
        // Sin ver su respuesta, el vendedor podría repetir un mensaje ya enviado.
        return window.location.reload();
      }
      if (response.ok) retry.current = { body: "", key: "" };
      setError(!response.ok ? result.error ?? "No se pudo enviar." : "No se envió. " + (result.reason ?? "El canal rechazó el mensaje. Revísalo antes de intentar de nuevo."));
    } catch {
      setError("Se perdió la conexión. Reintenta con el mismo texto, no se enviará dos veces.");
    }
    pending.current = false;
    setBusy(false);
  }
  return <form method="post" className="panel stack" onSubmit={submit}>
    <fieldset className="stack" disabled={busy}>
      <label className="field">Tu respuesta<textarea name="body" required maxLength={4000} rows={3} autoComplete="off" /></label>
      <button className="button">{busy ? "Enviando…" : "Enviar respuesta"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}
