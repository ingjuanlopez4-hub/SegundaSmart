import { pendingReplies } from "@/lib/messaging/pending";

const shown = 3;
const inbox = "/app/mensajes";

// Enlaces nativos, igual que en AgendaSummary.
/** Consultas sin contestar. Sin pendientes no ocupa espacio en el Resumen. */
export async function PendingReplies({ businessId }: { businessId: string }) {
  const { total, rows } = await pendingReplies(businessId, shown);
  if (!total) return null;
  return <section className="today-summary agenda-summary" aria-labelledby="por-responder">
    <div className="today-heading"><h2 id="por-responder">Por responder</h2><span className="muted">{total} {total === 1 ? "consulta" : "consultas"}</span></div>
    <ul>{rows.map(({ id, title, hoursLeft }) => <li key={id}><a href={inbox + "/" + id}>
      <span><strong>{title}</strong></span>
      <small className={hoursLeft === null || hoursLeft < 4 ? "agenda-late" : "muted"}>{hoursLeft === null ? "Pasaron 24 horas. Contáctalo por otro medio."
        : hoursLeft === 0 ? "Queda menos de una hora para responder" : `${hoursLeft === 1 ? "Queda 1 hora" : `Quedan ${hoursLeft} horas`} para responder`}</small>
    </a></li>)}</ul>
    <a href={inbox}>{total > shown ? "Ver todos los mensajes" : "Abrir Mensajes"}</a>
  </section>;
}
