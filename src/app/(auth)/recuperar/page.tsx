"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Brand } from "@/components/Brand";
export default function Recovery() {
  const [link, setLink] = useState({ token: "", revision: 0 });
  useEffect(() => {
    const readToken = () => {
      const token = location.hash.slice(1);
      setLink(previous => ({ token, revision: previous.revision + 1 }));
    };
    readToken();
    window.addEventListener("hashchange", readToken);
    return () => window.removeEventListener("hashchange", readToken);
  }, []);

  // Un enlace nuevo en la misma pestaña debe abrir un formulario limpio.
  return (
    <RecoveryForm
      key={link.revision}
      token={link.revision ? link.token : undefined}
      requestAnother={() => {
        history.replaceState(history.state, "", "/recuperar");
        setLink(previous => ({ token: "", revision: previous.revision + 1 }));
      }}
    />
  );
}

function RecoveryForm({
  token,
  requestAnother,
}: {
  token: string | undefined;
  requestAnother: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  return (
    <div className="auth-card stack">
      <Brand href="/login" />
      <h1>{token ? "Nueva contraseña" : "Recupera tu acceso"}</h1>
      {done ? (
        <p role="status">
          {token
            ? "Contraseña actualizada. Vuelve a entrar."
            : "Si hay una cuenta con ese correo, recibirás un enlace. Revisa también el correo no deseado y abre el enlace en los próximos 15 minutos."}
        </p>
      ) : (
        token !== undefined && (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              const body = Object.fromEntries(new FormData(e.currentTarget));
              setError("");
              setPending(true);
              try {
                const response = await fetch("/api/auth/recuperar", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(token ? { ...body, token } : body),
                });
                const result = await response.json();
                if (!response.ok) setError(result.error);
                else {
                  setDone(true);
                  if (token && location.hash.slice(1) === token)
                    history.replaceState(history.state, "", "/recuperar");
                }
              } catch {
                setError("Revisa tu conexión e inténtalo de nuevo.");
              } finally {
                setPending(false);
              }
            }}
          >
            {token ? (
              <label className="field">
                Nueva contraseña · Mínimo 8 caracteres
                <input
                  type="password"
                  name="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  maxLength={128}
                />
              </label>
            ) : (
              <label className="field">
                Correo de tu cuenta
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                />
              </label>
            )}
            {error && (
              <div role="alert" className="alert">
                {error}
              </div>
            )}
            {token && error && (
              <button
                className="link-button"
                type="button"
                onClick={requestAnother}
              >
                Solicitar otro enlace
              </button>
            )}
            <button className="button" disabled={pending}>
              {pending
                ? "Procesando…"
                : token
                  ? "Guardar contraseña"
                  : "Enviar enlace"}
            </button>
          </form>
        )
      )}
      <Link className="text-link" href="/login">
        Volver a entrar
      </Link>
    </div>
  );
}
