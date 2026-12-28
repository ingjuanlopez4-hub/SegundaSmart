import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ProfileForm } from "./ProfileForm";

export const metadata = { title: "Ajustes de la tienda" };

export default async function SettingsPage() {
  const { businessId, business } = await requireUser();
  const profile = await db.businessProfile.findUnique({ where: { businessId } });
  return <main id="contenido" className="page page-content stack">
    <header><Link href="/app">← Hoy</Link><h1>Ajustes de la tienda</h1><p className="muted">{business.name}</p></header>
    <ProfileForm key={businessId} businessId={businessId} profile={profile} />
  </main>;
}
