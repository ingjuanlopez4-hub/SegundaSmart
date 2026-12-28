import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { getConversation, historySize } from "@/lib/messaging/inbox";
import { messageDate, messageText, reminderLabel, statusLabel } from "../labels";
import { CancelReminder } from "../canal/ChannelForm";
import { InquiryForm } from "./InquiryForm";
import { MessagePhoto } from "./MessagePhoto";
import { RefreshMessages, ReplyForm } from "./ReplyForm";
import "../mensajes.css";

export const metadata = { title: "Conversación" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { businessId } = await requireUser();
  const conversation = await getConversation(businessId, (await params).id);
  if (!conversation) notFound();
  const { id, customer, name, phone, blocked, messages, older, inquiries } = conversation;
  const products = await db.product.findMany({ where: { businessId, status: "AVAILABLE", reservation: null, id: { notIn: inquiries.map(i => i.product.id) } },
    select: { id: true, name: true, reference: true }, orderBy: { name: "asc" } });
  const reminders = await db.reminder.findMany({ where: { businessId, conversationId: id }, orderBy: { scheduledAt: "desc" },
    select: { id: true, status: true, reason: true, dueAt: true, opportunity: { select: { product: { select: { name: true } } } } } });
  const unconfirmed = messages.some(m => m.direction === "saliente" && ["pendiente", "incierto"].includes(m.status));
  const title = customer?.name ?? name ?? phone ?? "Sin nombre";
  return <main id="contenido" className="page page-content stack inbox">
    <header className="stack"><Link href="/app/mensajes">← Mensajes</Link><h1>{title}</h1>
      <p className="muted">{phone ?? "El canal no compartió su teléfono"} · {customer
        ? <Link href={"/app/clientes?q=" + encodeURIComponent(customer.phone)}>Ver en Clientes</Link>
        : <>Sin registro. <Link href="/app/clientes">Registrar consulta</Link></>}</p>
      <RefreshMessages /></header>
    <section className="panel stack" aria-labelledby="consultadas"><h2 id="consultadas">Piezas consultadas</h2>
      {inquiries.length ? <ul className="inbox-pieces">{inquiries.map(i => <li key={i.id}>
        <a href={"/app/clientes#contacto-" + i.id}>{i.product.name}</a> <small className="muted">{i.product.reference} · {i.status}</small></li>)}</ul>
        : <p className="muted">Aún no hay una pieza vinculada a esta conversación.</p>}
      {products.length > 0 && (customer || phone) && <details><summary>Vincular otra pieza</summary>
        <InquiryForm businessId={businessId} conversationId={id} products={products} /></details>}
    </section>
    {reminders.length > 0 && <section className="panel stack" aria-labelledby="recordatorios"><h2 id="recordatorios">Recordatorios automáticos</h2>
      {reminders.map(r => <div key={r.id} className="stack"><p><strong>{r.opportunity.product.name}.</strong> {r.status === "programado"
        ? `Se enviará ${messageDate.format(r.dueAt)} si el cliente no contesta.` : `${reminderLabel(r.status)} ${r.reason ?? ""}`}</p>
        {r.status === "programado" && <CancelReminder businessId={businessId} id={r.id} />}</div>)}
    </section>}
    {older && <p className="muted">Se muestran los {historySize} mensajes más recientes.</p>}
    <ol className="inbox-history" aria-label={"Mensajes con " + title}>{messages.map(message => {
      const own = message.direction === "saliente";
      return <li key={message.id} className={own ? "inbox-own" : undefined}>
        <span className="sr-only">{own ? "Tu respuesta" : "Cliente"}: </span>
        {message.photo && <MessagePhoto storageFull={conversation.storageFull} id={message.id} businessId={businessId} retryFailures={message.retryFailures} available={message.photo.available} />}
        {(!message.photo || message.body) && <p>{messageText(message.body)}</p>}
        <small>{messageDate.format(message.sentAt)}{own && " · " + statusLabel(message.status)}</small>
      </li>;
    })}</ol>
    {unconfirmed && <p role="status" className="panel">Hay una respuesta sin confirmar. Pudo haber llegado, revisa el canal antes de repetirla.</p>}
    {blocked ? <p role="status" className="panel"><strong>No puedes responder desde aquí.</strong> {blocked}</p>
      : <ReplyForm businessId={businessId} conversationId={id} />}
  </main>;
}
