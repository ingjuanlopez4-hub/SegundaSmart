import { formatMoney } from "./money";

type PublicListing = {
  name: string;
  priceCents: number;
  description: string;
  condition: string;
  defects?: string | null;
  reference: string;
};

// Nunca propagar el objeto de inventario al cliente mediante spread.
export function listingText(product: PublicListing) {
  return {
    title: product.name + " · " + formatMoney(product.priceCents) + " MXN",
    description: product.description.trim(),
    details: [product.condition, product.reference].filter(Boolean).join(" · "),
    defects: product.defects ? "Detalles visibles — " + product.defects : "",
  };
}
export type Listing = ReturnType<typeof listingText>;
export function shareMessage(
  listing: Listing,
  description: string,
  url: string,
) {
  return [
    listing.title,
    description.trim(),
    listing.details,
    listing.defects,
    url,
  ]
    .filter(Boolean)
    .join("\n");
}
export function whatsappUrl(message: string) {
  return "https://wa.me/?text=" + encodeURIComponent(message);
}
