/**
 * Preferencia de tema de la interfaz. Se guarda solo en el dispositivo
 * (localStorage): no es un dato del negocio y no viaja al servidor.
 */
export const THEME_PREFERENCES = ["sistema", "claro", "oscuro"] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ResolvedTheme = "claro" | "oscuro";

export const THEME_STORAGE_KEY = "segundasmart:tema";
export const THEME_CHANGE_EVENT = "segundasmart:tema";
export const THEME_COLORS: Record<ResolvedTheme, string> = { claro: "#f6f8f6", oscuro: "#111a16" };

export function parseThemePreference(value: unknown): ThemePreference {
  return typeof value === "string" && (THEME_PREFERENCES as readonly string[]).includes(value)
    ? (value as ThemePreference)
    : "sistema";
}

export function nextThemePreference(current: ThemePreference): ThemePreference {
  return THEME_PREFERENCES[(THEME_PREFERENCES.indexOf(current) + 1) % THEME_PREFERENCES.length];
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === "sistema") return systemPrefersDark ? "oscuro" : "claro";
  return preference;
}

export const THEME_LABELS: Record<ThemePreference, string> = {
  sistema: "Automático",
  claro: "Claro",
  oscuro: "Oscuro",
};

/** Texto accesible del botón: estado actual y la acción que hará al pulsarlo. */
export function themeButtonLabel(preference: ThemePreference): string {
  const next = nextThemePreference(preference);
  const current = preference === "sistema" ? "automático, según el dispositivo" : THEME_LABELS[preference].toLowerCase();
  return `Tema ${current}. Cambiar a ${THEME_LABELS[next].toLowerCase()}`;
}

/**
 * Script en línea que se ejecuta antes del primer pintado para evitar el
 * destello de tema claro. Solo fija data-theme cuando hay una preferencia
 * explícita; sin ella, el CSS sigue a prefers-color-scheme.
 */
export const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});var d=document.documentElement;if(p==="claro"||p==="oscuro"){d.dataset.theme=p;}}catch(e){}})();`;

/** Aplica la preferencia al documento y actualiza el color de la barra del navegador. */
export function applyThemePreference(root: HTMLElement, preference: ThemePreference, systemPrefersDark: boolean): ResolvedTheme {
  if (preference === "sistema") delete root.dataset.theme;
  else root.dataset.theme = preference;
  const resolved = resolveTheme(preference, systemPrefersDark);
  root.ownerDocument.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content = THEME_COLORS[resolved];
    meta.removeAttribute("media");
  });
  return resolved;
}
