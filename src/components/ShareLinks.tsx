import { ProductShare } from "./ProductShare";
import { whatsappUrl, type Listing } from "@/lib/product-share";
export function ShareLinks({
  url,
  label,
  listing,
}: {
  url: string;
  label: string;
  listing?: Listing;
}) {
  const message = `${label}: ${url}`;
  return (
    <div className="cluster" aria-label="Compartir">
      {listing ? (
        <ProductShare listing={listing} url={url} />
      ) : (
        <a
          className="button"
          href={whatsappUrl(message)}
          target="_blank"
          rel="noreferrer"
        >
          Compartir por WhatsApp
        </a>
      )}
      <a
        className="button secondary"
        href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`}
        target="_blank"
        rel="noreferrer"
      >
        Compartir en Facebook
      </a>
    </div>
  );
}
