import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { parseInventoryPage } from "@/lib/inventory-page";
import { whatsappReady } from "@/lib/messaging/channel";
import { listConversations } from "@/lib/messaging/inbox";
import { messageDate, messageText, statusLabel } from "./labels";
import "./mensajes.css";

export const metadata = { title: "Mensajes" };

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ pagina?: string | string[] }> }) {
  const { businessId } = await requireUser();
  const page = parseInventoryPage((await searchParams).pagina);
  const [{ rows, more }, channels] = await Promise.all([
    listConversations(businessId, page), db.messagingChannel.count({ where: { businessId } }),
  ]);
  const ready = whatsappReady();
  return <main id="contenido" className="page page-content stack inbox">
    <header><Link href="/app/clientes">← Clientes</Link><h1>Mensajes</h1>{channels > 0 && <Link href="/app/mensajes/canal">Número de WhatsApp</Link>}</header>
    {rows.length ? <ul className="inbox-list">{rows.map(row => {
      const [last] = row.messages;
      const waiting = last?.direction === "entrante";
      return <li key={row.id} className="panel"><Link href={"/app/mensajes/" + row.id}>
        <span className="inbox-title"><strong>{row.customer?.name ?? row.name ?? row.phone ?? "Sin nombre"}</strong>
          {waiting && <span className="badge">Por responder</span>}</span>
        {last && <><span className="inbox-preview">{waiting ? "" : "Tú: "}{last.photo ? ["Foto", last.body].filter(Boolean).join(" · ") : messageText(last.body)}</span>
          <small className="muted">{messageDate.format(last.sentAt)}{!waiting && " · " + statusLabel(last.status)}</small></>}
      </Link></li>;
    })}</ul> : <section className="empty-state">
      {page > 1 ? <><h2>No hay más conversaciones</h2><Link className="button secondary" href="/app/mensajes">Volver al inicio</Link></>
        : channels ? <><h2>Aún no hay mensajes</h2><p>Aquí aparecerán las consultas que lleguen a tu canal.</p></>
        : ready ? <><h2>Sin número asociado</h2><p>Asocia el número de WhatsApp de tu tienda para ver aquí las consultas.</p>
          <Link className="button" href="/app/mensajes/canal">Asociar número</Link></>
        : <><h2>Sin canal conectado</h2><p>WhatsApp todavía no está disponible en SegundaSmart. Mientras tanto registra las consultas en Clientes.</p>
          <Link className="button" href="/app/clientes">Ir a Clientes</Link></>}
    </section>}
    {rows.length > 0 && (page > 1 || more) && <nav className="cluster" aria-label="Páginas de mensajes">
      {page > 1 && <Link className="button secondary" href={"/app/mensajes?pagina=" + (page - 1)}>Más recientes</Link>}
      {more && <Link className="button secondary" href={"/app/mensajes?pagina=" + (page + 1)}>Anteriores</Link>}
    </nav>}
  </main>;
}
