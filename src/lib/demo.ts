import { initialChat, updateChat, type Chat, type ChatChange } from "./demo-chat";
import { updateTour, type Tour, type TourChange } from "./demo-tour";
import { recordInquiry, type Customer, type Inquiry } from "./demo-leads";
import {
  calculateReservation,
  operationSchema,
  type Operation,
  type Reservation,
  type Entry,
} from "./reservation";
import { z } from "zod";
import { pesosToCents } from "./money";
import { costCompletion, COST_CONFLICT, COST_REQUIRED } from "./validation";
import { todayRange } from "./report-day";

const money = z
  .string()
  .transform(pesosToCents)
  .pipe(z.number().int().min(0).max(100_000_000));
const price = money.pipe(z.number().positive());
export const draftSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1200),
  size: z.string().trim().max(20),
  batch: z.string().trim().max(60),
  price,
  cost: z.union([z.literal("").transform(() => null), money]),
  photo: z
    .string()
    .regex(/^(data:image\/(png|jpeg|webp);base64,|\/demo\/\w+\.webp$)/),
});
/** Misma regla que la app real: costo escrito o casilla «Aún no sé el costo», no ambos. */
export function demoCostProblem(cost: string, pending: boolean): string | null {
  if (pending && cost.trim() !== "") return COST_CONFLICT;
  if (!pending && cost.trim() === "") return COST_REQUIRED;
  return null;
}
export const dealSchema = z.object({
  amount: price,
  method: z.enum(["Efectivo", "Transferencia"]),
});
type Deal = z.output<typeof dealSchema> & { date: number; opportunityId?: string };
export type Piece = z.output<typeof draftSchema> & {
  code: string;
  held: boolean;
  reservation?: Reservation;
  entries?: Entry[];
  revision: number;
  sale?: Deal;
  movements?: Entry[];
};
export type Shop = { tour?: Tour; chat?: Chat; session: string; pieces: Piece[]; customers?: Customer[] };

export function example(empty = false): Shop {
  const item = (
    code: string,
    name: string,
    photo: string,
    size: string,
    price: number,
    cost: number | null,
    description: string,
  ): Piece => ({
    code,
    name,
    photo: "/demo/" + photo + ".webp",
    size,
    price,
    cost,
    description,
    batch: "Paca 1",
    held: false,
    revision: 0,
  });
  return {
    session: crypto.randomUUID(),
    pieces: empty
      ? []
      : [
          item(
            "#024",
            "Chamarra de mezclilla",
            "chamarra",
            "M",
            35000,
            15000,
            "Mezclilla azul claro con bolsillos al frente.",
          ),
          item(
            "#023",
            "Bolsa negra",
            "bolsa",
            "Única",
            28000,
            null,
            "Bolsa acolchada con cadena dorada.",
          ),
          {
            ...item(
              "#022",
              "Jeans clásicos",
              "jeans",
              "30",
              25000,
              9000,
              "Corte recto en mezclilla azul.",
            ),
            held: true,
            reservation: {
              holder: "Cliente de ejemplo",
              version: crypto.randomUUID(),
              paidCents: 0,
            },
          },
          {
            ...item(
              "#021",
              "Chamarra negra",
              "cuero",
              "S",
              45000,
              21000,
              "Cierre diagonal y solapas anchas.",
            ),
            sale: { amount: 42000, method: "Efectivo", date: Date.now() },
          },
        ],
  };
}
export function status(p: Piece) {
  return p.sale ? "Vendida" : p.held ? "Apartada" : "Disponible";
}
export function catalog(shop: Shop) {
  return shop.pieces
    .filter((p) => status(p) === "Disponible")
    .map(({ name, description, photo, size, price, code }) => ({
      name,
      description,
      photo,
      size,
      price,
      code,
    }));
}
/** Ventas del día en Hermosillo, igual que el panel «Hoy» de la app. */
export function totals(pieces: Piece[], now = new Date()) {
  const { start, end, label } = todayRange(now);
  let count = 0,
    revenue = 0,
    profit = 0,
    pending = 0;
  for (const { sale, cost } of pieces) {
    if (!sale || sale.date < start || sale.date >= end) continue;
    count++;
    revenue += sale.amount;
    if (cost === null) pending++;
    else profit += sale.amount - cost;
  }
  return { label, count, revenue, profit, pending, incomplete: pending > 0 };
}
export const movementSchema = dealSchema.extend({
  kind: z.enum(["payment", "refund"]),
});

// Un apartado cancelado se compensa con su devolución. Un reembolso de venta
// reduce lo recibido, pero no vuelve a poner la venta en cobros pendientes.
export function demoBalance(piece: Piece) {
  const deposits = (piece.entries ?? []).reduce((sum, e) => sum + e.amountCents, 0);
  let net = deposits, paid = deposits;
  for (const movement of piece.movements ?? []) {
    net += movement.amountCents;
    paid += Math.max(0, movement.amountCents);
  }
  return { net, due: piece.sale ? Math.max(0, piece.sale.amount - paid) : 0 };
}

