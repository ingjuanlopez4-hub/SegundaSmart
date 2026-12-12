import Link from "next/link";
import { Brand } from "@/components/Brand";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = { title: "Entrar" };
export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/app");
  return (
    <>
      <div className="showcase">
        <Brand href="/login" />
      </div>
      <div className="access-card stack">
        <header>
          <h1>Inicia sesión</h1>
          <p className="muted">Accede a tu inventario, tus ventas y tu catálogo.</p>
        </header>
        <AuthForm mode="login" />
        <p className="muted">
          ¿Aún no tienes cuenta? <Link href="/registro">Crea tu negocio</Link>
        </p>
      </div>
    </>
  );
}
