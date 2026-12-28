import { z } from "zod";
import { pesosToCents } from "./money";
import { customerPhone } from "./customer-phone";
import { requestKey } from "./validation";

export const stages = ["Nueva", "Contactada", "Interesada", "En negociación", "Seguimiento pendiente", "Perdida", "Cancelada"] as const;
export const channels = ["Mostrador", "WhatsApp", "Facebook", "Teléfono", "Otro"] as const;
const common = { requestKey, businessId: z.string().cuid() };
const note = z.string().trim().min(2, "Escribe al menos dos caracteres").max(160);
export const purposes = ["Seguimiento", "Promociones"] as const;
const category = z.string().trim().min(2, "Escribe la categoría").max(60)
  .regex(/\p{L}/u, "Escribe la categoría");
// Se conserva como texto: el servidor repite esta validación y convierte a centavos.
const budget = z.string().trim().refine(value => {
  const cents = pesosToCents(value);
  return value === "" || (cents > 0 && cents <= 100_000_000);
}, "Escribe un presupuesto mayor que cero, con hasta dos decimales");
export const maxInterests = 10;
export const crmInput = z.discriminatedUnion("action", [
  z.object({ ...common, action: z.literal("consent"), customerId: z.string().cuid(),
    purpose: z.enum(purposes), granted: z.boolean(), source: z.enum(channels),
    previousId: z.number().int().positive().max(2147483647).nullable() }).strict(),
  z.object({ ...common, action: z.literal("interest"), customerId: z.string().cuid(),
    category, detail: z.string().trim().max(160), budget }).strict(),
  z.object({ ...common, action: z.literal("removeInterest"), customerId: z.string().cuid(), category }).strict(),
  z.object({ ...common, action: z.literal("create"), productId: z.string().cuid("Elige una pieza"),
    name: z.string().trim().min(2, "Escribe el nombre").max(60),
    phone: z.string().max(30).transform(customerPhone).pipe(z.string().min(1, "Usa 10 dígitos para México o + y el código de país para otros números")),
    origin: z.enum(channels), note }).strict(),
  z.object({ ...common, action: z.literal("update"), id: z.string().cuid(),
    version: z.string().datetime(), status: z.enum(stages), note,
    dueOn: z.string().date("Elige una fecha válida").optional() }).strict(),
  z.object({ ...common, action: z.literal("linkReservation"), id: z.string().cuid(), version: z.string().uuid() }).strict(),
  z.object({ ...common, action: z.literal("link"), id: z.string().cuid(), saleId: z.string().min(1).max(128) }).strict(),
]).superRefine((input, context) => {
  if (input.action !== "update") return;
  if (input.status === "Seguimiento pendiente" ? !input.dueOn : input.dueOn !== undefined)
    context.addIssue({ code: "custom", path: ["dueOn"], message: input.dueOn
      ? "La fecha solo aplica a un seguimiento pendiente" : "Elige la fecha del seguimiento" });
});
/** Plazo máximo para programar un seguimiento. */
export const maxFollowUpDays = 365;

export function closed(status: string) {
  return ["Perdida", "Cancelada", "Ganada"].includes(status);
}
