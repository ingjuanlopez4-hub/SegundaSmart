import { z } from "zod";
import { pesosToCents } from "./money";

export const money = z.string().trim().min(1, "Escribe un importe").transform(pesosToCents).pipe(
  z.number().int().min(0, "El importe no puede ser negativo").max(100_000_000, "El importe es demasiado alto"),
);

/** Clave que el navegador genera una vez por envío; un reintento la repite. */
export const requestKey = z.string().uuid("Solicitud inválida. Recarga e intenta de nuevo.");

export const businessSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del negocio").max(100, "Usa como máximo 100 caracteres"),
  requestKey,
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre").max(80),
  businessName: z.string().trim().min(2, "Escribe el nombre del negocio").max(100),
  email: z.string().trim().toLowerCase().email("Escribe un correo válido").max(254),
  password: z.string().min(8, "Usa al menos 8 caracteres").max(128),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Escribe un correo válido"),
  password: z.string().min(1, "Escribe tu contraseña").max(128),
});

const optionalDefects = z.preprocess(
  (value) => typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().max(600, "Describe los defectos en menos de 600 caracteres").optional(),
);

// Casilla «Aún no sé el costo»: el navegador envía "on" solo si está marcada.
const costPendingFlag = z.preprocess((value) => value === "on" || value === "true" || value === true, z.boolean());
const optionalCost = z.preprocess((value) => typeof value === "string" && value.trim() === "" ? undefined : value ?? undefined, money.optional());
export const COST_REQUIRED = "Escribe el costo o marca «Aún no sé el costo»";
export const COST_CONFLICT = "Deja el costo vacío o desmarca «Aún no sé el costo»";

export const productSchema = z.object({
  name: z.string().trim().min(2, "Escribe el nombre del producto").max(120),
  category: z.string().trim().min(2, "Escribe una categoría").max(60),
  condition: z.enum(["Como nuevo", "Buen estado", "Con detalles"]),
  defects: optionalDefects,
  description: z.string().trim().min(10, "Agrega al menos 10 caracteres").max(1200),
  cost: optionalCost,
  costPending: costPendingFlag,
  price: money.pipe(z.number().positive("El precio debe ser mayor a cero")),
  suggestedPrice: z.union([z.literal(""), money]).optional(),
}).superRefine((product, context) => {
  if (product.costPending && product.cost !== undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["cost"], message: COST_CONFLICT });
  if (!product.costPending && product.cost === undefined) context.addIssue({ code: z.ZodIssueCode.custom, path: ["cost"], message: COST_REQUIRED });
  if (product.condition === "Con detalles" && !product.defects) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["defects"],
      message: "Describe los defectos visibles de la pieza",
    });
  }
// Con costo pendiente se guarda 0 y la bandera; nunca se usa como costo real.
}).transform((product) => ({ ...product, cost: product.costPending ? 0 : product.cost ?? 0 }));

/** Completar el costo de una pieza registrada sin él (vendida, apartada o disponible). */
export const costCompletion = z.object({ cost: money }).strict();

/** Sugerencia: sin costo (vacío o pendiente) solo se propone la descripción, sin precio. */
export const aiSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  condition: z.enum(["Como nuevo", "Buen estado", "Con detalles"]),
  cost: z.preprocess((value) => value === "" || value === null ? undefined : value, money.optional()),
});

export const PAYMENT_METHODS = ["Efectivo", "Transferencia"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];
export const paymentMethod = z.enum(PAYMENT_METHODS, { errorMap: () => ({ message: "Elige el medio de pago: efectivo o transferencia" }) });

export const saleSchema = z.object({
  sync: z.object({
    operationId: z.string().uuid(),
    businessId: z.string().cuid(),
    userId: z.string().cuid(),
  }).optional(),
  productId: z.string().cuid("Producto inválido"),
  amount: money.pipe(z.number().positive("El importe debe ser mayor a cero")),
  method: paymentMethod.optional(),
}).superRefine((sale, context) => {
  // Solo las ventas sin conexión guardadas antes de existir este dato pueden llegar sin medio.
  if (!sale.method && !sale.sync) context.addIssue({ code: z.ZodIssueCode.custom, path: ["method"], message: "Elige el medio de pago: efectivo o transferencia" });
});

export function firstZodError(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los datos enviados";
}

export const priceChange = z.object({
  productId: z.string().cuid(),
  previous: z.number().int().positive(),
  cost: z.number().int().nonnegative(),
  price: money.pipe(z.number().positive("Escribe un precio mayor que cero")),
}).strict().refine(input => input.previous !== input.price, "Escribe un precio diferente");

/** Versión de la pieza vista al abrir la edición (su updatedAt en ISO). */
export const productVersion = z.string().datetime({ message: "Recarga la pieza antes de guardar" });
