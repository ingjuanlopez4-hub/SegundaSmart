"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type FormEvent } from "react";
import { PrivateAmount } from "@/components/PrivateAmount";
import { channels, closed, crmInput, purposes, stages } from "@/lib/crm-input";
import type { listOpportunities } from "@/lib/crm";
import { formatMoney } from "@/lib/money";
import { reportDay, reportZone } from "@/lib/report-day";
import { newRequestKey } from "@/lib/request-key";

type Row = Awaited<ReturnType<typeof listOpportunities>>[number];
type Piece = { id: string; name: string; reference: string };
const date = new Intl.DateTimeFormat("es-MX", { timeZone: reportZone, dateStyle: "medium", timeStyle: "short" });

function allowsFollowUp(row: Row) {
  return row.customer.consents.find(c => c.purpose === "Seguimiento")?.granted === true;
}

function state(row: Row) {
  if (closed(row.status)) return row.status;
  if (row.product.status === "SOLD") return "Pieza vendida";
  if (row.product.reservation?.link?.opportunityId === row.id) return "Apartado vinculado";
  if (row.product.reservation) return "Pieza apartada";
  if (row.status === "Seguimiento pendiente" && !allowsFollowUp(row)) return "Seguimiento bloqueado";
  return row.status;
}

const ApplyChanges = createContext<(changed: Row[]) => void>(() => {});

function useRegistration(businessId: string, build: (form: HTMLFormElement) => object) {
  const applyChanges = useContext(ApplyChanges);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const pending = useRef(false);
  const retry = useRef({ payload: "", key: "" });
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const data = build(form);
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
      const result = JSON.parse(await response.text(), (key, value) =>
        key === "createdAt" || key === "updatedAt" ? new Date(value) : value);
      if (!response.ok) return setError(result.error);
      form.reset();
      retry.current.payload = "";
      setSaved(true);
      // Vincular también cambia el total del servidor y otras consultas de la pieza.
      if (parsed.data.action === "link") window.location.reload();
      else applyChanges(result.rows);
    } catch {
      setError("No se pudo confirmar el registro. Reintenta con los mismos datos.");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  const feedback = <>
    {error && <p role="alert" className="field-error">{error}</p>}
    {saved && <p role="status">Registro guardado.</p>}
  </>;
  return { submit, busy, feedback };
}

function ConsentForm({ row, purpose }: { row: Row; purpose: typeof purposes[number] }) {
  const last = row.customer.consents.find(c => c.purpose === purpose);
  const { submit, busy, feedback } = useRegistration(row.businessId, form => {
    const fields = new FormData(form);
    return { action: "consent", customerId: row.customerId, purpose, previousId: last?.id ?? null,
      granted: fields.get("decision") === "grant", source: fields.get("source") };
  });
  return <form onSubmit={submit}>
    <fieldset className="stack" disabled={busy}>
      <legend>{purpose} · {last ? last.granted ? "Autorizado" : "Baja" : "Sin permiso"}</legend>
      <label className="field">Decisión del cliente
        <select name="decision" required defaultValue="">
          <option value="">Elige una decisión</option>
          {!last?.granted && <option value="grant">Autorizó expresamente</option>}
          {last?.granted !== false && <option value="revoke">Solicitó la baja</option>}
        </select>
      </label>
      <label className="field">Dónde lo indicó
        <select name="source" required defaultValue="">
          <option value="">Elige el origen</option>
          {channels.map(c => <option key={c}>{c}</option>)}
        </select>
      </label>
      <button className="button secondary">{busy ? "Guardando…" : "Guardar decisión"}</button>
    </fieldset>
    {feedback}
  </form>;
}

