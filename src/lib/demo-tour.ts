import { z } from "zod";
import type { Piece, Shop } from "./demo";
import { recordInquiry } from "./demo-leads";
import { buildDraft, type Draft } from "./messaging/draft";
import { formatMoney } from "./money";
import { defaultAttributionDays, summarize, type Deal } from "./results-summary";

// Recorrido local: consulta, borrador, seguimiento, venta y resultado. Sin red.
export const contact = { name: "Eva Ejemplo", phone: "6620000101" };
export const questions = {
  disponible: "¿Sigue disponible?",
  descuento: "¿Me haces un descuento?",
  horario: "¿Cuál es su horario?",
} as const;
export type Question = keyof typeof questions;
type Entry = { own: boolean; body: string; at: number; label?: string };
export type Tour = {
  code: string;
  opportunityId: string;
  messages: Entry[];
  followUp?: { body: string; price: number; status: "programado" | "enviado" | "cancelado"; reason?: string };
};
export type TourChange = { type: "tour" } & (
  | { action: "ask"; code: string; question: Question }
  | { action: "reply"; body: string }
  | { action: "schedule"; body: string; consent: boolean }
  | { action: "advance" }
  | { action: "restart" }
);
const profile = { hours: "Lunes a sábado de 9 a 18 h", location: null, delivery: null, payments: null, layaway: null };
const text = z.string().trim().min(1, "Escribe un mensaje").max(1000, "Usa hasta 1000 caracteres");
const available = (piece?: Piece) => !!piece && !piece.sale && !piece.held;
export const tourPiece = (shop: Shop) => shop.pieces.find(p => p.code === shop.tour?.code);

/** El mismo asistente de la aplicación, con la pieza de la demo. */
export function tourDraft(shop: Shop): Draft | null {
  const piece = tourPiece(shop);
  const last = shop.tour?.messages.at(-1);
  if (!piece || !last || last.own) return null;
  const offered = { id: piece.code, name: piece.name, reference: piece.code, category: "Segunda mano", condition: "Usada", defects: null,
    description: piece.description, priceCents: piece.price, available: available(piece) };
  return buildDraft({ text: last.body, mentioned: [offered], open: [], inventory: [], profile });
}

export const followUpText = (piece: Piece) =>
  `¡Hola! ¿Te sigue interesando ${piece.name} (${piece.code})? Sigue disponible en ${formatMoney(piece.price)} MXN.`;

export function updateTour(shop: Shop, change: TourChange): Shop {
  if (change.action === "restart") return { ...shop, tour: undefined };
  const at = Date.now();
  if (change.action === "ask") {
    const piece = shop.pieces.find(p => p.code === change.code);
    if (!piece) throw new Error("Elige una pieza disponible.");
    const question = questions[z.enum(["disponible", "descuento", "horario"]).parse(change.question)];
    if (shop.tour && shop.tour.code !== piece.code) throw new Error("Reinicia el recorrido para elegir otra pieza.");
    if (!shop.tour) recordInquiry(shop, piece, { ...contact, owner: "Captura automática", next: "Responder consulta" });
    const tour = shop.tour ?? { code: piece.code, messages: [],
      opportunityId: shop.customers!.flatMap(c => c.phone.endsWith(contact.phone) ? c.opportunities : []).find(o => o.code === piece.code)!.id };
    const { followUp } = tour;
    return { ...shop, tour: { ...tour,
      messages: [...tour.messages, { own: false, at, body: `Hola, me interesa ${piece.name} (${piece.code}). ${question}` }],
      followUp: followUp?.status === "programado" ? { ...followUp, status: "cancelado", reason: "El cliente ya contestó." } : followUp } };
  }
  const { tour } = shop;
  const piece = tourPiece(shop);
  if (!tour || !piece) throw new Error("Empieza por recibir la consulta.");
  if (change.action === "advance") {
    const { followUp } = tour;
    if (followUp?.status !== "programado") throw new Error("No hay un seguimiento programado.");
    const reason = !available(piece) ? "La pieza ya no está disponible." : piece.price !== followUp.price ? "El precio cambió." : null;
    if (reason) return { ...shop, tour: { ...tour, followUp: { ...followUp, status: "cancelado", reason } } };
    return { ...shop, tour: { ...tour, followUp: { ...followUp, status: "enviado" },
      messages: [...tour.messages, { own: true, at, body: followUp.body, label: "Seguimiento · 4 horas después" }] } };
  }
  const body = text.safeParse(change.body);
  if (!body.success) throw new Error(body.error.issues[0].message);
  if (!available(piece)) throw new Error("La pieza ya no está disponible.");
  if (change.action === "reply") return { ...shop, tour: { ...tour, messages: [...tour.messages, { own: true, at, body: body.data }] } };
  if (!change.consent) throw new Error("Confirma el permiso de seguimiento.");
  if (tour.followUp && tour.followUp.status !== "cancelado") throw new Error("Ya hay un seguimiento en este recorrido.");
  return { ...shop, tour: { ...tour, followUp: { body: body.data, price: piece.price, status: "programado" } } };
}

/** Resultado de la venta del recorrido con las reglas de la pantalla Resultados. */
export function tourResult(shop: Shop) {
  const { tour } = shop;
  const piece = tourPiece(shop);
  const sale = piece?.sale;
  if (!tour || !piece || !sale) return null;
  const linked = sale.opportunityId === tour.opportunityId;
  const answered = tour.messages.filter(m => m.own && m.at <= sale.date && m.at >= sale.date - defaultAttributionDays * 86_400_000);
  const deal: Deal = { id: piece.code, reference: piece.code, name: piece.name, sold: sale.date, price: sale.amount, cost: piece.cost,
    opportunityId: linked ? tour.opportunityId : null, assistedAt: linked ? answered.at(-1)?.at ?? null : null,
    refunded: (piece.movements ?? []).reduce((sum, m) => sum - Math.min(0, m.amountCents), 0) };
  return { toContact: linked, ...summarize([deal]) };
}
