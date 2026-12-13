import { describe, expect, it } from "vitest";
import { COST_CONFLICT, COST_REQUIRED, costCompletion, productSchema, registerSchema, saleSchema } from "./validation";

describe("validaciones de dominio", () => {
  it("convierte importes decimales a centavos sin errores de punto flotante", () => {
    const result = saleSchema.parse({ productId: "cm12345678901234567890123", amount: "199.99", method: "Efectivo" });
    expect(result.amount).toBe(19_999);
  });

  it("rechaza importes con más de dos decimales", () => {
    expect(() => saleSchema.parse({ productId: "cm12345678901234567890123", amount: "10.999", method: "Efectivo" })).toThrow();
  });

  it("exige contraseña segura y correo válido", () => {
    expect(registerSchema.safeParse({ name: "Ana", businessName: "Reuso", email: "mal", password: "123" }).success).toBe(false);
  });

  it("valida campos del producto en el servidor", () => {
    const parsed = productSchema.safeParse({ name: "X", category: "Ropa", condition: "Buen estado", description: "corta", cost: "20", price: "0", suggestedPrice: "" });
    expect(parsed.success).toBe(false);
  });

  it("exige defectos cuando la condición indica detalles", () => {
    const base = { name: "Silla", category: "Hogar", condition: "Con detalles", description: "Silla de madera usada", cost: "100", price: "180", suggestedPrice: "" };
    expect(productSchema.safeParse({ ...base, defects: "" }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, defects: "Rayón visible en una pata" }).success).toBe(true);
    expect(productSchema.safeParse({ ...base, condition: "Buen estado", defects: "" }).success).toBe(true);
  });

  describe("costo pendiente", () => {
    const base = { name: "Silla", category: "Hogar", condition: "Buen estado", description: "Silla de madera usada", price: "180", suggestedPrice: "" };
    const message = (input: object) => { const result = productSchema.safeParse(input); return result.success ? null : result.error.issues.map(issue => `${issue.path[0]}: ${issue.message}`); };

    it("con costo conocido conserva el importe y no marca pendiente", () => {
      expect(productSchema.parse({ ...base, cost: "100" })).toMatchObject({ cost: 10_000, costPending: false });
      expect(productSchema.parse({ ...base, cost: "0" })).toMatchObject({ cost: 0, costPending: false });
    });
    it("sin costo y con la casilla marcada guarda 0 y la bandera", () => {
      expect(productSchema.parse({ ...base, cost: "", costPending: "on" })).toMatchObject({ cost: 0, costPending: true });
      expect(productSchema.parse({ ...base, costPending: "on" })).toMatchObject({ cost: 0, costPending: true });
    });
    it("exige el costo o la casilla, y rechaza ambos a la vez", () => {
      expect(message({ ...base, cost: "" })).toEqual([`cost: ${COST_REQUIRED}`]);
      expect(message({ ...base, cost: "   " })).toEqual([`cost: ${COST_REQUIRED}`]);
      expect(message({ ...base })).toEqual([`cost: ${COST_REQUIRED}`]);
      expect(message({ ...base, cost: "100", costPending: "on" })).toEqual([`cost: ${COST_CONFLICT}`]);
      expect(message({ ...base, cost: "-1", costPending: "" })?.[0]).toMatch(/^cost:/);
    });
    it("solo la casilla marcada cuenta como pendiente", () => {
      for (const flag of ["", "off", "false", "1", null]) expect(message({ ...base, cost: "", costPending: flag })).toEqual([`cost: ${COST_REQUIRED}`]);
    });
    it("completar el costo exige un importe válido y nada más", () => {
      expect(costCompletion.parse({ cost: "150.50" })).toEqual({ cost: 15_050 });
      expect(costCompletion.safeParse({ cost: "" }).success).toBe(false);
      expect(costCompletion.safeParse({ cost: "10.001" }).success).toBe(false);
      expect(costCompletion.safeParse({ cost: "10", extra: 1 }).success).toBe(false);
    });
  });
});
