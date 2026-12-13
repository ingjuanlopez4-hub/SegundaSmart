"use client";

export default function ReportError() {
  return <main className="page page-content stack">
    <h1>Reporte mensual</h1>
    <p role="alert">No pudimos consultar el reporte. Revisa tu conexión.</p>
    <button className="button" onClick={() => window.location.reload()}>Volver a cargar</button>
  </main>;
}
