/**
 * Ocultar importes: preferencia del dispositivo (localStorage) para vender o
 * mostrar la pantalla frente a clientes sin exponer ventas ni ganancias.
 * No es un dato del negocio y no viaja al servidor.
 */
export const AMOUNTS_STORAGE_KEY = "segundasmart:importes";
export const AMOUNTS_CHANGE_EVENT = "segundasmart:importes";
export const AMOUNTS_ATTRIBUTE = "data-importes";
export const HIDDEN_AMOUNTS = "ocultos";

export function parseAmountsHidden(value: unknown): boolean {
  return value === HIDDEN_AMOUNTS;
}

export function amountsButtonLabel(hidden: boolean): string {
  return hidden ? "Mostrar importes" : "Ocultar importes";
}

export function applyAmountsHidden(root: HTMLElement, hidden: boolean) {
  if (hidden) root.setAttribute(AMOUNTS_ATTRIBUTE, HIDDEN_AMOUNTS);
  else root.removeAttribute(AMOUNTS_ATTRIBUTE);
}

export function amountsHiddenNow(): boolean {
  return typeof document !== "undefined" && document.documentElement.getAttribute(AMOUNTS_ATTRIBUTE) === HIDDEN_AMOUNTS;
}

/** Se ejecuta antes de pintar para no mostrar importes un instante al cargar. */
export const AMOUNTS_INIT_SCRIPT = `(function(){try{if(localStorage.getItem(${JSON.stringify(AMOUNTS_STORAGE_KEY)})===${JSON.stringify(HIDDEN_AMOUNTS)})document.documentElement.setAttribute(${JSON.stringify(AMOUNTS_ATTRIBUTE)},${JSON.stringify(HIDDEN_AMOUNTS)})}catch(e){}})();`;
