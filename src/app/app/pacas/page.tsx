import { reportZone } from "@/lib/report-day";
import Link from "next/link";
import { BaleForm } from "@/components/BaleForm";
import { requireUser } from "@/lib/auth";
import { collected, pieceCost, report } from "@/lib/bales";
import { db } from "@/lib/db";
import { formatMoney as mx } from "@/lib/money";

const garments = (count: number) => count === 1 ? "1 prenda" : count + " prendas";

export const metadata = { title: "Control de pacas" };

export default async function Bales({ searchParams }: { searchParams: Promise<{ id?: string; pieza?: string }> }) {
  const { businessId } = await requireUser();
  const { id, pieza } = await searchParams;
  const lots = await db.bale.findMany({
    where: { businessId }, orderBy: { createdAt: "desc" }, select: { id: true, name: true },
  });
  const current = lots.find(lot => lot.id === id) ?? lots[0];
  const lot = current && await db.bale.findFirst({
    where: { businessId, id: current.id },
    include: { items: {
      where: { product: { businessId } }, orderBy: { position: "desc" },
      include: {
        movements: { select: { amountCents: true, createdAt: true }, orderBy: { createdAt: "desc" } },
        product: { select: {
          name: true, reference: true, costCents: true,
          sale: { select: { amountCents: true } },
          reservation: { select: { paidCents: true } },
          entries: { select: { amountCents: true } },
        } },
      },
    } },
  });
  const totals = lot && report(lot);
  const options = totals?.unlisted ? await db.product.findMany({
    where: { businessId, status: "AVAILABLE", baleItem: null, reservation: null },
    select: { id: true, name: true, reference: true, costCents: true, costPending: true }, orderBy: { name: "asc" },
  }) : [];
  return <main className="page page-content stack bale-page" id="contenido">
    <header className="page-heading"><div><p className="kicker">Inventario · MXN</p><h1>Control de pacas</h1></div></header>
    {!lot && <p>Registra tu primera paca para calcular el costo de cada pieza y seguir la recuperación de tu inversión.</p>}
    <details className="panel" open={!lot} key={lots.length}>
      <summary>Agregar paca</summary>
      <BaleForm />
    </details>
    {lot && totals && <>
      {lots.length > 1 && <nav aria-label="Cambiar paca">{lots.map(item =>
        <Link key={item.id} className={lot.id === item.id ? "button" : "button secondary"} aria-current={lot.id === item.id ? "page" : undefined} href={"/app/pacas?id=" + item.id}>{item.name}</Link>)}</nav>}
      <section className="panel stack bale-summary">
        <div><p className="kicker">{garments(lot.quantity)} · {mx(totals.average)} por pieza en promedio</p><h2>{lot.name}</h2></div>
        <div>
          <strong>{mx(totals.cash)} cobrados de {mx(lot.investment)}</strong>
          <progress aria-label="Inversión recuperada" value={Math.min(lot.investment, totals.cash)} max={lot.investment} />
          <p>{totals.recovery >= 0
            ? `Ya recuperaste los ${mx(lot.investment)} de tu paca.${totals.recovery ? " Has cobrado " + mx(totals.recovery) + " más de lo que invertiste." : ""}`
            : `Faltan ${mx(-totals.recovery)} para recuperar tu inversión.`} {totals.remaining === 1 ? "Queda" : "Quedan"} {garments(totals.remaining)}.</p>
        </div>
        <dl>
          <div><dt>Ventas · {garments(totals.sold)}</dt><dd>{mx(totals.sales)}</dd></div>
          <div><dt>Costo de lo vendido</dt><dd>{mx(totals.cost)}</dd></div>
          <div><dt>Ganancia bruta</dt><dd>{mx(totals.gross)}</dd></div>
          <div><dt>Ventas sin cobrar o reembolsadas</dt><dd>{mx(totals.due)}</dd></div>
          <div><dt>Costo de existencias</dt><dd>{mx(totals.stockCost)}</dd></div>
        </dl>
        <small>La recuperación suma los cobros y abonos menos los reembolsos. La ganancia bruta usa el precio final de las ventas menos el costo de las prendas vendidas. Faltan los gastos para calcular la utilidad neta.</small>
      </section>
      <section className="panel stack">
        <h2>Piezas y cobros</h2>
        <p>{totals.available} {totals.available === 1 ? "disponible" : "disponibles"} · {totals.held} {totals.held === 1 ? "apartada" : "apartadas"} · {totals.unlisted} por registrar</p>
        {!!totals.unlisted && <Link className="button" href={"/app/productos/nuevo?paca=" + lot.id}>Agregar pieza a esta paca</Link>}
        {options.length > 0 && <details key={lot.id}>
          <summary>Vincular pieza del inventario</summary>
          <BaleForm assignment={{ baleId: lot.id, cost: pieceCost(lot, lot.items.length), options }} />
        </details>}
        {totals.sold > 0 && <p className="muted">Abre una venta para confirmar el dinero recibido o devuelto. Los abonos de apartados se incluyen automáticamente.</p>}
        {lot.items.slice().sort((a, b) => Number(!!b.product.sale) - Number(!!a.product.sale)).map(({ productId, product, movements }) => {
          const balance = collected({ product, movements });
          const title = <>{product.name} · {product.reference}</>;
          if (!product.sale) return <div key={productId}>{title}<br /><span className="badge">{product.reservation ? "Apartada · " + mx(balance) : "Disponible"}</span></div>;
          return <details id={"mov-" + productId} open={pieza === productId} key={productId}>
            <summary>{title}<br />Vendida · {mx(balance)} de {mx(product.sale.amountCents)} cobrados</summary>
            <BaleForm key={balance} payment={{ baleId: lot.id, productId, balance, total: product.sale.amountCents }} />
            {movements.map((entry, index) => <p key={index}>{entry.createdAt.toLocaleDateString("es-MX", { timeZone: reportZone })} · {entry.amountCents < 0 ? "Reembolso" : "Cobro"} {mx(Math.abs(entry.amountCents))}</p>)}
          </details>;
        })}
      </section>
    </>}
  </main>;
}
