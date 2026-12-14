import Link from "next/link";
import { FlashNotice } from "@/components/FlashNotice";
import { ProductCard } from "@/components/ProductCard";
import { ProductSearch } from "@/components/ProductSearch";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { inventoryAge, inventoryHref, normalizeInventoryStatus, parseDays } from "@/lib/inventory-filters";
import { getInventoryPage, parseInventoryPage } from "@/lib/inventory-page";
import { publicProductPath } from "@/lib/product-reference";
import { normalizeProductQuery } from "@/lib/product-search";

export const metadata = { title: "Inventario" };

export default async function InventoryPage({ searchParams }: {
  searchParams: Promise<{ costo?: string | string[]; movimiento?: string; dias?: string | string[]; creado?: string; editado?: string; q?: string | string[]; estado?: string | string[]; pagina?: string | string[] }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const message = new Map([
    ["price","Precio actualizado en inventario y catálogo."],
    ["open","Pieza apartada. Ya no está disponible para venta directa."],
    ["pay","Abono registrado. El saldo se actualizó."],
    ["cancel","Apartado cancelado. La pieza volvió al catálogo."],
    ["sale","Apartado liquidado. Se registró una sola venta por el precio total."],
    ["conflict","El movimiento no se aplicó. Revisa el estado actualizado de la pieza."],
  ]).get(params.movimiento ?? "");
  const query = normalizeProductQuery(params.q);
  const pendingCost = params.costo === "pendiente";
  const now = Date.now();
  const days = parseDays(params.dias);
  const status = days ? "disponibles" : normalizeInventoryStatus(params.estado);
  const { products: visible, totalProducts, total, available, reserved, sold, matching, page, totalPages } = await getInventoryPage(db, {
    businessId: user.businessId, businessSlug: user.business.slug, query, status, days, pendingCost, now, page: parseInventoryPage(params.pagina),
  });
  const filters = [
    { value: "todas", label: "Todas", count: total },
    { value: "disponibles", label: "Disponibles", count: available },
    { value: "apartadas", label: "Apartadas", count: reserved },
    { value: "vendidas", label: "Vendidas", count: sold },
  ] as const;

  return <main id="contenido" className="page stack page-content inventory-page">
    <header className="page-heading inventory-heading">
      <div><p className="kicker">Piezas únicas · {totalProducts} registradas</p><h1>Inventario</h1><p className="muted">Encuentra una pieza para compartirla o registrar su venta.</p></div>
      <Link className="button intake-button" href="/app/productos/nuevo"><span aria-hidden="true">＋</span> Agregar pieza</Link>
    </header>
    {params.creado === "1" && <FlashNotice param="creado"><strong>Pieza registrada.</strong> Ya está disponible en tu inventario y catálogo público.</FlashNotice>}
    {params.editado === "1" && <FlashNotice param="editado"><strong>Cambios guardados.</strong> El inventario y el catálogo público ya muestran los datos actualizados.</FlashNotice>}
    {message && <FlashNotice param="movimiento" error={params.movimiento==="conflict"}>{message}</FlashNotice>}
    <ProductSearch initialQuery={query} inventoryStatus={status} days={days} pendingCost={pendingCost} />
    <section className="inventory-results" aria-labelledby="inventory-results-title">
      <h2 id="inventory-results-title" className="sr-only">Piezas del inventario</h2>
      <nav className="inventory-filters" aria-label="Filtrar inventario por estado">
        {filters.map((filter) => <a key={filter.value} href={inventoryHref(query, filter.value, 1, 0, pendingCost)} aria-current={status === filter.value ? "page" : undefined}>{filter.label} <span>{filter.count}</span></a>)}
      </nav>
      <a className={pendingCost ? "button" : "button secondary"}
        href={inventoryHref(query, status, 1, days, !pendingCost)}>
        {pendingCost ? "Quitar filtro de costo pendiente" : "Solo con costo pendiente"}
      </a>
      <form className="aging-filter" action="/app/inventario" method="get">
        {pendingCost && <input type="hidden" name="costo" value="pendiente" />}
        {query && <input type="hidden" name="q" value={query} />}
        <input type="hidden" name="estado" value="disponibles" />
        <label htmlFor="dias">Disponibles desde hace al menos</label>
        <div>
          <input id="dias" name="dias" type="number" min="1" max="9999" step="1" inputMode="numeric" required defaultValue={days || 30} />
          <span>días</span>
          <button className="button secondary" type="submit">Filtrar</button>
          {days > 0 && <a href={inventoryHref(query, "disponibles", 1, 0, pendingCost)}>Quitar filtro</a>}
        </div>
      </form>
      <p className="inventory-result-count" role="status">{matching} {matching === 1 ? "pieza" : "piezas"}{query && <> para «{query}»</>}{status !== "todas" && ` · ${status}`}{pendingCost && " · costo pendiente"}{days ? ` · ${days} ${days === 1 ? "día" : "días"} o más. Más antiguas primero.` : ". Más recientes primero."}{totalPages > 1 && ` Mostrando ${visible.length} · página ${page} de ${totalPages}.`}</p>
      {pendingCost && !visible.length ? <section className="empty-state">
        <div><h2>{query || days || status !== "todas" ? "Sin costos pendientes para estos filtros" : "No hay costos pendientes"}</h2>
          <p className="muted">Aquí aparecen las piezas registradas sin un costo conocido.</p></div>
        <a className="button secondary" href={inventoryHref("", "todas")}>Ver todo el inventario</a>
      </section> : days > 0 && !visible.length && totalProducts > 0 ? <section className="empty-state">
        <div><h2>Sin piezas para revisar</h2><p>Prueba con menos días o quita el filtro de antigüedad.</p></div>
        <a className="button secondary" href={inventoryHref(query, "disponibles", 1, 0, pendingCost)}>Ver disponibles</a>
      </section> : visible.length === 0 ? <section className="empty-state">
        <div><h2>{totalProducts === 0 ? "La primera ficha empieza aquí" : query ? "Sin coincidencias" : status === "apartadas" ? "No hay apartados pendientes" : status === "vendidas" ? "Aún no hay piezas vendidas" : "No hay piezas disponibles"}</h2>
          <p className="muted">{totalProducts === 0 ? "Agrega una pieza con fotografía y precio para iniciar tu inventario y catálogo." : query ? "Prueba otro nombre, la referencia completa o la URL del QR de este negocio." : status === "apartadas" ? "Elige Apartar en una pieza disponible para comenzar." : status === "vendidas" ? "Cuando registres una venta, la pieza aparecerá aquí y saldrá del catálogo público." : "Agrega una nueva pieza para publicarla en tu catálogo."}</p></div>
        {totalProducts === 0 || (!query && status === "disponibles") ? <Link className="button intake-button" href="/app/productos/nuevo">Agregar pieza</Link> : <a className="button secondary" href={inventoryHref("", query ? status : "todas")}>{query ? "Limpiar búsqueda" : "Ver todas las piezas"}</a>}
      </section> : <div className="product-grid inventory-grid">{visible.map((product) => <ProductCard key={product.id} product={product} age={inventoryAge(product.createdAt, now)} privateView publicHref={product.status === "AVAILABLE" && !product.reservation ? publicProductPath(user.business.slug, product.id) : undefined} />)}</div>}
      {totalPages > 1 && <nav className="pagination" aria-label="Páginas del inventario">
        {page > 1 ? <a className="button secondary" href={inventoryHref(query, status, page - 1, days, pendingCost)}>Anterior</a> : <span />}
        <span className="muted">Página {page} de {totalPages}</span>
        {page < totalPages ? <a className="button secondary" href={inventoryHref(query, status, page + 1, days, pendingCost)}>Siguiente</a> : <span />}
      </nav>}
    </section>
  </main>;
}
