"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useSave } from "@/components/useSave";
import type { getAssistance } from "@/lib/messaging/assistant";
import { followUpHours, inquiryInput, scheduleInput } from "@/lib/messaging/input";
import { formatMoney } from "@/lib/money";
import { newRequestKey } from "@/lib/request-key";

type Assistance = NonNullable<Awaited<ReturnType<typeof getAssistance>>>;
type Opportunity = Assistance["opportunities"][number];
type Task = { id: string; body: string; due: string; status: string; reason: string | null; owner: string };
type Ids = { businessId: string; conversationId: string };

/** Conserva la clave mientras no cambien los datos: reintentar no duplica. */
function useKey() {
  const retry = useRef({ payload: "", key: "" });
  return (data: object) => {
    const payload = JSON.stringify(data);
    if (payload !== retry.current.payload) retry.current = { payload, key: newRequestKey() };
    return { ...data, requestKey: retry.current.key };
  };
}

function RegisterForm({ pieces, ...ids }: Ids & { pieces: Assistance["pieces"] }) {
  const { error, setError, busy, send } = useSave("/api/mensajes/consulta");
  const withKey = useKey();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = inquiryInput.safeParse(withKey({ ...ids, productId: new FormData(event.currentTarget).get("productId") }));
    if (!input.success) return setError(input.error.issues[0].message);
    void send("POST", input.data);
  }
  return <form method="post" className="stack" onSubmit={submit} noValidate>
    <fieldset className="stack" disabled={busy}>
      <label className="field">¿Por cuál pieza pregunta?<select name="productId" required defaultValue="">
        <option value="">Elige una pieza</option>
        {pieces.map(p => <option key={p.id} value={p.id}>{p.name} · {p.reference} · {formatMoney(p.priceCents)}</option>)}</select></label>
      <button className="button secondary">{busy ? "Guardando…" : "Registrar interés"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}

const followUpText = ({ piece }: Opportunity) =>
  `¡Hola! ¿Te sigue interesando ${piece.name} (${piece.reference})? Sigue disponible en ${formatMoney(piece.priceCents)} MXN.`;

function ScheduleForm({ options, ...ids }: Ids & { options: Opportunity[] }) {
  const { error, setError, busy, send } = useSave("/api/mensajes/seguimiento");
  const withKey = useKey();
  const [chosen, setChosen] = useState(options[0]);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = scheduleInput.safeParse(withKey({ ...ids, opportunityId: chosen.id, hours: Number(data.get("hours")), body: String(data.get("body")) }));
    if (!input.success) return setError(input.error.issues[0].message);
    void send("POST", input.data);
  }
  return <details><summary>Programar seguimiento</summary>
    <form method="post" className="stack" onSubmit={submit} noValidate>
      <fieldset className="stack" disabled={busy}>
        {options.length > 1 && <label className="field">Pieza<select value={chosen.id} onChange={event =>
          setChosen(options.find(o => o.id === event.target.value) ?? options[0])}>
          {options.map(o => <option key={o.id} value={o.id}>{o.piece.name}</option>)}</select></label>}
        <label className="field">Enviar si no contesta en<select name="hours" defaultValue={followUpHours[1]}>
          {followUpHours.map(h => <option key={h} value={h}>{h} horas</option>)}</select></label>
        <label className="field">Mensaje<textarea key={chosen.id} name="body" rows={4} required maxLength={1000} defaultValue={followUpText(chosen)} /></label>
        <small className="muted">Se envía una sola vez. Se cancela si el cliente contesta, le escribes antes, pide la baja, cambia el precio o la pieza deja de estar disponible.</small>
        <button className="button">{busy ? "Programando…" : "Aprobar y programar"}</button>
      </fieldset>
      {error && <p role="alert" className="field-error">{error}</p>}
    </form></details>;
}

const labels: Record<string, string> = { programado: "Programado", enviado: "Enviado", cancelado: "Cancelado", fallido: "No se envió", incierto: "Sin confirmar" };
function TaskItem({ businessId, task }: { businessId: string; task: Task }) {
  const { error, busy, send } = useSave("/api/mensajes/seguimiento");
  const active = task.status === "programado";
  return <li><strong>{labels[task.status] ?? task.status}</strong> · {task.due} · {task.owner}
    <p>{active ? task.body : task.reason}</p>
    {active && <button type="button" className="button secondary" disabled={busy} onClick={() => void send("DELETE", { businessId, id: task.id })}>
      {busy ? "Cancelando…" : "Cancelar seguimiento"}</button>}
    {error && <p role="alert" className="field-error">{error}</p>}</li>;
}

export function Interest({ businessId, conversationId, assistance, blocked, ready, scheduled }: Ids & {
  assistance: Assistance; blocked: boolean; ready: boolean; scheduled: Task[] }) {
  const { opportunities, pieces, canRegister, consented } = assistance;
  const available = opportunities.filter(o => o.piece.available);
  const active = scheduled.some(task => task.status === "programado");
  const ids = { businessId, conversationId };
  return <section className="panel stack" aria-labelledby="interes">
    <h2 id="interes">Piezas de interés</h2>
    {opportunities.length ? <ul className="inbox-interest">{opportunities.map(({ id, status, piece }) => <li key={id}>
      <a href={"/app/clientes#contacto-" + id}>{piece.name}</a> · {formatMoney(piece.priceCents)}
      <small className="muted">{piece.reference} · {piece.available ? status : "Ya no está disponible"}</small>
      {piece.available && <Link className="button secondary" href={"/app/ventas?producto=" + piece.id}>Registrar venta</Link>}
    </li>)}</ul> : <p className="muted">Sin piezas registradas. Los mensajes con la referencia o el enlace del catálogo se registran solos.</p>}
    {!canRegister ? <p>El canal no compartió su teléfono. <Link href="/app/clientes">Regístralo en Clientes</Link></p>
      : pieces.length > 0 && <RegisterForm key={pieces.length} pieces={pieces} {...ids} />}
    {scheduled.length > 0 && <><h3>Seguimientos</h3><ul className="inbox-interest">{scheduled.map(task =>
      <TaskItem key={task.id + task.status} businessId={businessId} task={task} />)}</ul></>}
    {available.length > 0 && !active && !blocked && (!consented
      ? <p className="muted">Para programar un seguimiento registra el permiso del cliente en <Link href="/app/clientes">Clientes</Link>.</p>
      : ready ? <ScheduleForm options={available} {...ids} /> : <p className="muted">El servidor no tiene activo el envío programado.</p>)}
  </section>;
}
