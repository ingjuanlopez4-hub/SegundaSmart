import { useState } from "react";
import { DraftNote } from "@/components/DraftNote";
import type { Piece, Shop } from "@/lib/demo";
import { contact, followUpText, questions, tourDraft, tourPiece, tourResult, type Question, type TourChange } from "@/lib/demo-tour";
import { mx } from "./forms";

type Props = { shop: Shop; busy: boolean; hidden: boolean; commit: (change: TourChange) => Promise<boolean>;
  sell: (piece: Piece, id: string, name: string) => void; add: () => void };
const statuses = { programado: "Programado para dentro de 4 horas", enviado: "Enviado en la simulación", cancelado: "Cancelado" };

export function DemoTour({ shop, busy, hidden, commit, sell, add }: Props) {
  const { tour } = shop;
  const pieces = shop.pieces.filter(p => !p.sale && !p.held);
  const piece = tourPiece(shop);
  const free = !!piece && !piece.sale && !piece.held;
  const [code, setCode] = useState("");
  const [question, setQuestion] = useState<Question>("disponible");
  const [reply, setReply] = useState("");
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState<string>();
  const draft = tourDraft(shop);
  const result = tourResult(shop);
  const answered = tour?.messages.some(m => m.own);
  const chosen = tour?.code ?? (code || pieces[0]?.code);
  const amount = (cents: number) => hidden ? "••••" : mx(cents);

  return <section className="stack demo-chat" aria-label="Recorrido de una venta">
    <p className="muted">De la pregunta de un cliente a la venta, con datos ficticios. No se envía nada fuera de este navegador.</p>

    {(!tour || free) && <form className="panel stack" onSubmit={event => {
      event.preventDefault();
      if (chosen) void commit({ type: "tour", action: "ask", code: chosen, question });
    }}>
      <h2>1. Llega una consulta</h2>
      {!pieces.length && !tour ? <>
        <p>No hay piezas disponibles para el recorrido.</p>
        <button type="button" className="button" onClick={add}>Agregar pieza</button>
      </> : <fieldset className="stack" disabled={busy}>
        {!tour && <label className="field">Pieza del catálogo<select value={chosen} onChange={e => setCode(e.target.value)}>
          {pieces.map(p => <option key={p.code} value={p.code}>{p.code} · {p.name}</option>)}</select></label>}
        <label className="field">Pregunta de {contact.name}<select value={question} onChange={e => setQuestion(e.target.value as Question)}>
          {Object.entries(questions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button className={tour ? "button secondary" : "button"}>{tour ? "Recibir otra pregunta" : "Recibir mensaje"}</button>
      </fieldset>}
    </form>}

    {tour && <>
      <p role="status">{contact.name} quedó registrada en Interesados con {piece?.name ?? tour.code}.</p>
      <ol aria-label="Mensajes del recorrido">{tour.messages.map((m, i) => <li key={i} className={m.own ? "demo-reply" : undefined}>
        <small>{m.own ? (m.label ?? "Tu respuesta") + " · Simulada" : contact.name}</small><p>{m.body}</p></li>)}</ol>
    </>}

    {free && draft && <form className="panel stack" onSubmit={async event => {
      event.preventDefault();
      if (await commit({ type: "tour", action: "reply", body: reply })) setReply("");
    }}>
      <h2>2. Contesta</h2>
      <DraftNote draft={draft} />
      <fieldset className="stack" disabled={busy}>
        {draft.text && <button type="button" className="button secondary" onClick={() => setReply(draft.text!)}>Usar borrador</button>}
        <label className="field">Tu respuesta<textarea required rows={reply ? 5 : 2} maxLength={1000} value={reply} onChange={e => setReply(e.target.value)} /></label>
        <button className="button" disabled={!reply.trim()}>Simular respuesta</button>
      </fieldset>
    </form>}

    {tour && piece && answered && (free || tour.followUp) && <section className="panel stack">
      <h2>3. Da seguimiento</h2>
      {tour.followUp && <p role="status"><strong>{statuses[tour.followUp.status]}.</strong> {tour.followUp.reason}</p>}
      {tour.followUp?.status === "programado" ? <>
        <p>{tour.followUp.body}</p>
        <button className="button" disabled={busy} onClick={() => commit({ type: "tour", action: "advance" })}>Adelantar 4 horas</button>
      </> : free && tour.followUp?.status !== "enviado" && <form className="stack" onSubmit={async event => {
        event.preventDefault();
        if (await commit({ type: "tour", action: "schedule", consent, body: message ?? followUpText(piece) })) setMessage(undefined);
      }}><fieldset className="stack" disabled={busy}>
        <label className="field">Mensaje si no contesta<textarea required rows={3} maxLength={1000} value={message ?? followUpText(piece)} onChange={e => setMessage(e.target.value)} /></label>
        <label><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} /> {contact.name} aceptó que le dé seguimiento.</label>
        <button className="button secondary">Aprobar y programar</button>
      </fieldset></form>}
    </section>}

    {tour && piece && answered && free && <section className="panel stack">
      <h2>4. Vende</h2>
      <p>Confirma la venta a {contact.name}. La pieza saldrá del catálogo.</p>
      <button className="button" disabled={busy} onClick={() => sell(piece, tour.opportunityId, contact.name)}>Registrar venta</button>
    </section>}
    {tour && piece?.held && <p className="panel">La pieza está apartada. Libérala en Inventario para continuar.</p>}

    {result && <section className="panel stack">
      <h2>5. Mira el resultado</h2>
      {result.assisted.count ? <>
        <p><strong>1 venta asistida</strong> · {amount(result.assisted.total)}</p>
        <p>{result.assisted.pending ? "Falta el costo de la pieza para conocer el margen." : <>Margen asociado · {amount(result.assisted.margin)}</>}</p>
        <small>Contestaste sobre la pieza antes de venderla. No prueba que la respuesta haya causado la venta.</small>
      </> : <p>{result.refunded ? "La venta tiene un reembolso y no cuenta como asistida." : result.toContact
        ? "La venta no tuvo una respuesta previa." : "La venta no está vinculada a esta consulta. No cuenta como asistida."}</p>}
    </section>}

    {tour && <button className="link-button" disabled={busy} onClick={async () => {
      if (window.confirm("¿Empezar otro recorrido? Las ventas y los interesados se conservan.") && await commit({ type: "tour", action: "restart" })) {
        setReply("");
        setConsent(false);
        setMessage(undefined);
        setCode("");
        window.scrollTo(0, 0);
      }
    }}>Empezar otro recorrido</button>}
  </section>;
}
