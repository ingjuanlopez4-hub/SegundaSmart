"use client";

import { useEffect, useRef, useState } from "react";
import { channels, template, type Channel, type Draft } from "@/lib/publication";

type Props = {
  productId?: string;
  original: string;
  channel: Channel;
  changeChannel: (channel: Channel) => void;
  apply: (text: string) => void;
  unavailable: () => void;
};

export function PublicationAssistant({ productId, original, channel, changeChannel, apply, unavailable }: Props) {
  const [draft, setDraft] = useState<Draft>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const current = useRef<AbortController | null>(null);
  useEffect(() => () => current.current?.abort(), []);

  function cancel() {
    current.current?.abort();
    current.current = null;
    setLoading(false);
    setError("");
    setDraft(undefined);
  }

  async function generate() {
    cancel();
    if (!productId) return setDraft(template(original, channel));
    const controller = new AbortController();
    current.current = controller;
    setLoading(true);
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await fetch("/api/ai/publicacion", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, channel }), signal: controller.signal,
      });
      if (current.current !== controller) return;
      if (response.status === 409) return unavailable();
      if (response.status === 401) return setError("Inicia sesión de nuevo para generar un texto.");
      if (!response.ok) throw new Error();
      const result: Draft = await response.json();
      if (!result.text?.trim() || result.text.length > 1200) throw new Error();
      if (current.current === controller) setDraft(result);
    } catch {
      if (current.current === controller) setDraft(template(original, channel));
    } finally {
      clearTimeout(timer);
      if (current.current === controller) {
        current.current = null;
        setLoading(false);
      }
    }
  }

  return <div className="publication-tools">
    <div className="publication-controls">
      <select aria-label="Canal de publicación" value={channel} onChange={event => {
        cancel();
        changeChannel(event.target.value as Channel);
      }}>
        {channels.map(option => <option key={option}>{option}</option>)}
      </select>
      <button type="button" className="button secondary" onClick={loading ? cancel : generate}>
        {loading ? "Cancelar" : productId ? "Sugerir con IA" : "Sugerir texto"}
      </button>
    </div>
    <span role="status">{loading ? "Preparando texto… Puedes seguir editando." : error}</span>
    {draft && <div className="publication-draft">
      <strong>{draft.source === "ai" ? "Sugerencia de IA" : productId ? "IA no disponible · Plantilla local" : "Plantilla de prueba"}</strong>
      <p>{draft.text}</p>
      <div className="cluster">
        <button type="button" className="button" onClick={() => { apply(draft.text); cancel(); }}>Usar texto</button>
        <button type="button" className="link-button" onClick={cancel}>Descartar</button>
      </div>
    </div>}
  </div>;
}
