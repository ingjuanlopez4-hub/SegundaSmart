import { expect, it } from "vitest";
import { catalog, changeShop, example } from "./demo";
import { leadRows } from "./demo-leads";
import { followUpText, tourDraft, tourPiece, tourResult, type TourChange } from "./demo-tour";

type Step = TourChange extends infer T ? T extends unknown ? Omit<T, "type"> : never : never;
const run = (shop: ReturnType<typeof example>, ...steps: Step[]) =>
  steps.reduce((state, step) => changeShop(state, { type: "tour", ...step } as TourChange), shop);
const ask = { action: "ask", code: "#024", question: "disponible" } as const;
const sell = (shop: ReturnType<typeof example>, opportunityId?: string) =>
  changeShop(shop, { type: "sell", piece: tourPiece(shop)!, opportunityId, deal: { amount: "350", method: "Efectivo" } });

it("recorre consulta, borrador, seguimiento y venta asistida, y se puede repetir con otra pieza", () => {
  let shop = run(example(), ask);
  expect(leadRows(shop)).toMatchObject([{ customer: { name: "Eva Ejemplo" }, piece: { code: "#024" }, state: "Pendiente" }]);
  const draft = tourDraft(shop)!;
  expect(draft).toMatchObject({ handoff: null, pieces: [{ id: "#024", priceCents: 35000 }] });
  expect(JSON.stringify(draft)).not.toContain("15000");
  shop = run(shop, { action: "reply", body: draft.text! });
  expect(tourDraft(shop)).toBeNull();
  shop = run(shop, { action: "schedule", body: followUpText(tourPiece(shop)!), consent: true }, { action: "advance" });
  expect(shop.tour).toMatchObject({ followUp: { status: "enviado" } });
  expect(shop.tour!.messages).toHaveLength(3);
  expect(() => run(shop, { action: "advance" })).toThrow("No hay");
  expect(tourResult(shop)).toBeNull();
  shop = sell(shop, shop.tour!.opportunityId);
  expect(tourResult(shop)).toMatchObject({ toContact: true, assisted: { count: 1, total: 35000, margin: 20000, pending: 0 } });
  expect(catalog(shop).map(p => p.code)).not.toContain("#024");
  shop = run(shop, { action: "restart" }, { ...ask, code: "#023" });
  expect(leadRows(shop)).toHaveLength(2);
  expect(shop.tour!.messages).toHaveLength(1);
});

it("transfiere descuentos, contesta el horario y cancela el seguimiento si algo cambia", () => {
  expect(tourDraft(run(example(), { ...ask, question: "descuento" }))).toMatchObject({ text: null, handoff: expect.stringContaining("descuento") });
  expect(tourDraft(run(example(), { ...ask, question: "horario" }))).toMatchObject({ text: expect.stringContaining("9 a 18"), unread: [] });
  const scheduled = () => run(example(), ask, { action: "reply", body: "Sí" }, { action: "schedule", body: "¿Te interesa?", consent: true });
  expect(run(scheduled(), ask).tour?.followUp).toMatchObject({ status: "cancelado", reason: expect.stringContaining("contestó") });
  const cheaper = scheduled();
  tourPiece(cheaper)!.price = 30000;
  expect(run(cheaper, { action: "advance" }).tour).toMatchObject({ followUp: { status: "cancelado" }, messages: { length: 2 } });
  const sold = sell(scheduled());
  expect(run(sold, { action: "advance" }).tour?.followUp?.status).toBe("cancelado");
  expect(tourResult(sold)).toMatchObject({ toContact: false, assisted: { count: 0 } });
});

it("rechaza pasos fuera de orden, piezas no disponibles y falta de permiso", () => {
  expect(() => run(example(), { action: "reply", body: "Hola" })).toThrow("Empieza");
  expect(() => run(example(), { ...ask, code: "#021" })).toThrow("disponible");
  const shop = run(example(), ask);
  expect(() => run(shop, { ...ask, code: "#023" })).toThrow("Reinicia");
  expect(() => run(shop, { action: "reply", body: " " })).toThrow("Escribe");
  expect(() => run(shop, { action: "schedule", body: "Hola", consent: false })).toThrow("permiso");
});