function Permissions({ row }: { row: Row }) {
  const history = row.customer.consents;
  return <details>
    <summary>Permisos de contacto</summary>
    <div className="stack">
      <p>Aplica a todas las piezas de este cliente en tu negocio. La baja de seguimiento cancela sus pendientes. No se envían mensajes.</p>
      {purposes.map(purpose => <ConsentForm key={purpose + (history.find(c => c.purpose === purpose)?.id ?? "")}
        row={row} purpose={purpose} />)}
      {history.length ? <ol>{history.map(c => <li key={c.id}>
        {c.purpose} · {c.granted ? "Autorizado" : "Baja"} · {c.source} · {date.format(c.createdAt)} · {c.owner}
      </li>)}</ol> : <p>Sin decisiones registradas.</p>}
    </div>
  </details>;
}

function ContactForm({ businessId, row, products, today }: { today: string; businessId: string; row?: Row; products?: Piece[] }) {
  const [status, setStatus] = useState(row?.status ?? "Nueva");
  const sale = row?.product.sale;
  const reservation = row?.product.reservation;
  const { submit, busy, feedback } = useRegistration(businessId, form => {
    const fields = Object.fromEntries(new FormData(form));
    return !row ? { action: "create", ...fields } : sale ?
      { action: "link", id: row.id, saleId: sale.id } : reservation ?
      { action: "linkReservation", id: row.id, version: reservation.version } :
      { action: "update", id: row.id, version: row.updatedAt.toISOString(), ...fields };
  });
  const allowed = row && allowsFollowUp(row);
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
      {reservation ? <label>
        <input type="checkbox" required /> Confirmo que el apartado a nombre de {reservation.holder} corresponde a {row.customer.name} ({row.customer.phone}). Vincular no cambia el saldo ni registra una venta.
      </label> : sale ? <label><input type="checkbox" required /> Confirmo que {row.customer.name} compró esta pieza por <PrivateAmount>{formatMoney(sale.amountCents)}</PrivateAmount>. Vincular no genera otro cobro.</label> : <>
        {row && <label className="field">Estado<select name="status" value={status} onChange={e => setStatus(e.target.value)}>
          {stages.map(s => <option key={s} disabled={s === "Seguimiento pendiente" && !allowed}>{s}</option>)}</select>{!allowed && <small>Para dar seguimiento, registra el permiso del cliente.</small>}</label>}
        {status === "Seguimiento pendiente" && <label className="field">Fecha de seguimiento (Hermosillo)
          <input type="date" name="dueDay" required min={today} defaultValue={row?.followUp?.dueDay ?? today} />
          <small>Recordatorio interno. No se envían mensajes.</small>
        </label>}
        <label className="field">{closed(status) ? "Motivo de cierre" : "Próxima acción"}
          <input name="note" required minLength={2} maxLength={160} /></label>
      </>}
      <button className="button">{busy ? "Guardando…" : reservation ? "Vincular apartado" : sale ? "Vincular venta" : row ? "Guardar contacto" : "Registrar consulta"}</button>
    </fieldset>
    {feedback}
  </form>;
}

