import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getConversation, historySize } from "@/lib/messaging/inbox";
import { messageDate, messageText, statusLabel } from "../labels";
import { getAssistance } from "@/lib/messaging/assistant";
import { listScheduled, schedulerReady } from "@/lib/messaging/scheduled";
import { Interest } from "./Interest";
import { MessagePhoto } from "./MessagePhoto";
import { DraftNote } from "@/components/DraftNote";
import { RefreshMessages, ReplyForm } from "./ReplyForm";
import "../mensajes.css";

export const metadata = { title: "Conversación" };

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { businessId } = await requireUser();
  const conversationId = (await params).id;
  const [conversation, assistance, scheduled] = await Promise.all([
    getConversation(businessId, conversationId), getAssistance(businessId, conversationId), listScheduled(businessId, conversationId),
  ]);
  if (!conversation || !assistance) notFound();
  const { id, customer, name, phone, blocked, messages, older } = conversation;
  const unconfirmed = messages.some(m => m.direction === "saliente" && ["pendiente", "incierto"].includes(m.status));
  const title = customer?.name ?? name ?? phone ?? "Sin nombre";
  return <main id="contenido" className="page page-content stack inbox">
    <header className="stack"><Link href="/app/mensajes">← Mensajes</Link><h1>{title}</h1>
      <p className="muted">{phone ?? "El canal no compartió su teléfono"} · {customer
        ? <Link href={"/app/clientes?q=" + encodeURIComponent(customer.phone)}>Ver en Clientes</Link>
        : "Sin registro en Clientes"}</p>
      <RefreshMessages /></header>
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
    {blocked ? <section className="panel stack"><p role="status"><strong>No puedes responder desde aquí.</strong> {blocked}</p>
      <DraftNote draft={assistance.draft} /></section>
      : <ReplyForm businessId={businessId} conversationId={id} draft={assistance.draft} />}
    <Interest businessId={businessId} conversationId={id} assistance={assistance} blocked={blocked !== null} ready={schedulerReady()}
      scheduled={scheduled.map(task => ({ ...task, due: messageDate.format(task.dueAt) }))} />
  </main>;
}
