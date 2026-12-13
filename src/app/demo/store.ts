import { changeShop, example, type Change, type Shop } from "@/lib/demo";

// Leer y escribir en la misma transacción serializa ventas entre pestañas.
export function transact(
  action?: { session: string; change: Change } | { reset: boolean },
): Promise<Shop> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("segunda-smart-demo", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("tienda");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction("tienda", "readwrite");
      db.close();
      const store = tx.objectStore("tienda");
      const read = store.get("actual");
      let next: Shop;
      tx.oncomplete = () => resolve(next);
      tx.onabort = () => reject(tx.error);
      read.onsuccess = () => {
        try {
          const previous = read.result as Shop | undefined;
          next = previous ?? example();
          if (action && "reset" in action) next = example(action.reset);
          else if (action) {
            if (action.session !== next.session)
              throw new Error("La prueba se reinició. Vuelve al inicio.");
            next = changeShop(next, action.change);
          }
          if (action || !previous) store.put(next, "actual");
        } catch (error) {
          reject(error);
          tx.abort();
        }
      };
    };
  });
}
