export type InventoryStatus = "todas" | "disponibles" | "vendidas" | "apartadas";

export function normalizeInventoryStatus(value: string | string[] | undefined): InventoryStatus {
  const status = Array.isArray(value) ? value[0] : value;
  return status === "apartadas" || status === "disponibles" || status === "vendidas" ? status : "todas";
}

export function inventoryHref(query: string, status: InventoryStatus, page = 1, days = 0, pendingCost = false): string {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status !== "todas") params.set("estado", status);
  if (days && status === "disponibles") params.set("dias", String(days));
  if (pendingCost) params.set("costo", "pendiente");
  if (page > 1) params.set("pagina", String(page));
  return `/app/inventario${params.size ? `?${params}` : ""}`;
}

export const dayMs = 86_400_000;
export const reviewDays = 30;

export function parseDays(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw && /^[1-9]\d{0,3}$/.test(raw) ? Number(raw) : 0;
}

export function inventoryAge(createdAt: Date, now: number) {
  return Math.max(0, Math.floor((now - createdAt.getTime()) / dayMs));
}
