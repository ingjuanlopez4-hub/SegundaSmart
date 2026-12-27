import { db } from "@/lib/db";
import { countDueFollowUps, countFollowUps, nextFollowUps } from "@/lib/follow-ups";
import { dayKey, formatDay } from "@/lib/report-day";

const shown = 3;
const clients = "/app/clientes";

// Enlaces nativos: con Link, Next 15.5 a veces no aplica la navegación tras el primer toque.
export async function AgendaSummary({ businessId }: { businessId: string }) {
  const today = dayKey();
  const [rows, due, total] = await Promise.all([
    nextFollowUps(db, businessId, shown), countDueFollowUps(db, businessId, today), countFollowUps(db, businessId),
  ]);
  return <section className="today-summary agenda-summary" aria-labelledby="agenda-resumen">
    <div className="today-heading"><h2 id="agenda-resumen">Agenda</h2>
      {total > 0 && <span className="muted">{due ? `${due} para hoy o ${due === 1 ? "vencido" : "vencidos"}` : "Nada para hoy"}</span>}</div>
    {rows.length ? <>
      <ul>{rows.map(({ opportunityId, dueOn, opportunity }) => <li key={opportunityId}>
        <a href={clients + "#contacto-" + opportunityId}>
          <span><strong>{opportunity.customer.name}</strong> · {opportunity.product.name}</span>
          {opportunity.nextAction && <span>{opportunity.nextAction}</span>}
          <small className={dueOn < today ? "agenda-late" : "muted"}>{dueOn < today ? "Vencido · " : dueOn === today ? "Hoy · " : ""}{formatDay(dueOn)}</small>
        </a>
      </li>)}</ul>
      <a href={clients + "#agenda"}>{total > shown ? `Ver los ${total} seguimientos` : "Ver agenda"}</a>
    </> : <p className="muted">Sin seguimientos con fecha. <a href={clients}>Prográmalos en Clientes</a></p>}
  </section>;
}
