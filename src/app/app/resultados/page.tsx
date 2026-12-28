import { LinkedSales } from "@/components/LinkedSales";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { defaultAttributionDays, getDeals, isAssisted, monthlyReturn, periods, resultRange, summarize } from "@/lib/results";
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
  const profile = await db.businessProfile.findUnique({ where: { businessId } });
  const days = profile?.attributionDays ?? defaultAttributionDays;
  const deals = range ? await getDeals(businessId, range, days) : [];
  const totals = summarize(deals);
  const { assisted } = totals;
  const result = monthlyReturn(range?.period ?? "", totals, profile);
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
        <h2>Ventas asistidas · {assisted.count}</h2>
        {assisted.count ? <>
          <p>Total · {money(assisted.total)}</p>
          <p>Margen asociado con costo conocido · {money(assisted.margin)}</p>
          {assisted.pending > 0 && <p>Falta el costo de {assisted.pending} pieza(s) asistidas.</p>}
        </> : <p>Ninguna en este periodo.</p>}
        <small>Vinculadas a un cliente al que contestaste sobre la pieza hasta {days} {days === 1 ? "día" : "días"} antes. Sin ventas con reembolso. No prueba que la respuesta haya causado la venta. <Link href="/app/ajustes">Cambiar plazo</Link></small>
      </section>
      <section className="panel stack">
        {"reason" in result ? <><h2>Retorno no disponible</h2><p>{result.reason} <Link href="/app/ajustes">Ir a Ajustes</Link></p></> : <>
          <h2>Retorno estimado · <PrivateAmount>{result.roi.toLocaleString("es-MX", { maximumFractionDigits: 2 })} %</PrivateAmount></h2>
          <p>Ganancia adicional sobre tu referencia · {money(result.incrementalMargin)}</p>
          <p>Costo del mes · {money(result.cost)}</p>
          <p>Beneficio neto · {money(result.net)}</p>
          <small>Compara la ganancia bruta del mes, menos reembolsos, con el mes normal que indicaste. La temporada y otras causas también influyen.</small>
        </>}
      </section>
      {deals.length ? <details className="panel">
        <summary>Revisar operaciones ({deals.length})</summary>
        {deals.map(d => <article key={d.id} style={{ overflowWrap: "anywhere", marginBlock: "1rem" }}>
          <h3>{d.name} · {d.reference}</h3>
          <p>{day.format(d.sold)} · {money(d.price)} · {isAssisted(d) ? "Asistida" : d.opportunityId ? "Vinculada" : "Sin vincular"}{d.refunded > 0 && <> · Reembolso {money(d.refunded)}</>}</p>
          {isAssisted(d) && <p>Última respuesta {day.format(d.assistedAt!)} · <a href={"/app/clientes#contacto-" + d.opportunityId}>Ver contacto</a></p>}
          <p>{d.cost === null ? "Costo pendiente" : <>Costo {money(d.cost)} · Margen {money(d.price - d.cost)}</>}</p>
          <small>Venta {d.id}</small>
        </article>)}
      </details> : <p>Aún no hay ventas en este periodo.</p>}
    </>}
  </main>;
}
