import { BaleForm } from "@/components/BaleForm";
import { collected } from "@/lib/bales";
import { reportZone } from "@/lib/monthly-report";
import { inventoryHref } from "@/lib/inventory-filters";
import Link from "next/link";
import { FlashNotice } from "@/components/FlashNotice";
import { AmountsToggle } from "@/components/AmountsToggle";
import { CostCompletion } from "@/components/CostCompletion";
import { PrivateAmount } from "@/components/PrivateAmount";
import { SaleForm } from "@/components/SaleForm";
import { ProductSearch } from "@/components/ProductSearch";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getPendingSalesPage, historyHref, getSalesMetrics, getSalesPage, parseSalesPage } from "@/lib/sale-history";
import { normalizeProductQuery, productSearchWhere } from "@/lib/product-search";

export const metadata = { title: "Ventas" };
export default async function SalesPage({ searchParams }: { searchParams: Promise<{ saldo?: string | string[]; cobro?: string; producto?: string; pagina?: string | string[]; q?: string | string[]; venta?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const query = normalizeProductQuery(params.q);
  const [products, metrics, total] = await Promise.all([
    db.product.findMany({ where: productSearchWhere({ businessId: user.businessId, businessSlug: user.business.slug, query, status: "AVAILABLE" }), select: { id: true, reference: true, name: true, category: true, condition: true, defects: true, photoPath: true, priceCents: true, costCents: true, costPending: true }, orderBy: { createdAt: "desc" } }),
    getSalesMetrics(db, user.businessId),
    db.product.count({ where: { businessId: user.businessId } }),
  ]);
  const requestedPage = parseSalesPage(params.pagina);
  const pending = params.saldo === "pendiente"
    ? await getPendingSalesPage(db, user.businessId, requestedPage) : null;
  const { sales, page, totalPages } = pending ?? await getSalesPage(db, user.businessId, requestedPage, metrics.count);
  const historyCount = pending?.count ?? metrics.count;
  const historyLink = (filtered: boolean, target = 1) => historyHref(query, filtered, target, params.producto);
  const balance = <section className="ledger" aria-label="Resultados acumulados">
    <div><span>Ventas</span><strong>{metrics.count}</strong></div>
    <div><span>Importe vendido</span><strong><PrivateAmount>{formatMoney(metrics.revenue)}</PrivateAmount></strong></div>
    <div><span>Ganancia</span><strong><PrivateAmount>{formatMoney(metrics.profit)}</PrivateAmount></strong>{metrics.pendingCost.count > 0 && <Link href={inventoryHref("", "vendidas", 1, 0, true)}>Incompleta · {metrics.pendingCost.count} {metrics.pendingCost.count === 1 ? "venta" : "ventas"} sin costo</Link>}</div>
  </section>;
  const search = <ProductSearch initialQuery={query} />;

  return <main id="contenido" className="page stack page-content sales-page">
    <header className="page-heading"><div><p className="kicker">Caja</p><h1>Ventas y ganancias</h1><p className="muted">Tu inventario y catálogo se actualizan al confirmar la venta con conexión.</p></div><AmountsToggle /></header>
    {params.venta === "1" && <FlashNotice param="venta"><strong>Venta registrada.</strong> La pieza ya no aparece en el catálogo público.</FlashNotice>}
    {!params.producto && <>{balance}{search}</>}
    <div className="cluster"><Link className="button secondary" href="/app/pacas">Pacas y cobros</Link>
      <a className="button secondary" href={historyLink(true)}>Cobros pendientes</a>
      <Link className="button secondary" href="/app/reporte">Reporte mensual</Link></div>
    <small className="muted">Confirma los cobros y reembolsos en el historial. Registrar una venta directa deja el cobro pendiente.</small>
    <div className="sales-layout">
      <section aria-labelledby="registrar">
        <div className="section-heading"><h2 id="registrar">Registrar venta</h2></div>
        {query && products.length === 0 ? <div className="panel"><h3>Sin piezas disponibles</h3><p className="muted">No encontramos una pieza disponible con ese nombre, referencia o QR.</p><Link className="button secondary" href={pending ? historyHref("", true) : "/app/ventas"}>Limpiar búsqueda</Link></div> : <SaleForm key={products.map((product) => product.id).join(",")} products={products} initialId={params.producto} hasPieces={total > 0} />}
      </section>
      <section aria-labelledby="historial">
        <div className="section-heading"><h2 id="historial">{pending ? "Cobros pendientes" : "Historial"}</h2><span>{historyCount} {historyCount === 1 ? "venta" : "ventas"}</span></div>
        {pending && <div className="aging-summary stack">
          <strong>Saldo por confirmar · <PrivateAmount>{formatMoney(pending.total)}</PrivateAmount></strong>
          <small>Revisa tus comprobantes antes de cobrar. Una venta antigua puede estar pagada sin que se haya registrado el cobro. Los reembolsos se contabilizan aparte.</small>
          <a className="button secondary" href={historyLink(false)}>Ver todo el historial</a>
        </div>}
        {pending && params.cobro && !sales.some(s => s.productId === params.cobro) &&
          <FlashNotice param="cobro">Movimiento registrado. Saldo actualizado.</FlashNotice>}
        {pending && !sales.length ? <div className="empty-inline"><p>No hay cobros pendientes.</p></div> : sales.length === 0 ? <div className="empty-inline"><p>Aún no hay ventas.</p><span className="muted">Las ventas confirmadas aparecerán aquí.</span></div> : <div className="sale-list">{sales.map(sale => {
          const { product, productId, movements } = sale;
          const due = pending?.balances.get(sale.id);
          const lot = product.baleItem;
          const balance = collected({ product, movements: lot?.movements ?? movements });
          return <article className="sale-row" id={"venta-" + productId} key={sale.id}>
            <div><strong>{product.name}</strong><div className="muted">{product.reference}
              <time dateTime={sale.soldAt.toISOString()}>{sale.soldAt.toLocaleDateString("es-MX", { timeZone: reportZone })}</time>
              {product.costPending ? <span className="cost-pending">Ganancia pendiente · falta el costo</span> : <span>Ganancia <PrivateAmount>{formatMoney(sale.amountCents - product.costCents)}</PrivateAmount></span>}
              <span className="sale-method">{sale.method ?? (product.entries.length ? "Liquidada por apartado" : "Medio sin registrar")}</span>
            </div></div>
            <span className="price"><PrivateAmount>{formatMoney(sale.amountCents)}</PrivateAmount></span>
            {due !== undefined && <strong>Por confirmar · <PrivateAmount>{formatMoney(due)}</PrivateAmount></strong>}
            {product.costPending && !lot && <CostCompletion productId={productId} name={product.name} />}
            <details className="sale-receipts" open={params.cobro === productId}>
              <summary>Cobrado neto · <PrivateAmount>{formatMoney(balance)}</PrivateAmount> · Ver movimientos</summary>
              {params.cobro === productId && <FlashNotice param="cobro">Movimiento registrado.</FlashNotice>}
              {lot ? <Link className="button secondary" href={`/app/pacas?id=${lot.baleId}&pieza=${productId}#mov-${productId}`}>Gestionar cobros en la paca</Link>
                : <>
                  <BaleForm suggestedPayment={due} payment={{ productId, balance, total: sale.amountCents }} />
                  {[...movements, ...product.entries].filter(m => m.amountCents).sort((a,b) => +b.createdAt - +a.createdAt).map((m,i) =>
                    <p key={i}>{m.createdAt.toLocaleDateString("es-MX", { timeZone: reportZone })} · {m.amountCents < 0 ? "Reembolso" : "Cobro"} <PrivateAmount>{formatMoney(Math.abs(m.amountCents))}</PrivateAmount>{m.method ? ` · ${m.method}` : ""}</p>)}
                </>}
            </details>
          </article>;
        })}</div>}
        {totalPages > 1 && <nav className="pagination" aria-label="Páginas del historial">
          {page > 1 ? <Link className="button secondary" href={historyLink(Boolean(pending), page - 1)}>Anterior</Link> : <span />}
          <span className="muted">Página {page} de {totalPages}</span>
          {page < totalPages ? <Link className="button secondary" href={historyLink(Boolean(pending), page + 1)}>Siguiente</Link> : <span />}
        </nav>}
      </section>
    </div>
    {params.producto && <>{balance}{search}</>}
  </main>;
}
