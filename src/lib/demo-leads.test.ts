import { expect, it } from "vitest";
import { catalog, changeShop, example, type Shop } from "./demo";
import { leadRows, mexicoPhone } from "./demo-leads";

function ask(shop: Shop, index = 0, phone = "662 000 0000", name = "Luz") {
  return changeShop(shop, { type: "inquiry", piece: shop.pieces[index],
    input: { phone, name, owner: "Mostrador", next: "Confirmar talla" } });
}
const deal = { amount: "320", method: "Efectivo" } as const;

it("agrupa consultas por teléfono y pieza únicamente en la tienda actual", () => {
  const a = example(), b = example();
  ask(a);
  ask(a, 0, "+52 (662) 000-0000");
  ask(a, 1, "526620000000");
  ask(b, 0, "6620000000", "Sol");
  expect(a.customers).toHaveLength(1);
  expect(a.customers![0].opportunities).toHaveLength(2);
  expect(a.customers![0].opportunities[0].contacts).toHaveLength(2);
  expect(leadRows(b)).toHaveLength(1);
  expect(JSON.stringify(catalog(a))).not.toMatch(/Luz|6620000000|Confirmar talla/);
  expect(() => ask(a, 0, "6620000000", "Otra persona")).toThrow();
});

it("valida la atribución y cierra solo las consultas de la pieza vendida", () => {
  const shop = example();
  ask(shop);
  ask(shop, 1);
  ask(shop, 0, "6620000001", "Sol");
  const opportunityId = shop.customers![0].opportunities[0].id;
  expect(() => changeShop(shop, { type: "sell", piece: shop.pieces[1], opportunityId, deal })).toThrow();
  changeShop(shop, { type: "sell", piece: shop.pieces[0], opportunityId, deal });
  expect(leadRows(shop).map(r => r.state).sort()).toEqual(["Pendiente", "Pieza vendida", "Venta concretada"]);
  expect(() => ask(shop)).toThrow();
  expect(catalog(shop)).toHaveLength(1);
});

it("rechaza teléfonos inválidos y piezas no disponibles sin crear contactos", () => {
  const shop = example();
  for (const value of ["+1 6620000000", "123", "662abc0000000", ""]) {
    expect(mexicoPhone(value)).toBe("");
    expect(() => ask(shop, 0, value)).toThrow();
  }
  expect(() => ask(shop, 2)).toThrow();
  expect(() => ask(shop, 3)).toThrow();
  expect(shop.customers).toBeUndefined();
});
