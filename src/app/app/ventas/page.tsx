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
import { getSalesMetrics, getSalesPage, parseSalesPage } from "@/lib/sale-history";
import { normalizeProductQuery, productSearchWhere } from "@/lib/product-search";

export const metadata = { title: "Ventas" };
export default async function SalesPage({ searchParams }: { searchParams: Promise<{ cobro?: string; producto?: string; pagina?: string | string[]; q?: string | string[]; venta?: string }> }) {
  const user = await requireUser();
  const params = await searchParams;
  const query = normalizeProductQuery(params.q);
  const [products, metrics, total] = await Promise.all([
    db.product.findMany({ where: productSearchWhere({ businessId: user.businessId, businessSlug: user.business.slug, query, status: "AVAILABLE" }), select: { id: true, reference: true, name: true, category: true, condition: true, defects: true, photoPath: true, priceCents: true, costCents: true, costPending: true }, orderBy: { createdAt: "desc" } }),
    getSalesMetrics(db, user.businessId),
    db.product.count({ where: { businessId: user.businessId } }),
  ]);
  const { sales, page, totalPages } = await getSalesPage(db, user.businessId, parseSalesPage(params.pagina), metrics.count);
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
      <Link className="button secondary" href="/app/reporte">Reporte mensual</Link></div>
    <small className="muted">Confirma los cobros y reembolsos en el historial. Registrar una venta directa deja el cobro pendiente.</small>
    <div className="sales-layout">
      <section aria-labelledby="registrar">
        <div className="section-heading"><h2 id="registrar">Registrar venta</h2></div>
        {query && products.length === 0 ? <div className="panel"><h3>Sin piezas disponibles</h3><p className="muted">No encontramos una pieza disponible con ese nombre, referencia o QR.</p><Link className="button secondary" href="/app/ventas">Limpiar búsqueda</Link></div> : <SaleForm key={products.map((product) => product.id).join(",")} products={products} initialId={params.producto} hasPieces={total > 0} />}
      </section>
      <section aria-labelledby="historial">
        <div className="section-heading"><h2 id="historial">Historial</h2><span>{metrics.count} {metrics.count === 1 ? "venta" : "ventas"}</span></div>
        {sales.length === 0 ? <div className="empty-inline"><p>Aún no hay ventas.</p><span className="muted">Las ventas confirmadas aparecerán aquí.</span></div> : <div className="sale-list">{sales.map(sale => {
          const { product, productId, movements } = sale;
          const lot = product.baleItem;
          const balance = collected({ product, movements: lot?.movements ?? movements });
          return <article className="sale-row" id={"venta-" + productId} key={sale.id}>
            <div><strong>{product.name}</strong><div className="muted">{product.reference}
              <time dateTime={sale.soldAt.toISOString()}>{sale.soldAt.toLocaleDateString("es-MX", { timeZone: reportZone })}</time>
              {product.costPending ? <span className="cost-pending">Ganancia pendiente · falta el costo</span> : <span>Ganancia <PrivateAmount>{formatMoney(sale.amountCents - product.costCents)}</PrivateAmount></span>}
              <span className="sale-method">{sale.method ?? (product.entries.length ? "Liquidada por apartado" : "Medio sin registrar")}</span>
            </div></div>
            <span className="price"><PrivateAmount>{formatMoney(sale.amountCents)}</PrivateAmount></span>
            {product.costPending && !lot && <CostCompletion productId={productId} name={product.name} />}
            <details className="sale-receipts" open={params.cobro === productId}>
              <summary>Cobrado neto · <PrivateAmount>{formatMoney(balance)}</PrivateAmount> · Ver movimientos</summary>
              {params.cobro === productId && <FlashNotice param="cobro">Movimiento registrado.</FlashNotice>}
              {lot ? <Link className="button secondary" href={`/app/pacas?id=${lot.baleId}&pieza=${productId}#mov-${productId}`}>Gestionar cobros en la paca</Link>
                : <>
                  <BaleForm payment={{ productId, balance, total: sale.amountCents }} />
                  {[...movements, ...product.entries].filter(m => m.amountCents).sort((a,b) => +b.createdAt - +a.createdAt).map((m,i) =>
                    <p key={i}>{m.createdAt.toLocaleDateString("es-MX", { timeZone: reportZone })} · {m.amountCents < 0 ? "Reembolso" : "Cobro"} <PrivateAmount>{formatMoney(Math.abs(m.amountCents))}</PrivateAmount>{m.method ? ` · ${m.method}` : ""}</p>)}
                </>}
            </details>
          </article>;
        })}</div>}
        {totalPages > 1 && <nav className="pagination" aria-label="Páginas del historial">
          {page > 1 ? <Link className="button secondary" href={`/app/ventas?pagina=${page - 1}${query ? `&q=${encodeURIComponent(query)}` : ""}`}>Anterior</Link> : <span />}
          <span className="muted">Página {page} de {totalPages}</span>
          {page < totalPages ? <Link className="button secondary" href={`/app/ventas?pagina=${page + 1}${query ? `&q=${encodeURIComponent(query)}` : ""}`}>Siguiente</Link> : <span />}
        </nav>}
      </section>
    </div>
    {params.producto && <>{balance}{search}</>}
  </main>;
}
