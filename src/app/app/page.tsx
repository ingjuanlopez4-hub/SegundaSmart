import { LinkedSales } from "@/components/LinkedSales";
import { agedInventory } from "@/lib/aged-inventory";
import { inventoryHref, reviewDays } from "@/lib/inventory-filters";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { formatMoney } from "@/lib/money";
import { getSalesMetrics } from "@/lib/sale-history";
import { countWaiting } from "@/lib/messaging/inbox";
import { TodayActions } from "@/components/TodayActions";
import { AgendaSummary } from "@/components/AgendaSummary";
import { todayRange, todaySales } from "@/lib/monthly-report";
import { AmountsToggle } from "@/components/AmountsToggle";
import { PrivateAmount } from "@/components/PrivateAmount";
import { ProductPhoto } from "@/components/ProductPhoto";
import { ShareLinks } from "@/components/ShareLinks";
import { FirstPiece } from "@/components/FirstPiece";
import { absoluteAppUrl, publicProductPath } from "@/lib/product-reference";

export const metadata = { title: "Resumen" };
export default async function DashboardPage() {
  const user = await requireUser();
  const today = todayRange();
  const [total, available, sold, metrics, recent, aged, daily, waiting] = await Promise.all([
    db.product.count({ where: { businessId: user.businessId } }),
    db.product.count({ where: { businessId: user.businessId, status: "AVAILABLE", reservation: null } }),
    db.product.count({ where: { businessId: user.businessId, status: "SOLD" } }),
    getSalesMetrics(db, user.businessId),
    db.product.findMany({ where: { businessId: user.businessId, status: "AVAILABLE", reservation: null }, orderBy: { createdAt: "desc" }, take: 4 }),
    agedInventory(db, { businessId: user.businessId, businessSlug: user.business.slug, query: "" }, reviewDays, Date.now()).count(),
    todaySales(db, user.businessId, today),
    countWaiting(user.businessId),
  ]);
  return <main id="contenido" className="page dashboard-page">
    <header className="page-heading dashboard-heading">
      <div><p className="kicker">Tu negocio, en un vistazo</p><h1>Cada pieza, una nueva oportunidad.</h1><p className="muted">Un lugar para tus hallazgos, tus ventas y lo que viene.</p></div>
      {total > 0 && <div className="cluster heading-actions"><Link className="button intake-button" href="/app/productos/nuevo"><span aria-hidden="true">＋</span> Agregar pieza</Link>{available > 0 && <Link className="button secondary" href="/app/ventas">Vender</Link>}</div>}
    </header>
    {total === 0 && <FirstPiece action={<Link className="button intake-button" href="/app/productos/nuevo">Tomar foto de mi primera pieza</Link>} />}
    <div className="cluster"><Link className="button secondary" href="/app/clientes">Clientes y oportunidades</Link><Link className="button secondary" href="/app/resultados">Resultados</Link><Link className="button secondary" href="/app/ajustes">Ajustes</Link></div>
    {waiting > 0 && <Link className="aging-summary" href="/app/mensajes">
      <span><strong>{waiting} {waiting === 1 ? "conversación" : "conversaciones"}</strong> por responder</span>
      <strong>Ver mensajes →</strong>
    </Link>}
    <LinkedSales businessId={user.businessId} />
    <div className="amounts-bar"><AmountsToggle /></div>
    <section className="today-summary" aria-labelledby="hoy">
      <div className="today-heading"><h2 id="hoy">Hoy</h2><span className="muted">{today.label}</span></div>
      {daily.count ? <dl>
        <div><dt>Ventas</dt><dd>{daily.count}</dd></div>
        <div><dt>Importe</dt><dd><PrivateAmount>{formatMoney(daily.revenue)}</PrivateAmount></dd></div>
        <div><dt>Ganancia</dt><dd><PrivateAmount>{formatMoney(daily.profit)}</PrivateAmount></dd>{daily.pendingCost.count > 0 && <small className="cost-pending">Incompleta · {daily.pendingCost.count} {daily.pendingCost.count === 1 ? "venta" : "ventas"} sin costo</small>}</div>
      </dl> : <p className="muted">Aún no hay ventas hoy. <Link href="/app/ventas">Registrar una venta</Link></p>}
      <small className="muted">Ventas confirmadas hoy, hora de Hermosillo. Las pendientes sin conexión se suman al sincronizarse.</small>
    </section>
    <TodayActions businessId={user.businessId} />
    <AgendaSummary businessId={user.businessId} />
    <section className="ledger" aria-label="Estado del negocio · totales acumulados">
      <div><span>Piezas disponibles</span><strong>{available}</strong><Link href="/app/inventario?estado=disponibles">Ver inventario <span aria-hidden="true">↗</span></Link></div>
      <div><span>Piezas vendidas</span><strong>{sold}</strong><Link href="/app/inventario?estado=vendidas">Ver piezas vendidas <span aria-hidden="true">↗</span></Link></div>
      <div><span>Ventas acumuladas</span><strong><PrivateAmount>{formatMoney(metrics.revenue)}</PrivateAmount></strong><small>MXN · ventas registradas</small></div>
      <div><span>Ganancia acumulada</span><strong><PrivateAmount>{formatMoney(metrics.profit)}</PrivateAmount></strong>{metrics.pendingCost.count ? <Link href={inventoryHref("", "vendidas", 1, 0, true)}>Incompleta · {metrics.pendingCost.count} {metrics.pendingCost.count === 1 ? "venta" : "ventas"} sin costo</Link> : <small>MXN · ventas menos costo</small>}</div>
    </section>
    {aged > 0 && <Link className="aging-summary" href={inventoryHref("", "disponibles", 1, reviewDays)}>
      <span><strong>{aged} {aged === 1 ? "pieza disponible" : "piezas disponibles"}</strong> con {reviewDays} días o más en inventario</span>
      <strong>Revisar precios →</strong>
    </Link>}
    <div className="cluster"><Link className="button secondary" href="/app/pacas">Control de pacas</Link>
      <Link className="button secondary" href="/app/reporte">Reporte mensual</Link></div>
    <div className="dashboard-workspace">
      <section className="recent-pieces" aria-labelledby="recientes">
        <div className="section-heading"><div><h2 id="recientes">Listas para su próxima historia</h2><p className="muted">Tus piezas disponibles más recientes.</p></div><Link className="text-link" href="/app/inventario">Ver todas <span aria-hidden="true">→</span></Link></div>
        {recent.length ? <div className="recent-list">{recent.map((product) => <article className="recent-piece" key={product.id}>
          <ProductPhoto src={product.photoPath} name={product.name} />
          <div className="recent-piece-info"><span className="badge">Disponible</span><h3><Link href={publicProductPath(user.business.slug, product.id)} target="_blank">{product.name}<span className="sr-only"> (abre el catálogo en otra pestaña)</span></Link></h3><span className="muted">{product.category} · {product.condition}</span></div>
          <div className="recent-piece-action"><strong className="price">{formatMoney(product.priceCents)} <small>MXN</small></strong><Link className="button secondary" href={`/app/ventas?producto=${product.id}`}>Registrar venta</Link></div>
        </article>)}</div> : <div className="dashboard-empty"><span className="empty-symbol" aria-hidden="true">＋</span>{total === 0
          ? <><h3>Tu próximo hallazgo empieza aquí</h3><p className="muted">Agrega una foto, el costo y el precio. Tu primera pieza aparecerá aquí y en tu catálogo.</p><Link className="button" href="/app/productos/nuevo">Registrar mi primera pieza</Link></>
          : <><h3>No hay piezas disponibles</h3><p className="muted">Tus piezas están vendidas o apartadas. Agrega una nueva para seguir vendiendo y llenar tu catálogo.</p><div className="cluster"><Link className="button" href="/app/productos/nuevo">Agregar pieza</Link><Link className="button secondary" href="/app/inventario">Ver inventario</Link></div></>}</div>}
      </section>
      <aside className="catalog-invitation" aria-labelledby="tu-catalogo"><div className="catalog-sign" aria-hidden="true"><span>Segunda</span><span>oportunidad.</span><span className="catalog-sign-arrow">↗</span></div><div className="catalog-invitation-copy"><h2 id="tu-catalogo">Tus hallazgos merecen verse.</h2>{available === 0
        ? <p>Tu catálogo aún no tiene piezas disponibles. Podrás compartirlo por WhatsApp y Facebook cuando agregues una.</p>
        : <><p>Comparte tu catálogo. Las piezas vendidas se retiran automáticamente.</p><ShareLinks url={absoluteAppUrl(`/catalogo/${user.business.slug}`)} label={`Mira las piezas disponibles en ${user.business.name}`} /></>}<Link className="text-link" href={`/catalogo/${user.business.slug}`} target="_blank">Abrir mi catálogo <span aria-hidden="true">↗</span></Link></div></aside>
    </div>
    <footer className="dashboard-footer"><span>Solo piezas únicas. Siempre al día.</span><Link href="/app/ventas">Ir a ventas e historial <span aria-hidden="true">→</span></Link></footer>
  </main>;
}
