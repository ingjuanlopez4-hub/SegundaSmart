import { describe, expect, it } from "vitest";
import { newRequestKey } from "./request-key";
import { requestKey } from "./validation";

describe("clave de reintento", () => {
  it("usa randomUUID cuando el contexto es seguro", () => {
    expect(newRequestKey({ getRandomValues: crypto.getRandomValues.bind(crypto), randomUUID: () => "11111111-1111-4111-8111-111111111111" }))
      .toBe("11111111-1111-4111-8111-111111111111");
  });

  it("genera un UUID v4 válido sin randomUUID (HTTP en la red local)", () => {
    const keys = Array.from({ length: 200 }, () => newRequestKey({ getRandomValues: crypto.getRandomValues.bind(crypto) }));
    for (const key of keys) {
      expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(requestKey.safeParse(key).success).toBe(true);
    }
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("fuerza versión y variante aunque los bytes aleatorios sean extremos", () => {
    const filled = (value: number) => ({ getRandomValues: <T extends ArrayBufferView | null>(array: T) => { new Uint8Array(array!.buffer).fill(value); return array; } });
    expect(newRequestKey(filled(0xff))).toBe("ffffffff-ffff-4fff-bfff-ffffffffffff");
    expect(newRequestKey(filled(0))).toBe("00000000-0000-4000-8000-000000000000");
  });
});
