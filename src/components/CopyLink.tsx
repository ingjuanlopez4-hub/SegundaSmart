"use client";

import { useState } from "react";

/** Copia el enlace del catálogo; si el navegador no lo permite, deja el enlace seleccionado para copiarlo a mano. */
export function CopyLink({ url }: { url: string }) {
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  return <div className="copy-link stack">
    <label className="field">Enlace de tu catálogo
      <input readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
    </label>
    <button type="button" className="button secondary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(url);
        setManual(false);
        setStatus("Enlace copiado.");
      } catch {
        setManual(true);
        setStatus("No se pudo copiar automáticamente. Mantén presionado el enlace para copiarlo.");
      }
    }}>Copiar enlace</button>
    <span className={manual ? "field-error" : "hint"} role="status">{status}</span>
  </div>;
}
