"use client";
import { useState } from "react";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        className="link-button"
        disabled={pending}
        onClick={async () => {
          setPending(true);
          setFailed(false);
          try {
            const response = await fetch("/api/auth/logout", { method: "POST" });
            if (!response.ok) throw new Error();
            // Full load: the session/active business changed and shared layouts must
            // re-render. (push + refresh could race and cancel the navigation.)
            window.location.assign("/login");
          } catch {
            setPending(false);
            setFailed(true);
          }
        }}
      >
        {pending ? "Saliendo…" : "Salir"}
      </button>
      {failed && (
        <div className="alert logout-error" role="alert">
          No pudimos confirmar el cierre de sesión. Pulsa «Salir» para reintentar.
        </div>
      )}
    </>
  );
}
