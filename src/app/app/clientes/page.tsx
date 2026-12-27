import { LinkedSales } from "@/components/LinkedSales";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listOpportunities } from "@/lib/crm";
import { db } from "@/lib/db";
import { whatsappReady } from "@/lib/messaging/channel";
import { dayKey } from "@/lib/report-day";
import { AmountsToggle } from "@/components/AmountsToggle";
import { Clients } from "./Clients";
import "./clientes.css";

export const metadata = { title: "Clientes" };

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { businessId } = await requireUser();
  const { q } = await searchParams;
  const [rows, products, channels] = await Promise.all([
    listOpportunities(businessId),
    db.product.findMany({ where: { businessId, status: "AVAILABLE", reservation: null },
      select: { id: true, name: true, reference: true, category: true, priceCents: true }, orderBy: { name: "asc" } }),
    db.messagingChannel.count({ where: { businessId } }),
  ]);
  return <main id="contenido" className="page page-content stack crm">
    <header className="cluster">
      <div><Link href="/app">← Hoy</Link><h1>Clientes</h1></div>
      {(channels > 0 || whatsappReady()) && <Link href="/app/mensajes">Mensajes</Link>}<Link href="/app/resultados">Resultados</Link><AmountsToggle />
    </header>
    <LinkedSales businessId={businessId} />
    <Clients key={businessId} businessId={businessId} rows={rows} products={products} today={dayKey()} initialQuery={typeof q === "string" ? q.slice(0, 60) : ""} />
  </main>;
}
