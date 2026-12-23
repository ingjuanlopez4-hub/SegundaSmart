import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

const session = vi.hoisted(() => ({ businessId: "" }));
const photos = vi.hoisted(() => ({ stored: 0, removed: 0, ready: undefined as (() => Promise<void>) | undefined }));
vi.mock("@/lib/auth", () => ({ requireApiUser: async () => session.businessId ? { businessId: session.businessId } : null }));
vi.mock("@/lib/photo-storage", () => ({ storeProductPhoto: async () => {
  await photos.ready?.();
  photos.stored += 1;
  return { url: `/uploads/test/${photos.stored}.png`, remove: async () => { photos.removed += 1; } };
} }));
vi.mock("@/lib/db", async () => {
  const { PrismaClient } = await import("@prisma/client");
  return { db: new PrismaClient() };
});

import { db } from "@/lib/db";
import { POST } from "./route";

let png: Buffer;
let first: string;
let second: string;

function save(key: string, overrides: Record<string, string> = {}) {
  const form = new FormData();
  for (const [name, value] of Object.entries({
    name: "Lámpara", category: "Hogar", condition: "Buen estado", defects: "", description: "Lámpara de mesa usada",
    cost: "100", price: "180", requestKey: key, ...overrides,
  })) form.set(name, value);
  form.set("photo", new File([new Uint8Array(png)], "foto.png", { type: "image/png" }));
  return POST(new Request("http://localhost/api/productos", { method: "POST", body: form }));
}

beforeEach(async () => {
  png ??= await sharp({ create: { width: 3, height: 2, channels: 3, background: "#369" } }).png().toBuffer();
  photos.ready = undefined;
  photos.stored = 0; photos.removed = 0;
  await db.sale.deleteMany();
  await db.product.deleteMany();
  await db.bale.deleteMany();
  await db.business.deleteMany();
  first = (await db.business.create({ data: { name: "Uno", slug: `uno-${crypto.randomUUID()}` } })).id;
  second = (await db.business.create({ data: { name: "Dos", slug: `dos-${crypto.randomUUID()}` } })).id;
  session.businessId = first;
});
afterAll(() => db.$disconnect());

describe("alta única con SQLite", () => {
  it("un reintento con la misma clave devuelve la misma pieza y no guarda otra foto", async () => {
    const key = crypto.randomUUID();
    const created = await save(key);
    expect(created.status).toBe(201);
    const { id } = await created.json() as { id: string };
    const retry = await save(key);
    expect(retry.status).toBe(200);
    expect(await retry.json()).toEqual({ id, repeated: true });
    expect(await db.product.count()).toBe(1);
    expect(photos.stored).toBe(1);
  });

  it("tres envíos simultáneos con la misma clave crean una sola pieza y descartan la foto sobrante", async () => {
    const key = crypto.randomUUID();
    const responses = await Promise.all([save(key), save(key), save(key)]);
    const bodies = await Promise.all(responses.map(response => response.json() as Promise<{ id: string }>));
    expect(responses.map(response => response.status).sort()).toEqual([200, 200, 201]);
    expect(new Set(bodies.map(body => body.id)).size).toBe(1);
    expect(await db.product.count()).toBe(1);
    expect(await db.productRequest.count()).toBe(1);
    expect(photos.stored - photos.removed).toBe(1);
  });

  it("la clave reutilizada con otros datos no crea ni modifica piezas", async () => {
    const key = crypto.randomUUID();
    const { id } = await (await save(key)).json() as { id: string };
    const reused = await save(key, { name: "Otra lámpara", price: "250" });
    expect(reused.status).toBe(409);
    expect(await db.product.count()).toBe(1);
    expect((await db.product.findUniqueOrThrow({ where: { id } })).priceCents).toBe(18_000);
  });

  it("claves nuevas crean piezas distintas aunque los datos coincidan", async () => {
    expect((await save(crypto.randomUUID())).status).toBe(201);
    expect((await save(crypto.randomUUID())).status).toBe(201);
    expect(await db.product.count()).toBe(2);
  });

  it("la misma clave en otro negocio no revela ni reutiliza la pieza ajena", async () => {
    const key = crypto.randomUUID();
    const { id } = await (await save(key)).json() as { id: string };
    session.businessId = second;
    const other = await save(key);
    expect(other.status).toBe(201);
    const body = await other.json() as { id: string };
    expect(body.id).not.toBe(id);
    expect((await db.product.findUniqueOrThrow({ where: { id: body.id } })).businessId).toBe(second);
  });

  it("si la clave no se puede guardar, la pieza se revierte y la foto se elimina", async () => {
    const key = crypto.randomUUID();
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // Falla real de SQLite al insertar la clave, después de crear la pieza en la misma transacción.
    await db.$executeRawUnsafe(`CREATE TRIGGER fallo_clave BEFORE INSERT ON ProductRequest WHEN NEW.requestKey = '${key}' BEGIN SELECT RAISE(ABORT, 'fallo forzado'); END`);
    try {
      expect((await save(key)).status).toBe(500);
      expect(await db.product.count()).toBe(0);
      expect(photos.removed).toBe(1);
    } finally {
      await db.$executeRawUnsafe("DROP TRIGGER IF EXISTS fallo_clave");
      log.mockRestore();
    }
    expect((await save(key)).status).toBe(201);
    expect(await db.product.count()).toBe(1);
  });

  it.each([true, false])("última posición de paca con dos altas simultáneas (misma clave: %s)", async sameKey => {
    const { id: baleId } = await db.bale.create({
      data: { businessId: first, name: "Única", quantity: 1, investment: 12_345 },
    });
    const key = crypto.randomUUID();
    const keys = [key, sameKey ? key : crypto.randomUUID()];
    // Ambas solicitudes deben superar la consulta inicial antes de guardar la primera pieza.
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let arrived = 0;
    photos.ready = async () => {
      if (++arrived === 2) release();
      await gate;
    };
    const submit = () => Promise.all(keys.map(k => save(k, { baleId })));
    const responses = await submit();
    const winner = responses.findIndex(response => response.status === 201);
    expect(winner).toBeGreaterThanOrEqual(0);
    const { id } = await responses[winner].json();
    const retries = await submit();
    expect(retries[winner].status).toBe(200);
    expect(await retries[winner].json()).toEqual({ id, repeated: true });
    for (const response of [responses[1 - winner], retries[1 - winner]]) {
      expect(response.status).toBe(sameKey ? 200 : 409);
      expect(await response.json()).toEqual(sameKey
        ? { id, repeated: true }
        : { error: "Paca completa o no disponible. Elige otra paca." });
    }
    expect(await db.product.findMany({ include: { baleItem: true, request: true } })).toMatchObject([{
      id, costCents: 12_345, costPending: false, baleItem: { baleId, position: 0 }, request: { requestKey: keys[winner] },
    }]);
    expect(photos.stored - photos.removed).toBe(1);
  });

  it("una paca llena no consume la clave: el reintento con otra paca sí guarda", async () => {
    const full = await db.bale.create({ data: { businessId: first, name: "Llena", quantity: 1, investment: 10_000 } });
    expect((await save(crypto.randomUUID(), { baleId: full.id })).status).toBe(201);
    const key = crypto.randomUUID();
    expect((await save(key, { baleId: full.id })).status).toBe(409);
    expect(await db.productRequest.findUnique({ where: { businessId_requestKey: { businessId: first, requestKey: key } } })).toBeNull();
    expect((await save(key)).status).toBe(201);
  });
});
