"use client";

import { useRef, useState, type FormEvent } from "react";
import { confirmDiscard } from "./ReplyForm";

export function InquiryForm({ businessId, conversationId, products }: { businessId: string; conversationId: string; products: { id: string; name: string; reference: string }[] }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || !confirmDiscard()) return;
    const productId = new FormData(event.currentTarget).get("productId");
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/mensajes/consulta", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ businessId, conversationId, productId }) });
      if (response.ok) return window.location.reload();
      setError(((await response.json()) as { error?: string }).error ?? "No se pudo vincular.");
    } catch {
      setError("Se perdió la conexión. Repetir no crea otra consulta.");
    }
    pending.current = false;
    setBusy(false);
  }
  return <form className="stack" onSubmit={submit}>
    <label className="field">¿Por qué pieza pregunta?<select name="productId" required defaultValue="">
      <option value="">Elige una pieza</option>
      {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.reference}</option>)}</select></label>
    <button className="button secondary" disabled={busy}>{busy ? "Vinculando…" : "Vincular pieza"}</button>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}
