import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { firstMonth, monthlyReport, reportPeriod } from "@/lib/monthly-report";

export const metadata = { title: "Reporte mensual" };

const pieces = (n: number) => `${n} ${n === 1 ? "pieza" : "piezas"}`;

function Figures({ rows }: { rows: [string, number][] }) {
  return <dl>{rows.map(([label, cents]) =>
    <div key={label}><dt>{label}</dt><dd>{formatMoney(cents)}</dd></div>
  )}</dl>;
}

export default async function ReportPage({ searchParams }: { searchParams: Promise<{ mes?: string | string[] }> }) {
  const user = await requireUser();
  const period = reportPeriod((await searchParams).mes);
  const data = await monthlyReport(db, user.businessId, period);
  const active = period.current === period.month;
  return <main id="contenido" className="page page-content stack monthly-report">
    <header>
      <p className="kicker">{user.business.name} · MXN</p>
      <h1>Reporte mensual</h1>
      <small>Hora de Ciudad de México · {active ? "Mes en curso" : "Mes finalizado"}</small>
    </header>
    <form method="get" action="/app/reporte">
      <label className="field">Mes del reporte
        <input name="mes" type="month" required min={firstMonth} max={period.current} defaultValue={period.month} key={period.month} />
      </label>
      <button className="button">Consultar</button>
    </form>
    <nav aria-label="Cambiar mes">
      {period.previous ? <Link href={`/app/reporte?mes=${period.previous}`}>← Anterior</Link> : <span />}
      <strong>{period.title}</strong>
      {period.next ? <Link href={`/app/reporte?mes=${period.next}`}>Siguiente →</Link> : <span />}
    </nav>
    {!data.quantity && !data.receipts && !data.refunds && <p role="status" className="alert">
      Sin ventas ni movimientos de dinero este mes. Los saldos anteriores se mantienen.
    </p>}
    <section className="report-highlights" aria-label="Resultados del mes">
      <div><span>Ganancia bruta{data.pendingCost.quantity > 0 && " · incompleta"}</span><strong>{formatMoney(data.gross)}</strong></div>
      <div><span>Cobros netos</span><strong>{formatMoney(data.net)}</strong></div>
    </section>
    <section className="panel">
      <h2>Ventas del mes</h2>
      <Figures rows={[
        [`Ventas · ${data.quantity} ${data.quantity === 1 ? "pieza" : "piezas"}`, data.sales],
        ["Costo de lo vendido", data.costs], ["Ganancia bruta", data.gross],
      ]} />
      <small>Precio final menos costo de las piezas vendidas. No incluye gastos del negocio.</small>
      {data.pendingCost.quantity > 0 && <p className="alert" role="status">Ganancia incompleta: {data.pendingCost.quantity} {data.pendingCost.quantity === 1 ? "pieza vendida" : "piezas vendidas"} por {formatMoney(data.pendingCost.sales)} {data.pendingCost.quantity === 1 ? "no tiene" : "no tienen"} costo registrado y no se cuenta{data.pendingCost.quantity === 1 ? "" : "n"} en el costo ni en la ganancia. <Link href="/app/ventas#historial">Completa su costo en el historial</Link>.</p>}
    </section>
    {data.quantity > 0 && <section className="panel method-breakdown">
      <h2>Ventas por medio de pago</h2>
      <Figures rows={[
        [`Efectivo · ${pieces(data.byMethod.cash.quantity)}`, data.byMethod.cash.sales],
        [`Transferencia · ${pieces(data.byMethod.transfer.quantity)}`, data.byMethod.transfer.sales],
        ...(data.byMethod.unrecorded.quantity ? [[`Sin medio registrado · ${pieces(data.byMethod.unrecorded.quantity)}`, data.byMethod.unrecorded.sales] as [string, number]] : []),
      ]} />
      <small>Es el medio declarado al vender, no el dinero recibido: los cobros confirmados están en «Dinero del mes». Las ventas anteriores a este dato y los apartados liquidados figuran sin medio.</small>
    </section>}
    <section className="panel">
      <h2>Dinero del mes</h2>
      <Figures rows={[
        ["Cobros de ventas", data.receipts - data.deposits], ["Abonos de apartados", data.deposits],
        ["Total recibido", data.receipts], ["Reembolsos de ventas", data.refunds - data.cancelled],
        ["Devoluciones de apartados", data.cancelled], ["Total devuelto", data.refunds],
        ["Cobros netos", data.net],
      ]} />
      <small>Los cobros se cuentan cuando se registran. Liquidar un apartado no vuelve a sumar sus abonos.</small>
    </section>
    <section className="panel">
      <h2>{active ? "Saldos a la fecha" : "Saldos al cierre"}</h2>
      <Figures rows={[["Reembolsos sin reponer", data.reimbursed], ["Saldo pendiente de cobro", data.due]]} />
      <small>El saldo incluye ventas anteriores sin cobro confirmado. Los reembolsos se muestran aparte y no anulan la venta original. Revisa las ventas antiguas antes de solicitar un pago.</small>
      {active ? <div className="open-holds">
        <strong>Apartados abiertos · {formatMoney(data.heldDue)} por cobrar</strong>
        <small>Este saldo todavía no forma parte de las ventas.</small>
        <Link href="/app/inventario?estado=apartadas">Consultar apartados</Link>
      </div> : <p className="muted">Los saldos de apartados abiertos solo se muestran en el mes en curso.</p>}
      <a className="button secondary" href="/app/ventas#historial">Revisar cobros en Ventas</a>
    </section>
    <p className="muted">Solo se incluyen operaciones sincronizadas. Las ventas sin conexión cuentan en el mes en que se confirman en el servidor.</p>
  </main>;
}
