import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { profileSelect } from "@/lib/business-profile";
import { db } from "@/lib/db";
import { ProfileForm } from "./ProfileForm";

export const metadata = { title: "Información para clientes" };

export default async function ProfilePage() {
  const { businessId } = await requireUser();
  const profile = await db.businessProfile.findUnique({ where: { businessId }, select: profileSelect });
  return <main id="contenido" className="narrow page stack">
    <header><Link href="/app/catalogo">← Catálogo</Link><h1>Información para clientes</h1>
      <p className="muted">Todo lo que escribas aquí se muestra en tu catálogo público. Deja vacío lo que no quieras publicar.</p></header>
    <ProfileForm key={businessId} businessId={businessId} profile={profile} />
  </main>;
}
