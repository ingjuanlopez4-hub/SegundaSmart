import { describe, expect, it } from "vitest";
import { AMOUNTS_ATTRIBUTE, AMOUNTS_INIT_SCRIPT, AMOUNTS_STORAGE_KEY, amountsButtonLabel, applyAmountsHidden, parseAmountsHidden } from "./amount-privacy";

function fakeRoot() {
  const attributes = new Map<string, string>();
  return {
    attributes,
    element: {
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name),
      getAttribute: (name: string) => attributes.get(name) ?? null,
    } as unknown as HTMLElement,
  };
}

function runInit(stored: string | null | Error) {
  const root = fakeRoot();
  const localStorage = { getItem: (key: string) => { if (stored instanceof Error) throw stored; return key === AMOUNTS_STORAGE_KEY ? stored : null; } };
  new Function("localStorage", "document", AMOUNTS_INIT_SCRIPT)(localStorage, { documentElement: root.element });
  return root.attributes.get(AMOUNTS_ATTRIBUTE) ?? null;
}

describe("ocultar importes", () => {
  it("solo oculta con el valor guardado exacto; cualquier otro muestra los importes", () => {
    expect(parseAmountsHidden("ocultos")).toBe(true);
    for (const value of [null, undefined, "", "visibles", "OCULTOS", 1]) expect(parseAmountsHidden(value)).toBe(false);
  });
  it("el botón describe la acción que hará", () => {
    expect(amountsButtonLabel(false)).toBe("Ocultar importes");
    expect(amountsButtonLabel(true)).toBe("Mostrar importes");
  });
  it("aplica y retira el atributo del documento", () => {
    const root = fakeRoot();
    applyAmountsHidden(root.element, true);
    expect(root.attributes.get(AMOUNTS_ATTRIBUTE)).toBe("ocultos");
    applyAmountsHidden(root.element, false);
    expect(root.attributes.has(AMOUNTS_ATTRIBUTE)).toBe(false);
  });
  it("el script inicial oculta antes de pintar y no falla sin almacenamiento", () => {
    expect(runInit("ocultos")).toBe("ocultos");
    expect(runInit(null)).toBeNull();
    expect(runInit("otro")).toBeNull();
    expect(runInit(new Error("bloqueado"))).toBeNull();
  });
});
