import Link from "next/link";
import { CopyLink } from "@/components/CopyLink";
import { FirstPiece } from "@/components/FirstPiece";
import { ProductCard } from "@/components/ProductCard";
import { ShareLinks } from "@/components/ShareLinks";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { absoluteAppUrl, publicProductPath } from "@/lib/product-reference";
import { profileSelect } from "@/lib/business-profile";
import { publicFields } from "@/lib/public-products";

export const metadata = { title: "Catálogo" };

/** Vista privada del catálogo: las mismas piezas y campos que ve el cliente, más las opciones para compartirlo. */
export default async function CatalogPreviewPage() {
  const user = await requireUser();
  const [products, total, profile] = await Promise.all([
    db.product.findMany({ select: publicFields, where: { businessId: user.businessId, status: "AVAILABLE", reservation: null }, orderBy: { createdAt: "desc" } }),
    db.product.count({ where: { businessId: user.businessId } }),
    db.businessProfile.findUnique({ where: { businessId: user.businessId }, select: profileSelect }),
  ]);
  const path = `/catalogo/${user.business.slug}`;
  const url = absoluteAppUrl(path);
  return <main id="contenido" className="page stack page-content catalog-preview-page">
    <header className="page-heading"><div><p className="kicker">Tu escaparate</p><h1>Catálogo</h1><p className="muted">Así lo ven tus clientes. Solo aparecen las piezas disponibles; las vendidas y apartadas se retiran solas.</p></div></header>
    {products.length > 0 ? <section className="catalog-share panel stack" aria-labelledby="compartir">
      <h2 id="compartir">Compártelo</h2>
      <CopyLink url={url} />
      <ShareLinks url={url} label={`Mira las piezas disponibles en ${user.business.name}`} />
      <Link className="text-link" href={path} target="_blank">Abrir catálogo público <span aria-hidden="true">↗</span><span className="sr-only"> (abre otra pestaña)</span></Link>
    </section> : total === 0
      ? <FirstPiece action={<Link className="button intake-button" href="/app/productos/nuevo">Tomar foto de mi primera pieza</Link>} />
      : <section className="empty-state"><div><h2>Tu catálogo no tiene piezas disponibles</h2><p className="muted">Tus piezas están vendidas o apartadas. Agrega una nueva para volver a compartir tu catálogo.</p></div><Link className="button intake-button" href="/app/productos/nuevo">Agregar pieza</Link></section>}
    <section className="panel stack" aria-labelledby="contacto"><h2 id="contacto">Contacto y datos de la tienda</h2>
      <p className="muted">{profile?.whatsapp ? `Tus clientes escriben a ${profile.whatsapp} desde cada pieza.` : "Falta tu WhatsApp. Agrégalo para que te pregunten por una pieza desde el catálogo."}</p>
      <Link className="button secondary" href="/app/catalogo/contacto">{profile ? "Editar información" : "Agregar WhatsApp y horario"}</Link></section>
    {products.length > 0 && <section aria-labelledby="publicadas" className="stack">
      <div className="section-heading"><h2 id="publicadas">Publicadas ({products.length})</h2></div>
      <div className="product-grid">{products.map((product) => <ProductCard key={product.id} product={product} publicHref={publicProductPath(user.business.slug, product.id)} />)}</div>
    </section>}
  </main>;
}
