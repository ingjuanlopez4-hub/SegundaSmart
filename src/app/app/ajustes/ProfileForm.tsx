"use client";

import type { BusinessProfile } from "@prisma/client";
import { useState, type FormEvent } from "react";
import { useSave } from "@/components/useSave";
import { profileInput } from "@/lib/profile-input";

const pesos = (cents: number | null | undefined) => cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);

export function ProfileForm({ businessId, profile }: { businessId: string; profile: BusinessProfile | null }) {
  const { error, setError, busy, send } = useSave("/api/ajustes");
  const [wrong, setWrong] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = { businessId, ...Object.fromEntries(new FormData(event.currentTarget)) };
    const input = profileInput.safeParse(data);
    if (!input.success) {
      const [issue] = input.error.issues;
      const name = String(issue.path[0]);
      setWrong(name);
      event.currentTarget.querySelector<HTMLElement>(`[name="${name}"]`)?.focus();
      return setError(issue.message);
    }
    setWrong("");
    void send("PUT", data);
  }
  const text = (name: "hours" | "location" | "delivery" | "payments" | "layaway", label: string, max: number, placeholder: string) =>
    <label className="field">{label}<textarea name={name} rows={2} maxLength={max} defaultValue={profile?.[name] ?? ""} placeholder={placeholder}
      aria-invalid={wrong === name} /></label>;
  const money = (name: "service" | "extra" | "baseline", label: string, value: number | null | undefined) =>
    <label className="field">{label}<input name={name} inputMode="decimal" maxLength={12} autoComplete="off" defaultValue={pesos(value)} aria-invalid={wrong === name} /></label>;
  return <form method="post" className="stack" onSubmit={submit} noValidate>
    <fieldset className="panel stack" disabled={busy}>
      <legend className="sr-only">Datos públicos</legend>
      <h2>Lo que verán tus clientes</h2>
      <p className="muted">El catálogo muestra el botón de WhatsApp. Lo demás se usa en los borradores de respuesta.</p>
      <label className="field">WhatsApp de la tienda<input name="whatsapp" type="tel" maxLength={30} autoComplete="off" defaultValue={profile?.whatsapp ?? ""}
        placeholder="10 dígitos en México" aria-invalid={wrong === "whatsapp"} /><small>Será público. Déjalo vacío para quitar el botón.</small></label>
      {text("hours", "Horario", 200, "Lunes a sábado de 9 a 18 h")}
      {text("location", "Ubicación", 200, "Calle, número y una referencia")}
      {text("delivery", "Entregas", 300, "Entrega en tienda. A domicilio en Caborca, $50")}
      {text("payments", "Formas de pago", 200, "Efectivo y transferencia")}
      {text("layaway", "Política de apartados", 300, "Se aparta con el 30 % y hasta 15 días")}
    </fieldset>
    <fieldset className="panel stack" disabled={busy}>
      <legend className="sr-only">Datos privados</legend>
      <h2>Para medir el retorno</h2>
      <p className="muted">Solo tú los ves. Se comparan con cada mes completo en Resultados.</p>
      {money("service", "Costo mensual del servicio en MXN", profile?.serviceCents)}
      {money("extra", "Otros costos mensuales en MXN (mensajes, IA)", profile?.extraCents)}
      {money("baseline", "Ganancia bruta de un mes normal antes del servicio en MXN", profile?.baselineMarginCents)}
      <label className="field">Días para considerar asistida una venta<input name="attributionDays" type="number" min={1} max={90} required
        defaultValue={profile?.attributionDays ?? 7} aria-invalid={wrong === "attributionDays"} />
        <small>Cuenta si contestaste sobre esa pieza en este plazo antes de vender.</small></label>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
    <button className="button" disabled={busy}>{busy ? "Guardando…" : "Guardar ajustes"}</button>
  </form>;
}
