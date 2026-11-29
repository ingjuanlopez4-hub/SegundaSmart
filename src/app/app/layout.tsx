import Link from "next/link";
import { AppNavigation } from "@/components/AppNavigation";
import { Brand } from "@/components/Brand";
import { LogoutButton } from "@/components/LogoutButton";
import { requireUser } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <>
      <div className="app-shell">
        <aside className="app-rail">
          <Brand />
          <div className="business-stamp">
            <Link href="/app/negocios">Mis negocios</Link>
            <strong title={user.business.name}>{user.business.name}</strong>
          </div>
          <AppNavigation />
          <div className="rail-footer">
            <span className="rail-caption">Tu escaparate digital</span>
            <Link href={`/catalogo/${user.business.slug}`} target="_blank">
              Ver catálogo público <span aria-hidden="true">↗</span>
            </Link>
            <LogoutButton />
          </div>
        </aside>
        <div className="app-stage">
          <header className="app-header">
            <Brand />
            <Link className="business-name" href="/app/negocios" title={user.business.name}>
              {user.business.name}
            </Link>
            <div className="header-actions">
              <Link href={`/catalogo/${user.business.slug}`} target="_blank">
                Catálogo <span aria-hidden="true">↗</span>
              </Link>
              <LogoutButton />
            </div>
          </header>
          {children}
        </div>
      </div>
      <AppNavigation mobile />
    </>
  );
}
