import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { describe, expect, it } from "vitest";
import {
  THEME_COLORS,
  THEME_INIT_SCRIPT,
  THEME_STORAGE_KEY,
  applyThemePreference,
  nextThemePreference,
  parseThemePreference,
  resolveTheme,
  themeButtonLabel,
} from "./theme";

const css = readFileSync(path.join(__dirname, "../app/globals.css"), "utf8");
const demoCss = readFileSync(path.join(__dirname, "../app/demo/demo.css"), "utf8");

function declarations(block: string) {
  return Object.fromEntries([...block.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}
function blockAfter(selector: string) {
  const start = css.indexOf(selector);
  expect(start, selector).toBeGreaterThanOrEqual(0);
  const open = css.indexOf("{", start);
  return css.slice(open + 1, css.indexOf("}", open));
}

describe("preferencia de tema", () => {
  it("acepta solo valores conocidos y usa el sistema como respaldo", () => {
    expect(parseThemePreference("oscuro")).toBe("oscuro");
    expect(parseThemePreference("claro")).toBe("claro");
    expect(parseThemePreference("dark")).toBe("sistema");
    expect(parseThemePreference(null)).toBe("sistema");
    expect(parseThemePreference(42)).toBe("sistema");
  });

  it("recorre automático → claro → oscuro → automático", () => {
    expect(nextThemePreference("sistema")).toBe("claro");
    expect(nextThemePreference("claro")).toBe("oscuro");
    expect(nextThemePreference("oscuro")).toBe("sistema");
  });

  it("resuelve el modo automático con la preferencia del dispositivo", () => {
    expect(resolveTheme("sistema", true)).toBe("oscuro");
    expect(resolveTheme("sistema", false)).toBe("claro");
    expect(resolveTheme("claro", true)).toBe("claro");
    expect(resolveTheme("oscuro", false)).toBe("oscuro");
  });

  it("describe el estado y la siguiente acción para lectores de pantalla", () => {
    expect(themeButtonLabel("sistema")).toBe("Tema automático, según el dispositivo. Cambiar a claro");
    expect(themeButtonLabel("oscuro")).toBe("Tema oscuro. Cambiar a automático");
  });
});

describe("script inicial", () => {
  function run(stored: string | null, throws = false) {
    const dataset: Record<string, string> = {};
    runInNewContext(THEME_INIT_SCRIPT, {
      localStorage: { getItem: (key: string) => { if (throws) throw new Error("bloqueado"); return key === THEME_STORAGE_KEY ? stored : null; } },
      document: { documentElement: { dataset } },
    });
    return dataset.theme;
  }

  it("aplica la preferencia guardada antes de pintar", () => {
    expect(run("oscuro")).toBe("oscuro");
    expect(run("claro")).toBe("claro");
  });

  it("ignora valores inválidos y no falla sin almacenamiento", () => {
    expect(run(null)).toBeUndefined();
    expect(run("<script>")).toBeUndefined();
    expect(run(null, true)).toBeUndefined();
  });
});

describe("aplicación al documento", () => {
  function fakeRoot() {
    const metas = [{ content: "", attrs: { media: "(prefers-color-scheme: light)" } as Record<string, string>, removeAttribute(name: string) { delete this.attrs[name]; } }];
    const root = { dataset: {} as Record<string, string>, ownerDocument: { querySelectorAll: () => metas } };
    return { root: root as unknown as HTMLElement, metas };
  }

  it("fija o retira data-theme y sincroniza theme-color", () => {
    const { root, metas } = fakeRoot();
    expect(applyThemePreference(root, "oscuro", false)).toBe("oscuro");
    expect(root.dataset.theme).toBe("oscuro");
    expect(metas[0].content).toBe(THEME_COLORS.oscuro);
    expect(metas[0].attrs.media).toBeUndefined();
    expect(applyThemePreference(root, "sistema", false)).toBe("claro");
    expect(root.dataset.theme).toBeUndefined();
    expect(metas[0].content).toBe(THEME_COLORS.claro);
  });
});

describe("tokens de color", () => {
  const light = declarations(blockAfter(":root {"));
  const dark = declarations(blockAfter(':root[data-theme="oscuro"] {'));
  const systemDark = declarations(blockAfter(':root:not([data-theme="claro"]) {'));
  const colorTokens = Object.keys(light).filter((name) => !name.startsWith("--font-"));

  it("el modo oscuro manual y el automático son idénticos", () => {
    expect(systemDark).toEqual(dark);
  });

  it("el modo oscuro redefine todos los colores del modo claro", () => {
    expect(Object.keys(dark).sort()).toEqual(colorTokens.sort());
  });

  it("toda variable usada en las hojas de estilo está definida", () => {
    const used = new Set([...(css + demoCss).matchAll(/var\((--[\w-]+)/g)].map((m) => m[1]));
    used.delete("--width"); // variable local de la demo
    for (const name of used) expect(light, name).toHaveProperty(name);
  });

  it("no quedan colores fijos fuera de los tokens", () => {
    const outsideTokens = css.slice(css.indexOf("* { box-sizing")) + demoCss;
    const fixed = outsideTokens.match(/(?:color|background|border[\w-]*|box-shadow|outline)\s*:[^;}]*(?:\bwhite\b|#[0-9a-f]{3,8}\b)/gi) ?? [];
    expect(fixed).toEqual(["background: #000"]); // fondo del visor de cámara, igual en ambos temas
  });
});
