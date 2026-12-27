"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { deliverSale, enqueue, listSales, removeSale, type QueuedSale, type SaleDraft } from "@/lib/sale-outbox";

const Sales = createContext<{
  rows: QueuedSale[];
  /** Piezas cuya venta ya confirmó el servidor en esta página; siguen fuera de la venta hasta que llegan datos nuevos. */
  delivered: string[];
  save: (draft: SaleDraft) => Promise<void>;
} | null>(null);

export function useSales() {
  const value = useContext(Sales);
  if (!value) throw new Error("Falta el contexto de ventas");
  return value;
}

export function SaleSync({ userId, businessId, renderedAt, children }: {
  userId: string; businessId: string;
  /** Cambia solo cuando llegan datos nuevos del servidor. */
  renderedAt: number;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const view = useRef({ renderedAt, pathname });
  useEffect(() => { view.current = { renderedAt, pathname }; }, [renderedAt, pathname]);
  // En Next 15.5 la respuesta de router.refresh() a veces queda lista sin mostrarse hasta otro render.
  // Se provoca cada medio segundo. No se recarga la página sola: podría borrar un formulario a medias.
  const [awaited, setAwaited] = useState<(typeof view.current & { checks: number }) | null>(null);
  const missing = awaited?.renderedAt === renderedAt && awaited.pathname === pathname;
  const outdated = missing && awaited.checks >= 10;
  useEffect(() => {
    if (!missing || outdated) return;
    const timer = window.setTimeout(() => setAwaited(current => current && { ...current, checks: current.checks + 1 }), 500);
    return () => window.clearTimeout(timer);
  }, [awaited, missing, outdated]);
  const [rows, setRows] = useState<QueuedSale[]>([]);
  const [delivered, setDelivered] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [sessionChanged, setSessionChanged] = useState(false);
  const running = useRef(false);
  const repeat = useRef(false);
  const reload = useCallback(async () => {
    const all = await listSales(userId, businessId);
    setRows(all);
    return all;
  }, [userId, businessId]);

  const sync = useCallback(async () => {
    if (running.current) { repeat.current = true; return; }
    running.current = true;
    try {
      do {
        repeat.current = false;
        const pending = (await reload()).filter(row => !row.issue);
        if (!pending.length || !navigator.onLine) break;
        setBusy(true);
        setNotice("");
        let refresh = false;
        for (const sale of pending) {
          try {
            const result = await deliverSale(sale);
            if (result === "session") {
              // El layout vuelve a validar la sesión y monta otra bandeja si cambió la cuenta.
              setSessionChanged(true);
              router.refresh();
              return;
            }
            refresh = true;
            // Al salir de la bandeja, la pieza no debe volver a ofrecerse mientras llega router.refresh().
            if (result === "sent") setDelivered(ids => ids.includes(sale.productId) ? ids : [...ids, sale.productId]);
            if (result === "sent") setNotice("Venta registrada. La pieza ya no aparece en el catálogo público.");
          } catch {
            setNotice("No se pudo confirmar la venta. Volveremos a intentarlo.");
            break;
          }
        }
        await reload();
        if (refresh) {
          router.refresh();
          setAwaited({ ...view.current, checks: 0 });
        }
      } while (repeat.current);
    } catch {
      setNotice("No se pudo abrir el almacenamiento de ventas. Revisa los permisos del navegador.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [reload, router]);

  useEffect(() => {
    if (sessionChanged) return;
    void sync();
    window.addEventListener("online", sync);
    window.addEventListener("focus", sync);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !running.current) void sync();
    }, 30000);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("focus", sync);
      window.clearInterval(timer);
    };
  }, [sessionChanged, sync]);

  async function save(draft: SaleDraft) {
    await enqueue({ ...draft, sync: { userId, businessId, operationId: crypto.randomUUID() } });
    setNotice("");
    void sync();
  }

  if (sessionChanged) return <section className="panel stack" role="status">
    <strong>La sesión cambió</strong>
    <p>Vuelve a entrar con la cuenta y el negocio originales para sincronizar las ventas pendientes.</p>
    <button className="button secondary" onClick={() => window.location.reload()}>Actualizar sesión</button>
  </section>;

  const pending = rows.filter(row => !row.issue);
  return <Sales.Provider value={{ rows, delivered, save }}>
    {(rows.length > 0 || notice || outdated) && <section className="sale-sync stack" aria-label="Sincronización de ventas" aria-live="polite">
      {pending.length > 0 && <>
        <strong>{busy ? "Sincronizando…" : "Ventas pendientes"} ({pending.length})</strong>
        <span>{pending.map(row => row.reference).join(", ")}</span>
        <span>Guardadas en este dispositivo. Las piezas siguen en el catálogo hasta sincronizar. Abre la app con conexión.</span>
        {!busy && <button className="button secondary" onClick={sync}>Reintentar ahora</button>}
      </>}
      {rows.filter(row => row.issue).map(row => <div className="stack" key={row.sync.operationId}>
        <strong>Venta sin registrar · {row.reference}</strong>
        <span>{row.issue}</span>
        <button className="button secondary" onClick={async () => {
          try { await removeSale(row); await reload(); }
          catch { setNotice("No se pudo cerrar el aviso."); }
        }}>Entendido</button>
      </div>)}
      {outdated && <div>Esta página aún no muestra los datos más recientes. <button className="button secondary" onClick={() => window.location.reload()}>Actualizar página</button></div>}
      {notice && <div>{notice} <button className="button secondary" onClick={() => setNotice("")}>Cerrar</button></div>}
    </section>}
    {children}
  </Sales.Provider>;
}
