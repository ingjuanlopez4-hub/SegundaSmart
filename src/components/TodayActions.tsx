import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getPendingSalesPage, historyHref } from "@/lib/sale-history";
import { getWaitlist } from "@/lib/waitlist";
import { PrivateAmount } from "./PrivateAmount";

const shown = 3;

/** Cobros y lista de espera. Sin pendientes no ocupa espacio en Hoy. */
export async function TodayActions({ businessId }: { businessId: string }) {
  const [pending, waitlist] = await Promise.all([getPendingSalesPage(db, businessId, 1), getWaitlist(db, businessId)]);
  return <>
    {pending.count > 0 && <a className="aging-summary" href={historyHref("", true)}>
      <span><strong>{pending.count} {pending.count === 1 ? "venta" : "ventas"} por cobrar</strong> · <PrivateAmount>{formatMoney(pending.total)}</PrivateAmount> MXN</span>
      <strong>Ver cobros →</strong>
    </a>}
    {waitlist.length > 0 && <section className="today-summary agenda-summary" aria-labelledby="lista-espera">
      <div className="today-heading"><h2 id="lista-espera">Ya tienes lo que buscan</h2><span className="muted">{waitlist.length}</span></div>
      <ul>{waitlist.slice(0, shown).map(row => <li key={row.customerId + row.category}>
        <a href={"/app/clientes?q=" + encodeURIComponent(row.phone)}>
          <span><strong>{row.name}</strong> · {row.piece}{row.count > 1 && ` y ${row.count - 1} más`}</span>
          <small className="muted">Busca {[row.category, row.detail].filter(Boolean).join(", ")}</small>
        </a></li>)}</ul>
      {waitlist.length > shown && <a href="/app/clientes">Ver Clientes</a>}
    </section>}
  </>;
}
