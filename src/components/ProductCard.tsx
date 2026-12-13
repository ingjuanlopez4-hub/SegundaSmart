import { PriceReview } from "./PriceReview";
import { ProductShare } from "./ProductShare";
import { listingText } from "@/lib/product-share";
import { absoluteAppUrl } from "@/lib/product-reference";
import { ReservationPanel } from "./ReservationPanel";
import type { Entry, Reservation } from "@/lib/reservation";
import Link from "next/link";
import { formatMoney } from "@/lib/money";
import { ProductPhoto } from "./ProductPhoto";
import { CostCompletion } from "./CostCompletion";

type ProductCardProps = {
  product: {
    id: string;
    reference: string;
    name: string;
    description: string;
    category: string;
    condition: string;
    defects: string | null;
    photoPath: string;
    priceCents: number;
    costCents?: number;
    costPending?: boolean;
    reservation?: Reservation | null;
    entries?: Entry[];
    status: "AVAILABLE" | "SOLD";
  };
  privateView?: boolean;
  age?: number;
  publicHref?: string;
};

export function ProductCard({
  product,
  privateView = false,
  age,
  publicHref,
}: ProductCardProps) {
  const held = Boolean(product.reservation);
  return (
    <article
      className={`product-card${privateView ? " private-product-card" : ""}`}
      id={`producto-${product.id}`}
      aria-labelledby={`nombre-${product.id}`}
    >
      <ProductPhoto src={product.photoPath} name={product.name} />
      <div className="product-card-body">
        <div className="record-line">
          <span
            className={`badge ${product.status === "SOLD" ? "sold" : held ? "held" : ""}`}
          >
            {product.status === "AVAILABLE"
              ? held
                ? "Apartada"
                : "Disponible"
              : "Vendida"}
          </span>
          <span className="record-id">{product.reference}</span>
        </div>
        <div>
          <h3 id={`nombre-${product.id}`}>{product.name}</h3>
          <span className="muted product-category">
            {product.category} · {product.condition}
          </span>
        </div>
        {product.defects && (
          <p className="product-defects">
            <strong>Detalles:</strong> {product.defects}
          </p>
        )}
        <span className="price">
          {formatMoney(product.priceCents)} <small>MXN</small>
        </span>
        {privateView && product.costPending && <span className="cost-pending">Costo pendiente · ganancia incompleta</span>}
        {privateView && age !== undefined && !held && product.status === "AVAILABLE" &&
          <small className="age-label">{age === 0 ? "Menos de un día" : age === 1 ? "1 día" : age + " días"} en inventario</small>}
        {publicHref && !privateView && (
          <Link className="text-link" href={publicHref}>
            Ver y compartir pieza
          </Link>
        )}
      </div>
      {privateView && (
        <div className="card-actions">
          {!held && product.status === "AVAILABLE" && (
            <Link
              className="button"
              href={`/app/ventas?producto=${product.id}`}
            >
              Registrar venta
            </Link>
          )}
          {!held && product.status === "AVAILABLE" && publicHref && (
            <ProductShare
              productId={product.id}
              listing={listingText(product)}
              url={absoluteAppUrl(publicHref)}
            />
          )}
          {!held && product.status === "AVAILABLE" && publicHref && (
            <Link
              className="button secondary"
              href={publicHref}
              target="_blank"
            >
              Ver ficha{" "}
              <span className="sr-only">
                {product.name} (abre otra pestaña)
              </span>
            </Link>
          )}
          <a
            className="button secondary"
            href={`/api/productos/${product.id}/qr`}
            download={`qr-${product.name}.png`}
          >
            Descargar QR <span className="sr-only">de {product.name}</span>
          </a>
          {!held && product.status === "AVAILABLE" && (
            <Link className="button secondary edit-trigger" href={`/app/productos/${product.id}/editar`}>
              Editar <span className="sr-only">{product.name}</span>
            </Link>
          )}
          {!held && product.status === "AVAILABLE" && product.costCents !== undefined &&
            <PriceReview productId={product.id} name={product.name} previous={product.priceCents} cost={product.costCents} costPending={Boolean(product.costPending)} />}
          {product.costPending && <CostCompletion productId={product.id} name={product.name} />}
          <ReservationPanel
            key={product.reservation?.version ?? product.status}
            price={product.priceCents}
            productId={product.id}
            reservation={product.reservation}
            entries={product.entries}
            sold={product.status === "SOLD"}
          />
        </div>
      )}
    </article>
  );
}
