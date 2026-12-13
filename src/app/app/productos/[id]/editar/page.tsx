import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProductForm } from "@/components/ProductForm";

export const metadata = { title: "Editar pieza" };
export const dynamic = "force-dynamic";

const pesos = (cents: number) => (cents / 100).toFixed(2);

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { businessId } = await requireUser();
  const { id } = await params;
  if (!/^c[a-z0-9]{24}$/.test(id)) notFound();
  // El filtro por negocio aísla las piezas: una pieza ajena responde como inexistente.
  const product = await db.product.findFirst({
    where: { id, businessId },
    include: { reservation: { select: { productId: true } }, baleItem: { select: { bale: { select: { name: true } } } } },
  });
  if (!product) notFound();

  const heading = <header className="page-heading"><div><p className="kicker">{product.reference}</p><h1>Editar pieza</h1><p className="muted">Corrige fotografía, datos, costo o precio. Los cambios se reflejan en tu inventario y catálogo al guardar.</p></div></header>;

  if (product.status !== "AVAILABLE" || product.reservation) {
    const reason = product.status !== "AVAILABLE"
      ? "Esta pieza ya se vendió. Sus datos forman parte del historial de ventas y ganancias, por eso no se pueden editar."
      : "Esta pieza está apartada. Para editarla, primero cancela o liquida el apartado desde el inventario.";
    return <main id="contenido" className="page page-content intake-page">{heading}<div className="panel stack"><p role="status"><strong>{product.name}</strong> no se puede editar.</p><p className="muted">{reason}</p><Link className="button secondary" href={`/app/inventario#producto-${product.id}`}>Volver al inventario</Link></div></main>;
  }

  return <main id="contenido" className="page page-content intake-page">{heading}<ProductForm product={{
    id: product.id, version: product.updatedAt.toISOString(), name: product.name, category: product.category,
    condition: product.condition, defects: product.defects ?? "", description: product.description,
    cost: product.costPending ? "" : pesos(product.costCents), costPending: product.costPending, price: pesos(product.priceCents),
    suggestedPrice: product.suggestedCents === null ? "" : pesos(product.suggestedCents),
    photoPath: product.photoPath, baleName: product.baleItem?.bale.name ?? null,
  }} /></main>;
}
