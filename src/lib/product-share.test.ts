import { expect, it } from "vitest";
import { listingText, shareMessage, whatsappUrl } from "./product-share";

const product = {
  name: "Chamarra de mezclilla",
  priceCents: 35000,
  reference: "PZ-024",
  condition: "Con detalles",
  defects: "Botón flojo",
  description: "Mezclilla azul, talla M",
  costCents: 15000,
  profit: 20000,
  reservation: { holder: "Alias privado" },
  businessId: "secreto",
};
const url =
  "https://ejemplo.test/catalogo/tienda/productos/c123456789012345678901234";
it("publica únicamente campos de cliente y precio en pesos", () => {
  const listing = listingText(product);
  expect(listing).toEqual({
    title: "Chamarra de mezclilla · $350.00 MXN",
    description: product.description,
    details: "Con detalles · PZ-024",
    defects: "Detalles visibles — Botón flojo",
  });
  const message = shareMessage(listing, listing.description, url);
  expect(message).toContain(product.description);
  expect(message).not.toMatch(/15000|20000|Alias privado|secreto/);
  expect(message.endsWith(url)).toBe(true);
});
it("edita solo la descripción, codifica los saltos y conserva precio, detalles y enlace", () => {
  const listing = listingText(product);
  const edited = "Única #024 & más\n¡50% algodón! + envío";
  const message = shareMessage(listing, edited, url);
  const link = new URL(whatsappUrl(message));
  expect(link.origin).toBe("https://wa.me");
  expect([...link.searchParams]).toEqual([["text", message]]);
  expect(message).toContain(edited);
  expect(message).toContain("Botón flojo");
  expect(message).not.toContain(product.description);
  expect(listing.description).toBe(product.description);
});
