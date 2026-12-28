import type { Metadata } from "next";
import Link from "next/link";
import { Brand } from "@/components/Brand";
import { Calculator } from "./Calculator";

export const metadata: Metadata = { title: "Conoce SegundaSmart", description: "Inventario, catálogo y respuestas para negocios de segunda mano en México" };

const features = [
  ["Una foto y listo", "Registra la pieza desde el teléfono. Aparece en tu catálogo y sale sola al venderse."],
  ["Respuestas con datos reales", "SegundaSmart prepara la respuesta con el precio y la disponibilidad del momento. Tú la revisas y la envías."],
  ["Nadie se queda esperando", "El Resumen ordena las consultas por el tiempo que queda para contestar y puede recordarle a quien no respondió."],
  ["Cuentas claras", "Apartados, abonos, cobros pendientes y ganancia por pieza, con hora de Hermosillo."],
];

export default function AboutPage() {
  return <main id="contenido" className="page page-content stack">
    <Brand href="/conoce" />
    <header className="stack"><h1>Contesta a tiempo y vende más piezas únicas</h1>
      <p>Para bazares y tiendas de segunda mano en México.</p>
      <div className="cluster"><Link className="button" href="/demo">Probar la demostración</Link><Link className="button secondary" href="/registro">Crear cuenta</Link></div></header>
    <section className="stack" aria-label="Qué hace">{features.map(([title, text]) => <article className="panel" key={title}><h2>{title}</h2><p>{text}</p></article>)}</section>
    <section className="stack" aria-labelledby="calculadora"><h2 id="calculadora">¿Cuánto te cuestan las consultas sin responder?</h2><Calculator /></section>
    <section className="panel stack"><h2>Antes de empezar</h2>
      <p>El inventario, el catálogo y la caja funcionan desde que creas tu cuenta. Contestar por WhatsApp desde SegundaSmart requiere asociar un número de la plataforma de WhatsApp Business, y Meta puede cobrar mensajes.</p></section>
    <p>¿Ya tienes cuenta? <Link href="/login">Entrar</Link></p>
  </main>;
}
