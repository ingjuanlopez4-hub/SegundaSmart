"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { replyInput } from "@/lib/messaging/input";
import { newRequestKey } from "@/lib/request-key";

export function RefreshMessages() {
  const router = useRouter();
  const [busy, start] = useTransition();
  return <button type="button" className="button secondary" disabled={busy} onClick={() => start(() => router.refresh())}>
    {busy ? "Actualizando…" : "Actualizar mensajes"}</button>;
}

export function ReplyForm({ businessId, conversationId }: { businessId: string; conversationId: string }) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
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
    setNotice("");
    if (!input.success) return setError(input.error.issues[0].message);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mensajes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input.data) });
      const result = await response.json() as { status?: string; error?: string };
      if (!response.ok) return setError(result.error ?? "No se pudo enviar.");
      retry.current = { body: "", key: "" };
      router.refresh();
      if (result.status === "rechazado") return setError("El canal rechazó el mensaje. Revísalo antes de intentar de nuevo.");
      form.reset();
      setNotice(result.status === "aceptado" ? "Mensaje aceptado por el canal."
        : "No se pudo confirmar el envío. Revisa el canal antes de repetirlo.");
    } catch {
      setError("Se perdió la conexión. Reintenta con el mismo texto, no se enviará dos veces.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <form className="panel stack" onSubmit={submit}>
    <fieldset className="stack" disabled={busy}>
      <label className="field">Tu respuesta<textarea name="body" required maxLength={4000} rows={3} /></label>
      <button className="button">{busy ? "Enviando…" : "Enviar respuesta"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
    {notice && <p role="status">{notice}</p>}
  </form>;
}
