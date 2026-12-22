import { afterEach, expect, it, vi } from "vitest";
import { deliverSale, type QueuedSale } from "./sale-outbox";

const sale: QueuedSale = {
  productId: "pieza", reference: "A-01", amount: "350", method: "Efectivo",
  sync: { operationId: crypto.randomUUID(), userId: "usuario", businessId: "tienda" },
};

afterEach(() => vi.unstubAllGlobals());

it.each([{}, { id: true }, { id: "sync_" + "0".repeat(64) }])(
  "conserva la venta si el comprobante no corresponde a su operación (%j)",
  async body => {
    const open = vi.fn(() => { throw new Error("Intentó abrir la bandeja para borrar la venta"); });
    vi.stubGlobal("indexedDB", { open });
    vi.stubGlobal("fetch", async () => Response.json(body, { status: 201 }));
    await expect(deliverSale(sale)).rejects.toThrow("Sin comprobante");
    expect(open).not.toHaveBeenCalled();
  },
);

it.each([401, 403])("conserva el pendiente al rechazar la sesión con %i", async status => {
  const open = vi.fn();
  vi.stubGlobal("indexedDB", { open });
  vi.stubGlobal("fetch", async () => new Response(null, { status }));
  await expect(deliverSale(sale)).resolves.toBe("session");
  expect(open).not.toHaveBeenCalled();
});
