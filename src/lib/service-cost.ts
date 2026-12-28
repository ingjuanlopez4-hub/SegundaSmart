import { z } from "zod";
import { pesosToCents } from "./money";

// Compartido por el formulario y el servidor.
export const costFields = [
  ["monthly", "Mensualidad de SegundaSmart"], ["ai", "Inteligencia artificial"], ["messaging", "Mensajes de WhatsApp"], ["infrastructure", "Servidor y otros"],
] as const;
/** Vacío no equivale a cero: hay que declarar que algo no costó. */
const amount = z.string().trim().refine(value => { const cents = pesosToCents(value); return cents >= 0 && cents <= 100_000_000; }, "Escribe el importe en pesos. Usa 0 si no costó");
export const costInput = z.object({
  businessId: z.string().cuid(), month: z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/, "Elige un mes válido"),
  monthly: amount, ai: amount, messaging: amount, infrastructure: amount,
}).strict();
