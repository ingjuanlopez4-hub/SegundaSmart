import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { pieceCost } from "@/lib/bales";
import { ProductForm } from "@/components/ProductForm";

export const metadata = { title: "Nuevo producto" };
export default async function NewProductPage({ searchParams }: { searchParams: Promise<{ paca?: string; otra?: string }> }) {
   const { businessId } = await requireUser();
   const { paca, otra } = await searchParams;
   const lots = await db.bale.findMany({
     where: { businessId }, orderBy: { createdAt: "desc" },
     include: { _count: { select: { items: true } } },
   });
   const options = lots.filter(lot => lot.quantity > lot._count.items).map(lot => ({
     id: lot.id, name: lot.name, left: lot.quantity - lot._count.items,
     cost: (pieceCost(lot, lot._count.items) / 100).toFixed(2),
   }));
   const initial = options.find(option => option.id === paca);
   return <main id="contenido" className="page page-content intake-page"><header className="page-heading"><div><p className="kicker">Un nuevo hallazgo</p><h1>Agrega tu próxima pieza</h1><p className="muted">Una foto, sus detalles y un precio. Al guardar, estará en tu inventario y catálogo.</p></div></header>{otra === "1" && <p role="status" className="alert success">Pieza guardada. {paca && !initial ? "Paca completa o no disponible. Selecciona otra para continuar." : "Ya puedes agregar otra."}</p>}<ProductForm key={initial?.id} lots={options} initial={initial} /></main>;
}
