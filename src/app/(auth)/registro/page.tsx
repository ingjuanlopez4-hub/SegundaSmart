import Link from "next/link";
import { Brand } from "@/components/Brand";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = { title: "Crear cuenta" };
export default async function RegisterPage() {
  if (await getCurrentUser()) redirect("/app");
  return (
    <div className="access-card stack">
      <Brand href="/registro" />
      <header>
        <h1>Crea tu negocio</h1>
        <p className="muted">Registra tus piezas y comparte tu catálogo con tus clientes.</p>
      </header>
      <AuthForm mode="register" />
      <p className="muted">
        ¿Ya tienes cuenta? <Link href="/login">Entrar</Link>
      </p>
    </div>
  );
}