export function Clients({ businessId, rows: initialRows, products, initialDay }: { initialDay: string; businessId: string; rows: Row[]; products: Piece[] }) {
  const [today, setToday] = useState(initialDay);
  useEffect(() => {
    const timer = setInterval(() => setToday(reportDay()), 60_000);
    return () => clearInterval(timer);
  }, []);
  const [rows, setRows] = useState(initialRows);
  function applyChanges(changed: Row[]) {
    setRows(current => {
      const byId = new Map(current.map(row => [row.id, row]));
      for (const row of changed) {
        const previous = byId.get(row.id);
        if (previous && previous.updatedAt > row.updatedAt) continue;
        if (previous && (previous.customer.consents[0]?.id ?? 0) > (row.customer.consents[0]?.id ?? 0)) continue;
        byId.set(row.id, row);
      }
      return [...byId.values()].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    });
  }
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const term = query.trim().toLowerCase();
  const agenda = filter === "Agenda";
  const matches = rows.filter(row => (!filter || state(row) === (agenda ? "Seguimiento pendiente" : filter)) &&
    ([row.customer.name, row.product.name, row.product.reference].some(value => value.toLowerCase().includes(term)) ||
      (/^[+0-9 ().-]+$/.test(term) && row.customer.phone.includes(term.replace(/[ ().-]/g, "")))));
  if (agenda) matches.sort((a, b) => (a.followUp?.dueDay ?? "").localeCompare(b.followUp?.dueDay ?? ""));
  return <ApplyChanges.Provider value={applyChanges}>
    <details className="panel crm-new">
      <summary>Nueva consulta</summary>
      {products.length ? <ContactForm today={today} businessId={businessId} products={products} /> :
        <Link className="button" href="/app/productos/nuevo">Agregar una pieza disponible</Link>}
    </details>
    {rows.length > 0 && <div className="crm-fields">
      <label className="field">Buscar<input type="search" placeholder="Nombre, teléfono o pieza" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <label className="field">Filtrar por estado o agenda<select value={filter} onChange={e => setFilter(e.target.value)}>
        <option value="">Todos</option>
        <option value="Agenda">Agenda por fecha</option>
        {[...stages, "Seguimiento bloqueado", "Pieza apartada", "Apartado vinculado", "Pieza vendida", "Ganada"].map(s => <option key={s}>{s}</option>)}
      </select></label>
    </div>}
    <p role="status" className="muted">{!rows.length ? "Aún no hay clientes. Abre Nueva consulta para registrar el primer interés." :
      matches.length ? "Oportunidades encontradas · " + matches.length : "Sin coincidencias. Revisa el nombre o cambia el filtro."}</p>
    {matches.map(row => {
      const stage = state(row);
      const day = row.followUp?.dueDay;
      const available = !closed(stage) && row.product.status === "AVAILABLE" && !row.product.reservation;
      const canLinkReservation = stage === "Pieza apartada" && !row.product.reservation?.link;
      const canLink = stage === "Pieza vendida" && row.product.sale && !row.product.sale.opportunity;
      return <article key={row.id} className="panel stack">
        <header className="cluster"><h2>{row.customer.name}</h2><strong>{stage}</strong></header>
        <div>
          <p>{row.product.name} · {row.product.reference}</p>
          <p>Importe inicial · <PrivateAmount>{formatMoney(row.amountCents)}</PrivateAmount> MXN</p>
          <p className="muted">{row.origin} · {date.format(row.updatedAt)} · {row.owner}</p>
        </div>
        {available && stage === "Seguimiento pendiente" && <p>
          <strong>{!day ? "Sin fecha" : day < today ? "Vencido" : day === today ? "Hoy" : "Programado"}</strong>
          {day && <> · <time dateTime={day}>{day.split("-").reverse().join("/")}</time></>}
        </p>}
        {available && row.nextAction && stage !== "Seguimiento bloqueado" && <p><strong>Próxima acción</strong> · {row.nextAction}</p>}
        {row.lossReason && <p>Motivo · {row.lossReason}</p>}
        <Permissions row={row} />
        <details>
          <summary>Contacto e historial ({row.events.length})</summary>
          <p>{row.customer.phone} · Atención humana</p>
          <ol>{row.events.map(e => <li key={e.requestKey}>
            <small>{date.format(e.createdAt)} · {e.owner} · {e.status}</small><p>{e.note}</p>
          </li>)}</ol>
          {(available || canLink || canLinkReservation) && <ContactForm today={today} key={row.product.reservation?.version ?? row.updatedAt.toISOString()} row={row} businessId={businessId} />}
        </details>
        {available && <div className="cluster">
          <Link className="button secondary" href={"/app/inventario?q=" + encodeURIComponent(row.product.reference)}>Ver pieza</Link>
          <Link className="button" href={"/app/ventas?producto=" + row.productId}>Registrar venta</Link>
        </div>}
        {canLinkReservation && <p>Verifica el teléfono y vincula el apartado desde Contacto e historial.</p>}
        {canLink && <p>Si fue su compra, vincula la venta desde Contacto e historial.</p>}
      </article>;
    })}
  </ApplyChanges.Provider>;
}
