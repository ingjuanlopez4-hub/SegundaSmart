"use client";

export default function BaleError() {
  return <main className="page page-content stack">
    <h1>Control de pacas</h1>
    <p role="alert">No pudimos consultar las pacas. Revisa tu conexión.</p>
    <button className="button" onClick={() => window.location.reload()}>Volver a cargar</button>
  </main>;
}
