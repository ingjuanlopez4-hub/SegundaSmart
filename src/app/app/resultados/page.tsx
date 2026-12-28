import { LinkedSales } from "@/components/LinkedSales";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { assistDays, getDeals, periods, resultRange, summarize } from "@/lib/results";
import { PrivateAmount } from "@/components/PrivateAmount";
import { AmountsToggle } from "@/components/AmountsToggle";
import { formatMoney } from "@/lib/money";
import { reportZone } from "@/lib/report-day";

export const metadata = { title: "Resultados" };
const day = new Intl.DateTimeFormat("es-MX", { timeZone: reportZone, dateStyle: "medium" });
const money = (n: number) => <PrivateAmount>{formatMoney(n)}</PrivateAmount>;

export default async function Results({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { businessId } = await requireUser();
  const params = await searchParams;
  const range = resultRange(params);
  const deals = range ? await getDeals(businessId, range) : [];
  const totals = summarize(deals);
  return <main id="contenido" className="page page-content stack" style={{ overflowWrap: "anywhere" }}>
    <header><Link href="/app">← Hoy</Link><h1>Resultados</h1><AmountsToggle /></header>
    <LinkedSales businessId={businessId} />
    <form className="panel stack" method="get">
      <label className="field">Periodo<select name="periodo" defaultValue={range?.period ?? "Personalizado"}>
        {periods.map(p => <option key={p}>{p}</option>)}
      </select></label>
      <details open={!range || range.period === "Personalizado"}>
        <summary>Fechas para el periodo personalizado</summary>
        <label className="field">Desde<input type="date" name="desde" defaultValue={typeof params.desde === "string" ? params.desde : ""} /></label>
        <label className="field">Hasta<input type="date" name="hasta" defaultValue={typeof params.hasta === "string" ? params.hasta : ""} /></label>
      </details>
      <button className="button">Ver resultados</button>
    </form>
    {!range ? <p role="alert">Elige fechas en orden desde enero de 2020 hasta hoy.</p> : <>
      <p className="muted">{day.format(range.start)} – {day.format(range.end - 1)} · Hermosillo · MXN</p>
      <section className="panel stack">
        <h2>Ventas registradas · {deals.length}</h2>
        <p>Total · {money(totals.total)}</p>
        <p>Ganancia bruta con costo conocido · {money(totals.gross)}</p>
        {totals.pending > 0 && <p>Falta el costo de {totals.pending} pieza(s). Se excluyen de la ganancia.</p>}
        <p>Del total, ventas vinculadas a clientes · {money(totals.linked)}</p>
        <small>Importes de venta antes de reembolsos. Los abonos no se vuelven a sumar. <Link href="/app/reporte">Revisar cobros y devoluciones por mes</Link></small>
      </section>
      <section className="panel stack">
        <h2>Ventas asistidas · {totals.assisted.count}</h2>
        {totals.assisted.count ? <>
          <p>Importe sin devoluciones · {money(totals.assisted.net)}</p>
          <p>Margen con costo conocido · {money(totals.assisted.margin)}</p>
          {totals.assisted.pending > 0 && <p>Falta el costo de {totals.assisted.pending} pieza(s). Se excluyen del margen.</p>}
        </> : <p>Ninguna en este periodo. Responde con <strong>Sugerir respuesta</strong> en Mensajes y confirma al comprador en Clientes.</p>}
        <small>El comprador recibió una respuesta sugerida sobre esa pieza en los {assistDays} días anteriores. No significa que la respuesta causara la venta.</small>
        {totals.unconfirmed > 0 && <Link href="/app/clientes">Confirma quién compró {totals.unconfirmed} pieza(s) con interesados</Link>}
      </section>
      <section className="panel stack">
        <h2>ROI no calculable</h2>
        <p>Para estimar el retorno faltan un periodo de referencia comparable y los costos del servicio.</p>
      </section>
      {deals.length ? <details className="panel">
        <summary>Revisar operaciones ({deals.length})</summary>
        {deals.map(d => <article key={d.id} style={{ overflowWrap: "anywhere", marginBlock: "1rem" }}>
          <h3>{d.name} · {d.reference}</h3>
          <p>{day.format(d.sold)} · {money(d.price)} · {d.opportunityId ? "Vinculada" : "Sin vincular"}</p>
          <p>{d.cost === null ? "Costo pendiente" : <>Costo {money(d.cost)} · Margen {money(d.price - d.cost)}</>}</p>
          {d.refunded > 0 && <p>Devuelto {money(d.refunded)}</p>}
          {d.assist && <p><Link href={"/app/mensajes/" + d.assist.conversationId}>Asistida · respuesta del {day.format(d.assist.sentAt)}</Link></p>}
          <small>Venta {d.id}</small>
        </article>)}
      </details> : <p>Aún no hay ventas en este periodo.</p>}
    </>}
  </main>;
}
