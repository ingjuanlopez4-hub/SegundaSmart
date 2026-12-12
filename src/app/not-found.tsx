import Link from "next/link";
export default function NotFound() {
  return (
    <main id="contenido" className="narrow page stack">
      <h1>No encontramos esa página</h1>
      <p className="muted">Puede que el enlace haya cambiado o que el catálogo no exista.</p>
      <Link className="button" href="/">
        Volver al inicio
      </Link>
    </main>
  );
}
