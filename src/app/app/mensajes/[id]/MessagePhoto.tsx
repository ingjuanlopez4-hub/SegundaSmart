"use client";

import Image from "next/image";
import { photoRetryInput } from "@/lib/messaging/input";
import { useState } from "react";

type Props = { storageFull: boolean; id: string; businessId: string; available: boolean; retryFailures: number | null };

export function MessagePhoto({ storageFull, id, businessId, available, retryFailures }: Props) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const [failures, setFailures] = useState(retryFailures);
  const [recovered, setRecovered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noSpace, setNoSpace] = useState(storageFull);
  const [notice, setNotice] = useState("");
  const src = "/api/mensajes/" + encodeURIComponent(id) + "/foto";

  async function retry() {
    const input = photoRetryInput.safeParse({ businessId, failures });
    if (busy || !input.success) return;
    setBusy(true);
    setNotice("");
    try {
      const response = await fetch(src, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input.data) });
      if ([401, 403, 404].includes(response.status)) {
        setFailures(null);
        return;
      }
      if (response.status === 507) return setNoSpace(true);
      if (!response.ok) throw Error();
      const result = await response.json();
      if (result.available) setRecovered(true);
      else {
        setFailures(result.failures);
        setNotice(result.failures === failures ? "La descarga sigue en curso. Actualiza los mensajes en unos segundos."
          : "No se pudo descargar la foto. Intenta más tarde.");
      }
    } catch {
      setNotice("No se pudo confirmar la descarga. Revisa tu conexión e intenta de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  if (!available && !recovered && failures !== null && noSpace)
    return <p role="status">No hay espacio para esta foto. Pide ampliar el límite de la tienda y actualiza los mensajes.</p>;
  if (!available && !recovered && failures !== null) return <>
    <p role="status">{busy ? "Descargando foto…" : notice || "Foto pendiente de descarga."}</p>
    <button className="button secondary" type="button" disabled={busy} onClick={retry}>Reintentar foto</button>
  </>;
  if ((!available && !recovered) || status === "failed")
    return <p role="status">Foto no disponible. Revísala en la aplicación del canal.</p>;
  return <a href={src} className="inbox-photo" aria-label="Abrir foto del cliente">
    {status === "loading" && <span role="status">Cargando foto…</span>}
    <Image unoptimized src={src} width={320} height={320} alt="Foto del cliente"
      onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />
  </a>;
}
