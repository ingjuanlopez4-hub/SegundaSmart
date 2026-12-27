import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { getWhatsAppChannel, whatsappReady } from "@/lib/messaging/channel";
import { messageDate } from "../labels";
import { LinkForm, UnlinkButton } from "./ChannelForm";
import "../mensajes.css";

export const metadata = { title: "Número de WhatsApp" };

export default async function ChannelPage() {
  const { businessId, business } = await requireUser();
  const channel = await getWhatsAppChannel(businessId);
  const ready = whatsappReady();
  return <main id="contenido" className="page page-content stack inbox">
    <header><Link href="/app/mensajes">← Mensajes</Link><h1>Número de WhatsApp</h1></header>
    {channel ? <section className="panel stack">
      <h2>Número asociado</h2>
      <p>Identificador {channel.externalId}, en {business.name}.</p>
      {!ready && <p role="status">El servidor no está configurado para recibir. Los mensajes nuevos no se guardan.</p>}
      <p>{channel.lastInboundAt ? "Último mensaje recibido: " + messageDate.format(channel.lastInboundAt)
        : "Aún no llega ningún mensaje. Escribe a tu número desde otro teléfono para comprobarlo."}</p>
      <p className="muted">Por ahora solo recibe. Contestar desde aquí está desactivado.</p>
      {channel.removable ? <UnlinkButton businessId={businessId} externalId={channel.externalId} />
        : <p className="muted">No se puede quitar porque ya tiene conversaciones y se perdería su historial.</p>}
    </section> : ready ? <LinkForm key={businessId} businessId={businessId} businessName={business.name} />
      : <section className="empty-state"><h2>Todavía no está disponible</h2>
        <p>Falta configurar WhatsApp en el servidor. Mientras tanto registra las consultas en Clientes.</p>
        <Link className="button" href="/app/clientes">Ir a Clientes</Link></section>}
  </main>;
}
