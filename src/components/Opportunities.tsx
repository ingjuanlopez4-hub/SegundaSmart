import { PrivateAmount } from "./PrivateAmount";
import { staleReservationDays, toCollect, wanted } from "@/lib/collections";
import { inventoryHref } from "@/lib/inventory-filters";
import { formatMoney } from "@/lib/money";
import { historyHref } from "@/lib/sale-history";

const shown = 3;
const clients = "/app/clientes";

// Enlaces nativos, igual que en AgendaSummary.
/** Saldos pendientes. Sin saldos no ocupa espacio en el Resumen. */
export async function ToCollect({ businessId }: { businessId: string }) {
  const { reservations, sales } = await toCollect(businessId, shown);
  if (!reservations.count && !sales.count) return null;
  return <section className="today-summary agenda-summary" aria-labelledby="por-cobrar">
    <div className="today-heading"><h2 id="por-cobrar">Por cobrar</h2><span className="muted"><PrivateAmount>{formatMoney(reservations.total + sales.total)}</PrivateAmount> MXN</span></div>
    {reservations.rows.length > 0 && <ul>{reservations.rows.map(({ reference, holder, name, due, days }) => <li key={reference}><a href={inventoryHref(reference, "apartadas")}>
      <span><strong>{name}</strong> · apartada por {holder}</span>
      <small className={days >= staleReservationDays ? "agenda-late" : "muted"}>Faltan <PrivateAmount>{formatMoney(due)}</PrivateAmount> · {days === 0 ? "último movimiento hoy" : `${days} ${days === 1 ? "día" : "días"} sin abonar`}</small>
    </a></li>)}</ul>}
    {reservations.count > shown && <a href={inventoryHref("", "apartadas")}>Ver los {reservations.count} apartados</a>}
    {sales.count > 0 && <a href={historyHref("", true)}>{sales.count} {sales.count === 1 ? "venta" : "ventas"} con saldo por confirmar</a>}
  </section>;
}

/** Clientes que aceptaron avisos y buscan algo que hay ahora. */
export async function Wanted({ businessId }: { businessId: string }) {
  const { total, rows } = await wanted(businessId, shown);
  if (!total) return null;
  return <section className="today-summary agenda-summary" aria-labelledby="buscan">
    <div className="today-heading"><h2 id="buscan">Tienes lo que buscan</h2><span className="muted">{total} {total === 1 ? "coincidencia" : "coincidencias"}</span></div>
    <ul>{rows.map(({ customer, piece, more }) => <li key={customer.id + piece.id}><a href={clients + "?q=" + encodeURIComponent(customer.phone)}>
      <span><strong>{customer.name}</strong> · {piece.name}</span>
      <small className="muted">{formatMoney(piece.priceCents)} MXN{more > 0 && ` y ${more} ${more === 1 ? "pieza más" : "piezas más"}`}</small>
    </a></li>)}</ul>
  </section>;
}
