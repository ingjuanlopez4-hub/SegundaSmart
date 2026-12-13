import { ThemeToggle } from "@/components/ThemeToggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-shell"><main id="contenido" className="narrow"><div className="auth-theme"><ThemeToggle /></div>{children}</main></div>;
}
