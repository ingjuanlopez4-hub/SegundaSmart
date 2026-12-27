"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { PrivateAmount } from "@/components/PrivateAmount";
import { channels, closed, crmInput, stages } from "@/lib/crm-input";
import type { listOpportunities } from "@/lib/crm";
import { formatMoney } from "@/lib/money";
import { reportZone } from "@/lib/report-day";
import { newRequestKey } from "@/lib/request-key";

type Row = Awaited<ReturnType<typeof listOpportunities>>[number];
type Piece = { id: string; name: string; reference: string };
const date = new Intl.DateTimeFormat("es-MX", { timeZone: reportZone, dateStyle: "medium", timeStyle: "short" });

function state(row: Row) {
  if (closed(row.status)) return row.status;
  if (row.product.status === "SOLD") return "Pieza vendida";
  return row.product.reservation ? "Pieza apartada" : row.status;
}

function ContactForm({ businessId, row, products }: { businessId: string; row?: Row; products?: Piece[] }) {
  const router = useRouter();
  const [status, setStatus] = useState(row?.status ?? "Nueva");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);
  const retry = useRef({ payload: "", key: "" });
  const sale = row?.product.sale;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    const data = !row ? { action: "create", ...fields } : sale ?
      { action: "link", id: row.id, saleId: sale.id } :
      { action: "update", id: row.id, version: row.updatedAt.toISOString(), ...fields };
    const payload = JSON.stringify(data);
    if (payload !== retry.current.payload) retry.current = { payload, key: newRequestKey() };
    const parsed = crmInput.safeParse({ ...data, businessId, requestKey: retry.current.key });
    setSaved(false);
    if (!parsed.success) return setError(parsed.error.issues[0].message);
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/clientes", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data) });
      const result = await response.json();
      if (!response.ok) return setError(result.error);
      form.reset();
      retry.current.payload = "";
      setSaved(true);
      router.refresh();
    } catch {
      setError("No se pudo confirmar el registro. Reintenta con los mismos datos.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return <form onSubmit={submit}>
    <fieldset className="stack" disabled={busy}>
      {products && <>
        <div className="crm-fields">
          <label className="field">Nombre<input name="name" required minLength={2} maxLength={60} autoComplete="off" /></label>
          <label className="field">Teléfono en México<input name="phone" type="tel" required maxLength={30} autoComplete="off" placeholder="10 dígitos" /></label>
          <label className="field">Pieza<select name="productId" required defaultValue=""><option value="">Elige una pieza</option>
            {products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.reference}</option>)}</select></label>
          <label className="field">Canal<select name="origin">{channels.map(c => <option key={c}>{c}</option>)}</select></label>
        </div>
        <small>Registrar una consulta no envía mensajes ni autoriza contactos comerciales.</small>
      </>}
      {sale ? <label><input type="checkbox" required /> Confirmo que {row.customer.name} compró esta pieza por <PrivateAmount>{formatMoney(sale.amountCents)}</PrivateAmount>. Vincular no genera otro cobro.</label> : <>
        {row && <label className="field">Estado<select name="status" value={status} onChange={e => setStatus(e.target.value)}>
          {stages.map(s => <option key={s}>{s}</option>)}</select></label>}
        <label className="field">{closed(status) ? "Motivo de cierre" : "Próxima acción"}
          <input name="note" required minLength={2} maxLength={160} /></label>
      </>}
      <button className="button">{busy ? "Guardando…" : sale ? "Vincular venta" : row ? "Guardar contacto" : "Registrar consulta"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
    {saved && <p role="status">Registro guardado.</p>}
  </form>;
}

export function Clients({ businessId, rows, products }: { businessId: string; rows: Row[]; products: Piece[] }) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const term = query.trim().toLowerCase();
  const matches = rows.filter(row => (!filter || state(row) === filter) &&
    ([row.customer.name, row.product.name, row.product.reference].some(value => value.toLowerCase().includes(term)) ||
      (/^[+0-9 ().-]+$/.test(term) && row.customer.phone.includes(term.replace(/[ ().-]/g, "")))));
  return <>
    <details className="panel crm-new">
      <summary>Nueva consulta</summary>
      {products.length ? <ContactForm businessId={businessId} products={products} /> :
        <Link className="button" href="/app/productos/nuevo">Agregar una pieza disponible</Link>}
    </details>
    {rows.length > 0 && <div className="crm-fields">
      <label className="field">Buscar<input type="search" placeholder="Nombre, teléfono o pieza" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label className="field">Filtrar por estado<select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">Todos</option>
        {[...stages, "Pieza apartada", "Pieza vendida", "Ganada"].map(s => <option key={s}>{s}</option>)}
      </select></label>
    </div>}
    <p role="status" className="muted">{!rows.length ? "Aún no hay clientes. Abre Nueva consulta para registrar el primer interés." :
      matches.length ? "Oportunidades encontradas · " + matches.length : "Sin coincidencias. Revisa el nombre o cambia el filtro."}</p>
    {matches.map(row => {
      const stage = state(row);
      const available = !closed(stage) && row.product.status === "AVAILABLE" && !row.product.reservation;
      const canLink = stage === "Pieza vendida" && row.product.sale && !row.product.sale.opportunity;
      return <article key={row.id} className="panel stack">
        <header className="cluster"><h2>{row.customer.name}</h2><strong>{stage}</strong></header>
        <div>
          <p>{row.product.name} · {row.product.reference}</p>
          <p>Importe inicial · <PrivateAmount>{formatMoney(row.amountCents)}</PrivateAmount> MXN</p>
          <p className="muted">{row.origin} · {date.format(row.updatedAt)} · {row.owner}</p>
        </div>
        {available && <p><strong>Próxima acción</strong> · {row.nextAction}</p>}
        {row.lossReason && <p>Motivo · {row.lossReason}</p>}
        <details>
          <summary>Contacto e historial ({row.events.length})</summary>
          <p>{row.customer.phone} · Atención humana</p>
          <ol>{row.events.map(e => <li key={e.requestKey}>
            <small>{date.format(e.createdAt)} · {e.owner} · {e.status}</small><p>{e.note}</p>
          </li>)}</ol>
          {(available || canLink) && <ContactForm key={row.updatedAt.toISOString()} row={row} businessId={businessId} />}
        </details>
        {available && <div className="cluster">
          <Link className="button secondary" href={"/app/inventario?q=" + encodeURIComponent(row.product.reference)}>Ver pieza</Link>
          <Link className="button" href={"/app/ventas?producto=" + row.productId}>Registrar venta</Link>
        </div>}
        {canLink && <p>Si fue su compra, vincula la venta desde Contacto e historial.</p>}
      </article>;
    })}
  </>;
}