export type Change =
  | ChatChange
  | TourChange
  | { type: "cost"; piece: Piece; cost: string }
  | { type: "movement"; piece: Piece; movement: z.input<typeof movementSchema> }
  | { type: "inquiry"; piece: Piece; input: Inquiry }
  | { type: "sell"; piece: Piece; opportunityId?: string; deal: z.input<typeof dealSchema> }
  | { type: "reserve"; piece: Piece; operation: Operation }
  | { type: "save"; piece?: Piece; draft: z.input<typeof draftSchema> };
export function changeShop(shop: Shop, change: Change): Shop {
  if (change.type === "message") return { ...shop, chat: updateChat(shop.chat ?? initialChat(), change) };
  if (change.type === "tour") return updateTour(shop, change);
  const current = shop.pieces.find((p) => p.code === change.piece?.code);
  if (
    change.piece &&
    (!current || current.revision !== change.piece.revision ||
      (current.sale && change.type !== "cost" && change.type !== "movement"))
  ) {
    throw new Error("La pieza cambió o ya se vendió. Revisa el inventario.");
  }
  if (change.type === "save") {
    const data = draftSchema.parse(change.draft);
    if (!current) {
      const code =
        "#" +
        String(
          Math.max(24, ...shop.pieces.map((p) => Number(p.code.slice(1)))) + 1,
        ).padStart(3, "0");
      return {
        ...shop,
        pieces: [{ ...data, code, held: false, revision: 0 }, ...shop.pieces],
      };
    }
    if (current.held) throw new Error("No se puede editar una pieza apartada.");
    Object.assign(current, data);
  } else if (!current) throw new Error("Pieza no disponible.");
  else if (change.type === "inquiry") return recordInquiry(shop, current, change.input);
  else if (change.type === "cost") {
    if (current.cost !== null) throw new Error("El costo ya está registrado.");
    current.cost = costCompletion.parse({ cost: change.cost }).cost;
  } else if (change.type === "movement") {
    if (!current.sale) throw new Error("La pieza aún no se ha vendido.");
    const { amount, method, kind } = movementSchema.parse(change.movement);
    const { net } = demoBalance(current);
    const amountCents = kind === "payment" ? amount : -amount;
    if (net + amountCents < 0 || net + amountCents > current.sale.amount)
      throw new Error("Revisa el importe y el saldo disponible.");
    current.movements = [
      { action: kind, method, amountCents, createdAt: Date.now() },
      ...(current.movements ?? []),
    ];
  } else if (change.type === "reserve") {
    const op = operationSchema.parse(change.operation);
    const result = calculateReservation(
      current.price,
      current.reservation ?? null,
      op,
    );
    current.held = !!result.next;
    current.reservation = result.next ?? undefined;
    current.entries = [
      {
        action: op.action,
        amountCents: result.amountCents,
        method: result.method,
        createdAt: Date.now(),
      },
      ...(current.entries ?? []),
    ];
    if (result.settled && op.action === "pay")
      current.sale = {
        amount: current.price,
        method: op.method,
        date: Date.now(),
      };
  } else {
    if (current.held) throw new Error("Libera el apartado antes de vender.");
    const { opportunityId } = change;
    if (opportunityId !== undefined && !shop.customers?.some(customer =>
      customer.opportunities.some(o => o.id === opportunityId && o.code === current.code)
    )) throw new Error("La consulta no corresponde a esta pieza.");
    current.sale = { ...dealSchema.parse(change.deal), date: Date.now(), opportunityId };
  }
  current.revision++;
  return shop;
}

// El dinero entra al registrar el movimiento, incluso si la venta es de otro día.
export function dailyReceipts(pieces: Piece[], now = new Date()) {
  const { start, end } = todayRange(now);
  let received = 0;
  let returned = 0;
  const rows = [];
  for (const { code, name, entries, movements } of pieces) {
    for (const entry of [...(entries ?? []), ...(movements ?? [])]) {
      const time = Number(entry.createdAt);
      const { amountCents, method, action } = entry;
      if (!amountCents || time < start || time >= end) continue;
      if (amountCents > 0) received += amountCents;
      else returned -= amountCents;
      const label = action === "open" ? "Anticipo"
        : action === "pay" ? "Abono"
        : action === "cancel" ? "Devolución"
        : action === "refund" ? "Reembolso" : "Cobro";
      rows.push({ code, name, time, label, amountCents, method });
    }
  }
  rows.sort((a, b) => b.time - a.time);
  return { received, returned, net: received - returned, rows };
}
