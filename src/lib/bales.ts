import { z } from "zod";
import { money, paymentMethod } from "./validation";

const positive = money.refine(value => value > 0, "El importe debe ser positivo");
export const baleAction = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    name: z.string().trim().min(2, "Escribe un nombre para la paca").max(80),
    quantity: z.string().regex(/^[1-9]\d{0,4}$/, "Revisa la cantidad de piezas").transform(Number),
    investment: positive,
  }),
  z.object({
    action: z.literal("assign"),
    baleId: z.string().cuid(),
    productId: z.string().cuid(),
    cost: z.number().int().nonnegative(),
  }),
  z.object({
    action: z.literal("movement"),
    id: z.string().uuid(),
    productId: z.string().cuid(),
    kind: z.enum(["payment", "refund"]),
    amount: positive,
    balance: z.number().int().nonnegative(),
    // Obligatorio en cobros de ventas directas; los movimientos de paca aún no lo guardan.
    method: paymentMethod.optional(),
  }),
]);

type Lot = { quantity: number; investment: number };
type Amount = { amountCents: number };
export type LotItem = {
  product: {
    costCents: number;
    sale: Amount | null;
    reservation: { paidCents: number } | null;
    entries: Amount[];
  };
  movements: Amount[];
};

// Distribuir los centavos sobrantes sin perder dinero al redondear el promedio.
export function pieceCost(lot: Lot, index: number) {
  return Math.floor(lot.investment / lot.quantity) + Number(index < lot.investment % lot.quantity);
}

export function collected(item: Pick<LotItem, "movements"> & { product: { entries: Amount[] } }) {
  return [...item.product.entries, ...item.movements].reduce((sum, entry) => sum + entry.amountCents, 0);
}

export function report(lot: Lot & { items: LotItem[] }) {
  let sold = 0, held = 0, sales = 0, cost = 0, cash = 0, due = 0;
  for (const item of lot.items) {
    const { sale, reservation, costCents } = item.product;
    const received = collected(item);
    cash += received;
    if (reservation) held++;
    if (sale) {
      sold++;
      sales += sale.amountCents;
      cost += costCents;
      due += sale.amountCents - received;
    }
  }
  return {
    sold, held, sales, cost, cash, due,
    average: Math.round(lot.investment / lot.quantity),
    available: lot.items.length - sold - held,
    unlisted: lot.quantity - lot.items.length,
    remaining: lot.quantity - sold,
    stockCost: lot.investment - cost,
    gross: sales - cost,
    recovery: cash - lot.investment,
  };
}
