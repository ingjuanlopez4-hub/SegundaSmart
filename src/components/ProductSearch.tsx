"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startQrScannerSession } from "./qr-scanner-session";
import { type InventoryStatus, inventoryHref } from "@/lib/inventory-filters";

type Detector = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>> };
type DetectorConstructor = new (options: { formats: string[] }) => Detector;

export function ProductSearch({ initialQuery = "", inventoryStatus, days = 0, pendingCost = false, onSearch }: { initialQuery?: string; inventoryStatus?: InventoryStatus; days?: number; pendingCost?: boolean; onSearch?: (value:string)=>void }) {
  const pathname = usePathname();
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const cancelScanRef = useRef<(() => void) | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [canScan, setCanScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");

  useEffect(() => { setQuery(initialQuery); }, [initialQuery]);

  function stopScanner() {
    cancelScanRef.current?.();
    cancelScanRef.current = null;
    setScanning(false);
  }

  useEffect(() => {
    setCanScan(Boolean((window as typeof window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector && navigator.mediaDevices?.getUserMedia));
    return () => {
      cancelScanRef.current?.();
      cancelScanRef.current = null;
    };
  }, []);

  function startScanner() {
    const BarcodeDetector = (window as typeof window & { BarcodeDetector?: DetectorConstructor }).BarcodeDetector;
    const video = videoRef.current;
    if (!BarcodeDetector || !video || cancelScanRef.current) return;
    setScanError("");
    setScanning(true);
    try {
      const detector = new BarcodeDetector({ formats: ["qr_code"] });
      cancelScanRef.current = startQrScannerSession({
        video,
        getStream: () => navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false }),
        detector,
        onResult: (value) => {
          setQuery(value);
          stopScanner();
          if (onSearch) onSearch(value);
          else router.push(inventoryStatus ? inventoryHref(value, inventoryStatus, 1, days, pendingCost) : `${pathname}?q=${encodeURIComponent(value)}`);
        },
        onError: () => {
          stopScanner();
          setScanError("No pudimos usar la cámara o leer el código. Puedes buscar por nombre o referencia.");
        },
      });
    } catch {
      stopScanner();
      setScanError("No pudimos usar la cámara. Puedes buscar por nombre o referencia.");
    }
  }

  return <section className="product-search" aria-label="Buscar piezas">
    <form role="search" onSubmit={onSearch ? e=>{e.preventDefault();onSearch(query)} : undefined} method="get" action={pathname} className="search-row">
      {pendingCost && <input type="hidden" name="costo" value="pendiente" />}
      {days > 0 && <input type="hidden" name="dias" value={days} />}
      {inventoryStatus && inventoryStatus !== "todas" && <input type="hidden" name="estado" value={inventoryStatus} />}
      <div className="field"><label htmlFor="product-search">{onSearch?"Nombre o código":"Nombre, referencia o URL del QR"}</label><input id="product-search" name="q" type="search" value={query} onChange={(event) => {setQuery(event.target.value);onSearch?.(event.target.value)}} maxLength={240} placeholder={onSearch?"Ej. Chamarra o #024":"Ej. Cámara, PZ-… o pega la URL"} /></div>
      {!onSearch && <button className="button" type="submit">Buscar</button>}
      {initialQuery && <a className="button secondary" href={inventoryStatus ? inventoryHref("", inventoryStatus, 1, days, pendingCost) : pathname}>Limpiar</a>}
    </form>
    {canScan && <button className="button secondary scan-button" type="button" onClick={scanning ? stopScanner : startScanner}>{scanning ? "Cerrar cámara" : "Escanear QR"}</button>}
    <div className="scanner-panel" hidden={!scanning}><video ref={videoRef} muted playsInline aria-label="Vista de cámara para escanear el código QR" /><p>Apunta la cámara al QR de la pieza.</p></div>
    {scanError && <div className="alert" role="alert">{scanError}</div>}
  </section>;
}
