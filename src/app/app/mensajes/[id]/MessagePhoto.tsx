"use client";

import Image from "next/image";
import { useState } from "react";

export function MessagePhoto({ id, available }: { id: string; available: boolean }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  if (!available || status === "failed") return <p>Foto no disponible. Revísala en la aplicación del canal.</p>;
  const src = "/api/mensajes/" + encodeURIComponent(id) + "/foto";
  return <a href={src} className="inbox-photo" aria-label="Abrir foto del cliente">
    {status === "loading" && <span role="status">Cargando foto…</span>}
    <Image unoptimized src={src} width={320} height={320} alt="Foto del cliente"
      onLoad={() => setStatus("ready")} onError={() => setStatus("failed")} />
  </a>;
}
