import { z } from "zod";
import { pesosToCents } from "./money";

const amount = z
  .string()
  .transform(pesosToCents)
  .pipe(z.number().int().min(0).max(100_000_000));
const method = z.enum(["Efectivo", "Transferencia"]);
const base = z.object({ id: z.string().uuid() });
export const operationSchema = z.discriminatedUnion("action", [
  base
    .extend({
      action: z.literal("open"),
      holder: z.string().trim().min(1).max(60),
      amount,
      method,
    })
    .strict(),
  base
    .extend({
      action: z.literal("pay"),
      version: z.string().uuid(),
      amount: amount.pipe(z.number().positive()),
      method,
    })
    .strict(),
  base
    .extend({
      action: z.literal("cancel"),
      version: z.string().uuid(),
      refunded: z.boolean(),
    })
    .strict(),
]);
export type Operation = z.input<typeof operationSchema>;
export type Reservation = {
  holder: string;
  paidCents: number;
  version: string;
};
export type Entry = {
  action: string;
  amountCents: number;
  method: string | null;
  createdAt: Date | number;
};
export class ReservationConflict extends Error {}
export function calculateReservation(
  price: number,
  current: Reservation | null,
  op: z.output<typeof operationSchema>,
) {
  if (
    op.action === "open"
      ? current !== null
      : !current || op.version !== current.version
  )
    throw new ReservationConflict(
      "El apartado cambió. Actualiza el inventario antes de continuar.",
    );
  const paid = current?.paidCents ?? 0;
  if (op.action === "cancel") {
    if (paid && !op.refunded)
      throw new ReservationConflict(
        "Confirma que devolviste todos los abonos.",
      );
    return { next: null, settled: false, amountCents: -paid, method: null };
  }
  const total = paid + op.amount;
  if (total > price || (op.action === "open" && total === price))
    throw new ReservationConflict(
      "Revisa el importe. Para pagar todo de una vez usa Registrar venta.",
    );
  const next =
    total === price
      ? null
      : {
          version: op.id,
          holder: op.action === "open" ? op.holder : current!.holder,
          paidCents: total,
        };
  return {
    next,
    settled: !next,
    amountCents: op.amount,
    method: op.amount ? op.method : null,
  };
}
