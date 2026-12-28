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

type Draft = { id: string; body: string; notices: string[] };

export function ReplyForm({ businessId, conversationId }: { businessId: string; conversationId: string }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"" | "sugerir" | "enviar">("");
  const [draft, setDraft] = useState<Draft | null>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(false);
  const retry = useRef({ payload: "", key: "" });

  async function post<T>(url: string, body: object) {
    const response = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return { ok: response.ok, result: await response.json() as T & { error?: string } };
  }
  async function suggest() {
    if (pending.current || !field.current) return;
    if (field.current.value.trim() && !window.confirm("¿Reemplazar lo que escribiste con una sugerencia?")) return;
    pending.current = true;
    setBusy("sugerir");
    setError("");
    try {
      const { ok, result } = await post<Draft>("/api/mensajes/borrador", { businessId, conversationId });
      if (ok) {
        setDraft(result);
        field.current.value = result.body;
      } else setError(result.error ?? "No se pudo preparar la sugerencia. Escribe tu respuesta.");
    } catch {
      setError("Se perdió la conexión. Puedes escribir tu respuesta.");
    }
    pending.current = false;
    setBusy("");
    // El campo se habilita en el siguiente render.
    setTimeout(() => field.current?.focus());
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = { businessId, conversationId, body: String(new FormData(form).get("body")).trim(), draftId: draft?.id };
    // Si se pierde la respuesta HTTP, el mismo texto conserva la clave y no se envía dos veces.
    const payload = JSON.stringify(data);
    if (payload !== retry.current.payload) retry.current = { payload, key: newRequestKey() };
    const input = replyInput.safeParse({ ...data, requestKey: retry.current.key });
    if (!input.success) return setError(input.error.issues[0].message);
    pending.current = true;
    setBusy("enviar");
    setError("");
    try {
      const { ok, result } = await post<{ status?: string; reason?: string }>("/api/mensajes", input.data);
      if (ok && result.status !== "rechazado") {
        form.reset();
        // Sin ver su respuesta, el vendedor podría repetir un mensaje ya enviado.
        return window.location.reload();
      }
      if (ok) {
        // El intento rechazado ya usó el borrador.
        retry.current = { payload: "", key: "" };
        setDraft(null);
      }
      setError(!ok ? result.error ?? "No se pudo enviar." : "No se envió. " + (result.reason ?? "El canal rechazó el mensaje. Revísalo antes de intentar de nuevo."));
    } catch {
      setError("Se perdió la conexión. Reintenta con el mismo texto, no se enviará dos veces.");
    }
    pending.current = false;
    setBusy("");
  }
  return <form method="post" className="panel stack" onSubmit={submit}>
    <fieldset className="stack" disabled={busy !== ""}>
      <button type="button" className="button secondary" onClick={suggest}>{busy === "sugerir" ? "Preparando…" : "Sugerir respuesta"}</button>
      {draft && <div role="status" className="estimate-note"><strong>Revisa la sugerencia antes de enviarla</strong>
        {draft.notices.map(notice => <span key={notice}>{notice}</span>)}
        <small>Usa los datos publicados de tu tienda. Puedes cambiar todo el texto.</small></div>}
      <label className="field">Tu respuesta<textarea ref={field} name="body" required maxLength={4000} rows={3} autoComplete="off"
        onChange={event => { if (!event.target.value.trim()) setDraft(null); }} /></label>
      <button className="button">{busy === "enviar" ? "Enviando…" : "Enviar respuesta"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}
