import { z } from "zod";
import type { Shop, Piece } from "./demo";

export function mexicoPhone(value: string) {
  const digits = value.trim().replace(/[ ().-]/g, "");
  const match = /^(?:\+?52)?([2-9]\d{9})$/.exec(digits);
  return match ? "+52" + match[1] : "";
}

export const inquirySchema = z.object({
  phone: z.string().max(30).transform(mexicoPhone).pipe(z.string().min(1)),
  name: z.string().trim().min(2).max(60),
  owner: z.string().trim().min(1).max(60),
  next: z.string().trim().min(2).max(160),
});

export type Inquiry = z.input<typeof inquirySchema>;
export type Opportunity = {
  id: string;
  code: string;
  contacts: { at: number; owner: string; next: string }[];
};
export type Customer = { phone: string; name: string; opportunities: Opportunity[] };

export function recordInquiry(shop: Shop, piece: Piece, input: Inquiry) {
  if (piece.held || piece.sale) throw new Error("Elige una pieza disponible.");
  const parsed = inquirySchema.safeParse(input);
  if (!parsed.success) throw new Error("Revisa los datos de la consulta.");
  const { name, phone, owner, next } = parsed.data;
  const customers = shop.customers ??= [];
  let customer = customers.find(c => c.phone === phone);
  if (!customer) {
    customer = { name, phone, opportunities: [] };
    customers.push(customer);
  } else if (customer.name.toLowerCase() !== name.toLowerCase()) {
    throw new Error("Este teléfono ya tiene otro nombre. Revisa el contacto.");
  }
  let opportunity = customer.opportunities.find(o => o.code === piece.code);
  if (!opportunity) {
    opportunity = { code: piece.code, id: crypto.randomUUID(), contacts: [] };
    customer.opportunities.push(opportunity);
  }
  opportunity.contacts.unshift({ at: Date.now(), owner, next });
  return shop;
}

export function leadRows(shop: Shop) {
  const pieces = new Map(shop.pieces.map(p => [p.code, p]));
  return (shop.customers ?? []).flatMap(customer => customer.opportunities.flatMap(opportunity => {
    const piece = pieces.get(opportunity.code);
    if (!piece) return [];
    const state = piece.sale
      ? piece.sale.opportunityId === opportunity.id ? "Venta concretada" : "Pieza vendida"
      : piece.held ? "En pausa" : "Pendiente";
    return [{ customer, opportunity, piece, state, latest: opportunity.contacts[0] }];
  })).sort((a, b) => b.latest.at - a.latest.at);
}
