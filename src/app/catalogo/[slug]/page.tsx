import Link from "next/link";
import { notFound } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ProductCard } from "@/components/ProductCard";
import { ShareLinks } from "@/components/ShareLinks";
import { parseInventoryPage } from "@/lib/inventory-page";
import { absoluteAppUrl, publicProductPath } from "@/lib/product-reference";
import { catalogHref, getCachedCatalogPage } from "@/lib/public-catalog";

type CatalogProps = { params: Promise<{ slug: string }>; searchParams: Promise<{ pagina?: string | string[] }> };

export async function generateMetadata({ params, searchParams }: CatalogProps) {
  const { slug } = await params;
  const business = (await getCachedCatalogPage(slug, parseInventoryPage((await searchParams).pagina)))?.business;
  return {
    title: business ? `Catálogo de ${business.name}` : "Catálogo",
    description: business ? `Piezas disponibles en ${business.name}` : "Catálogo de segunda mano",
  };
}

export default async function CatalogPage({ params, searchParams }: CatalogProps) {
  const { slug } = await params;
  const catalog = await getCachedCatalogPage(slug, parseInventoryPage((await searchParams).pagina));
  if (!catalog) notFound();
  const { business, products, page, totalPages } = catalog;
  const url = absoluteAppUrl(`/catalogo/${business.slug}`);
  return (
    <>
      <header className="catalog-header">
        <div className="container">
          <Brand href={`/catalogo/${business.slug}`} />
        </div>
      </header>
      <main id="contenido">
        <section className="catalog-intro">
          <div className="container">
            <p className="eyebrow">Catálogo de segunda mano</p>
            <h1>{business.name}</h1>
            <p className="muted">
              Piezas únicas disponibles ahora. Cuando una pieza se vende, desaparece de este catálogo.
            </p>
            <ShareLinks url={url} label={`Mira las piezas disponibles en ${business.name}`} />
          </div>
        </section>
        <section className="container page" aria-labelledby="disponibles">
          <h2 id="disponibles">Piezas disponibles</h2>
          {products.length === 0 ? (
            <div className="panel">
              <p className="muted">No hay piezas disponibles por el momento. Vuelve pronto.</p>
            </div>
          ) : (
            <div className="product-grid">
              {products.map((product) => (
                <div className="stack" key={product.id}>
                  <ProductCard product={product} publicHref={publicProductPath(business.slug, product.id)} />
                  <p className="muted">{product.description}</p>
                </div>
              ))}
            </div>
          )}
          {totalPages > 1 && (
            <nav className="pagination" aria-label="Páginas del catálogo">
              {page > 1 ? (
                <Link className="button secondary" href={catalogHref(business.slug, page - 1)}>
                  Anterior
                </Link>
              ) : (
                <span />
              )}
              <span className="muted">
                Página {page} de {totalPages}
              </span>
              {page < totalPages ? (
                <Link className="button secondary" href={catalogHref(business.slug, page + 1)}>
                  Siguiente
                </Link>
              ) : (
                <span />
              )}
            </nav>
          )}
        </section>
      </main>
    </>
  );
}
