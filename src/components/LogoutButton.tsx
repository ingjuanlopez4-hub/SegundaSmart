"use client";
import { useState } from "react";

export function LogoutButton() {
  const [pending, setPending] = useState(false);
  return (
    <button
      className="link-button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        try {
          const response = await fetch("/api/auth/logout", { method: "POST" });
          if (!response.ok) throw new Error();
          // Full load: the session/active business changed and shared layouts must
          // re-render. (push + refresh could race and cancel the navigation.)
          window.location.assign("/login");
        } catch {
          setPending(false);
        }
      }}
    >
      {pending ? "Saliendo…" : "Salir"}
    </button>
  );
}
