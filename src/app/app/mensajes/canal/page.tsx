import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { canSend, getWhatsAppChannel, whatsappReady } from "@/lib/messaging/channel";
import { messageDate } from "../labels";
import { LinkForm, SendingSwitch, UnlinkButton } from "./ChannelForm";
import "../mensajes.css";

export const metadata = { title: "Número de WhatsApp" };

export default async function ChannelPage() {
  const { businessId, business } = await requireUser();
  const channel = await getWhatsAppChannel(businessId);
  const ready = whatsappReady();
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
