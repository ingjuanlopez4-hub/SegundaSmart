"use client";

import { useId, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { priceChange } from "@/lib/validation";
import { useSales } from "./SaleSync";

type Props = { productId: string; name: string; previous: number; cost: number; costPending?: boolean };

export function PriceReview({ productId, name, previous, cost, costPending = false }: Props) {
  const { rows } = useSales();
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [price, setPrice] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const lock = useRef(false);
  const payload = { productId, previous, cost, price };
  const parsed = priceChange.safeParse(payload);
  const next = parsed.success ? parsed.data.price : null;
  if (rows.some(row => row.productId === productId)) return <small>Revisa la venta pendiente antes de cambiar el precio.</small>;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!next || lock.current || conflict) return;
    if (!window.confirm(`¿Cambiar el precio publicado de “${name}” de ${formatMoney(previous)} a ${formatMoney(next)} MXN?`)) return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/productos/precio", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload), signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok) {
        setConflict(response.status === 409);
        setError(data.error ?? "No pudimos actualizar el precio.");
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.set("movimiento", "price");
      url.hash = "producto-" + productId;
      window.location.replace(url);
    } catch {
      setError("No pudimos confirmar el cambio. Revisa la conexión y el precio publicado antes de reintentar.");
    } finally {
      lock.current = false;
      setPending(false);
    }
  }

  return <>
    <button className="button secondary review-trigger" type="button" onClick={() => {
      setPrice(""); setError(""); setConflict(false);
      dialog.current?.showModal();
    }}>Revisar precio</button>
    <dialog className="share-dialog price-review" ref={dialog} aria-labelledby={id}
      onCancel={event => { if (pending) event.preventDefault(); }}>
      <form onSubmit={save} className="stack">
        <div><p className="kicker">Revisar precio · MXN</p><h2 id={id}>{name}</h2></div>
        <div className="review-values">
          <span>Publicado<strong>{formatMoney(previous)}</strong></span>
          <span>Costo<strong>{costPending ? "Pendiente" : formatMoney(cost)}</strong></span>
        </div>
        <label className="field">Nuevo precio (MXN)
          <input type="number" inputMode="decimal" required min="0.01" max="1000000" step="0.01"
            placeholder={(previous / 100).toFixed(2)} value={price} disabled={pending || conflict}
            onChange={event => { setPrice(event.target.value); setError(""); }} />
        </label>
        <div className="estimate-note" aria-live="polite">
          <span>Ganancia bruta estimada</span>
          <strong>{costPending ? "Pendiente · falta el costo" : next ? formatMoney(next - cost) : "Escribe un nuevo precio"}</strong>
          {next && <small>{next < previous ? "Rebaja" : "Aumento"} de {formatMoney(Math.abs(previous - next))} respecto al precio publicado.</small>}
          {next && !costPending && next < cost && <small role="alert">El precio está por debajo del costo.</small>}
        </div>
        {price && !next && <span role="alert">Usa un precio diferente, entre $0.01 y $1,000,000, con hasta dos decimales.</span>}
        <small>Al guardar, el nuevo precio se verá en el catálogo público.</small>
        {error && <div className="alert" role="alert">{error}</div>}
        {conflict ? <button type="button" className="button" onClick={() => window.location.reload()}>Actualizar inventario</button>
          : <button className="button" disabled={!next || pending}>{pending ? "Guardando…" : "Guardar precio"}</button>}
        <button className="button secondary" type="button" disabled={pending} onClick={() => dialog.current?.close()}>Cancelar</button>
      </form>
    </dialog>
  </>;
}
