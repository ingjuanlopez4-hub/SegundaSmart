"use client";

import { useState } from "react";
import { flushSync } from "react-dom";

export default function InboxError() {
  const [pending, setPending] = useState(false);
  // A fresh document also discards a failed RSC response, preserving query and status.
  return <main id="contenido" className="page page-content stack inbox" aria-busy={pending}><header><h1>Mensajes</h1></header><section className="empty-state"><div role="alert"><h2>No pudimos cargar los mensajes</h2><p>No se envió ni se borró nada. Intenta cargarlos de nuevo.</p></div><button className="button" type="button" disabled={pending} onClick={() => { flushSync(() => setPending(true)); window.location.reload(); }}>{pending ? "Cargando mensajes…" : "Reintentar carga"}</button></section></main>;
}
