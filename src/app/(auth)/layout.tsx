import "./access.css";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="contenido" className="auth-shell">
      {children}
    </main>
  );
}
