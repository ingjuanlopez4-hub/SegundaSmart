"use client";

import { useId, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { costCompletion } from "@/lib/validation";

/** Registra el costo de una pieza guardada sin él; su ganancia deja de estar incompleta. */
export function CostCompletion({ productId, name }: { productId: string; name: string }) {
  const id = useId();
  const [cost, setCost] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const busy = useRef(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const parsed = costCompletion.safeParse({ cost });
    if (!parsed.success) {
      setMessage("Escribe el costo de 0 a 1,000,000 MXN, con hasta dos decimales.");
      event.currentTarget.querySelector("input")?.focus();
      return;
    }
    if (!window.confirm(`¿Registrar ${formatMoney(parsed.data.cost)} como costo de “${name}”? Se usará para calcular su ganancia.`)) return;
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(`/api/productos/${productId}/costo`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cost }),
      });
      const data = await response.json().catch(() => ({})) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "No se pudo guardar el costo.");
      setDone(true);
      // router.refresh() a veces nunca aplica los datos nuevos en Next 15.5.
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message : "Revisa tu conexión e intenta de nuevo.");
      busy.current = false;
      setPending(false);
    }
  }

  if (done) return <p className="cost-completion" role="status">Costo registrado. Actualizando ganancias…</p>;
  return <form className="cost-completion" onSubmit={submit} noValidate>
    <label htmlFor={id}>Completa el costo (MXN)</label>
    <div className="cost-completion-row">
      <input id={id} type="number" inputMode="decimal" min="0" max="1000000" step="0.01" required placeholder="0.00"
        value={cost} disabled={pending} aria-invalid={Boolean(message)} aria-describedby={message ? `${id}-error` : undefined}
        onChange={event => { setCost(event.target.value); setMessage(""); }} />
      <button className="button secondary" disabled={pending}>{pending ? "Guardando…" : "Guardar costo"}</button>
    </div>
    {message && <span className="field-error" id={`${id}-error`} role="alert">{message}</span>}
  </form>;
}
