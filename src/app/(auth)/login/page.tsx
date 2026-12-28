import Link from "next/link";
import { Brand } from "@/components/Brand";
import { AuthForm } from "@/components/AuthForm";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";

export const metadata = { title: "Entrar" };
export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/app");
  return (
    <div className="auth-card stack login-card">
      <Brand href="/login" />
      <div className="login-photo" aria-hidden="true" />
      <div>
        <h1>Entra a tu tienda</h1>
        <p className="muted">
          Registra tus productos con una foto, controla tus ventas y descubre
          cuánto ganas.
        </p>
      </div>
      <AuthForm mode="login" />
      <Link className="button secondary" href="/demo">
        Probar sin registro
      </Link>
      <Link href="/conoce">Conoce SegundaSmart</Link>
      <div className="spread">
        <Link href="/recuperar">Olvidé mi contraseña</Link>
        <Link href="/registro">Crear cuenta</Link>
      </div>
    </div>
  );
}
