import { saleReceiptId } from "./sale-receipt";
import type { PaymentMethod } from "./validation";

// method es opcional solo para ventas guardadas en el dispositivo antes de existir el dato.
export type SaleDraft = { productId: string; reference: string; amount: string; method?: PaymentMethod };
export type QueuedSale = SaleDraft & {
  sync: { operationId: string; userId: string; businessId: string };
  issue?: string;
};

async function store<T>(action: (table: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const open = indexedDB.open("segunda-sales", 1);
    open.onupgradeneeded = () => {
      const table = open.result.createObjectStore("sales", { keyPath: "sync.operationId" });
      table.createIndex("account", ["sync.userId", "sync.businessId"]);
      table.createIndex("piece", ["sync.userId", "sync.businessId", "productId"], { unique: true });
    };
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("sales", "readwrite");
      const request = action(tx.objectStore("sales"));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}

export const listSales = (userId: string, businessId: string): Promise<QueuedSale[]> =>
  store(table => table.index("account").getAll([userId, businessId]));
export const enqueue = (sale: QueuedSale) => store(table => table.add(sale));
export const removeSale = (sale: QueuedSale) => store(table => table.delete(sale.sync.operationId));

export async function deliverSale(sale: QueuedSale) {
  const { productId, amount, method, sync } = sale;
  const response = await fetch("/api/ventas", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ productId, amount, method, sync }), signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401 || response.status === 403) return "session";
  if (response.status === 409 || response.status === 422) {
    const issue = response.status === 409
      ? "La pieza ya se vendió, se apartó o dejó de estar disponible. Revisa el historial."
      : "Revisa los datos y registra la venta de nuevo.";
    await store(table => table.put({ ...sale, issue }));
    return "conflict";
  }
  if (!response.ok) throw new Error("Sin comprobante");
  const receipt = await response.json();
  if (receipt?.id !== await saleReceiptId(sync.businessId, sync.operationId)) throw new Error("Sin comprobante");
  await removeSale(sale);
  return "sent";
}
