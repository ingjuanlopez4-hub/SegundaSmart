import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { canSend, getWhatsAppChannel, whatsappReady } from "@/lib/messaging/channel";
import { messageDate } from "../labels";
import { assistantStatus } from "@/lib/messaging/reader";
import { aiReady } from "@/lib/openai";
import { db } from "@/lib/db";
import { defaultSchedule, runnerSecret } from "@/lib/messaging/reminders";
import { AssistantSwitch, LinkForm, ReminderSwitch, ScheduleForm, SendingSwitch, UnlinkButton } from "./ChannelForm";
import "../mensajes.css";

export const metadata = { title: "Número de WhatsApp" };

export default async function ChannelPage() {
  const { businessId, business } = await requireUser();
  const channel = await getWhatsAppChannel(businessId);
  const ready = whatsappReady();
  const assistant = channel && await assistantStatus(businessId);
  const automation = channel && await db.automation.findUnique({ where: { businessId } });
  const { opensAt, closesAt, waitHours } = automation ?? defaultSchedule;
  return <main id="contenido" className="page page-content stack inbox">
    <header><Link href="/app/mensajes">← Mensajes</Link><h1>Número de WhatsApp</h1></header>
    {channel && <section className="panel stack">
      <h2>Contestar desde SegundaSmart</h2>
      <p>{channel.sendingEnabled ? canSend() ? "Activado. Puedes contestar durante 24 horas desde el último mensaje de cada cliente."
        : "Activado, pero el servidor no tiene permiso para enviar. Avisa a quien lo administra."
        : canSend() ? "Desactivado. Solo recibes mensajes." : "No disponible. Falta el permiso de envío en el servidor."}</p>
      {(channel.sendingEnabled || canSend()) && <>
        <small className="muted">Meta informa 1000 mensajes de atención gratis al mes por número. Después cobra cada uno que entrega.</small>
        <SendingSwitch key={String(channel.sendingEnabled)} businessId={businessId} externalId={channel.externalId} enabled={channel.sendingEnabled} /></>}
    </section>}
    {assistant && (aiReady() || assistant.readsMessages) && <section className="panel stack">
      <h2>Sugerencias con IA</h2>
      <p>{!assistant.readsMessages ? "Desactivado. Las sugerencias usan reglas del servidor y ningún mensaje sale de SegundaSmart."
        : aiReady() ? "Activado. La IA identifica de qué trata el mensaje. El precio, la disponibilidad y el texto los pone SegundaSmart."
        : "Activado, pero el servidor no tiene IA configurada. Se usan las reglas locales."}</p>
      {assistant.calls > 0 && <p className="muted">Este mes: {assistant.calls} {assistant.calls === 1 ? "consulta" : "consultas"}, {assistant.failures} con falla, {assistant.tokens} tokens, {(assistant.averageMs / 1000).toFixed(1)} s en promedio. Incluye altas y publicaciones. Límite diario: {assistant.limit}.</p>}
      <AssistantSwitch key={String(assistant.readsMessages)} businessId={businessId} enabled={assistant.readsMessages} />
    </section>}
    {channel && (runnerSecret() || automation?.reminders) && <section className="panel stack">
      <h2>Recordatorios automáticos</h2>
      <p>{!automation?.reminders ? "Apagados." : runnerSecret() ? `Activados por ${automation.owner}.` : "Activados, pero el servidor no tiene quien los envíe. Avisa a quien lo administra."}</p>
      <p>Si envías una respuesta sugerida y el cliente no contesta, SegundaSmart le escribe una sola vez por pieza, unas {waitHours} horas después de su último mensaje, entre las {opensAt}:00 y las {closesAt}:00 y antes de que pasen 24 horas. Solo a quien tiene permiso de seguimiento en Clientes.</p>
      <ReminderSwitch key={String(automation?.reminders)} businessId={businessId} enabled={automation?.reminders ?? false} />
      {automation?.reminders && <ScheduleForm businessId={businessId} enabled schedule={{ opensAt, closesAt, waitHours }} />}
    </section>}
    {channel ? <section className="panel stack">
      <h2>Número asociado</h2>
      <p>Identificador {channel.externalId}, en {business.name}.</p>
      {!ready && <p role="status">El servidor no está configurado para recibir. Los mensajes nuevos no se guardan.</p>}
      <p>{channel.lastInboundAt ? "Último mensaje recibido: " + messageDate.format(channel.lastInboundAt)
        : "Aún no llega ningún mensaje. Escribe a tu número desde otro teléfono para comprobarlo."}</p>
      {channel.removable ? <UnlinkButton businessId={businessId} externalId={channel.externalId} />
        : <p className="muted">No se puede quitar porque ya tiene conversaciones y se perdería su historial.</p>}
    </section> : ready ? <LinkForm key={businessId} businessId={businessId} businessName={business.name} />
      : <section className="empty-state"><h2>Todavía no está disponible</h2>
        <p>Falta configurar WhatsApp en el servidor. Mientras tanto registra las consultas en Clientes.</p>
        <Link className="button" href="/app/clientes">Ir a Clientes</Link></section>}
  </main>;
}
