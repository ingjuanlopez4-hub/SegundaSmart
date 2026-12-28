"use client";

import { useRef, useState, type FormEvent } from "react";
import { collectFieldErrors, FieldError, fieldErrorProps, focusFirstError, type FieldErrors } from "@/components/form-errors";
import { profileFields, profileInput, type Profile } from "@/lib/business-profile";

export function ProfileForm({ businessId, profile }: { businessId: string; profile: Profile | null }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = { businessId, ...Object.fromEntries(new FormData(form)) };
    const input = profileInput.safeParse(values);
    setResult(null);
    if (!input.success) {
      const found = collectFieldErrors(input.error.issues);
      setErrors(found);
      return focusFirstError(form, found);
    }
    setErrors({});
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/negocios/perfil", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      const body = await response.json() as { error?: string };
      setResult(response.ok ? { ok: true, text: "Guardado. Tu catálogo ya muestra estos datos." } : { ok: false, text: body.error ?? "No se pudo guardar." });
    } catch {
      setResult({ ok: false, text: "Se perdió la conexión. Vuelve a guardar." });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <form className="panel stack" onSubmit={submit} noValidate aria-busy={busy}>
    <div className="field"><label htmlFor="whatsapp">WhatsApp de la tienda</label>
      <input id="whatsapp" name="whatsapp" type="tel" maxLength={30} autoComplete="tel" placeholder="10 dígitos en México" defaultValue={profile?.whatsapp ?? ""} {...fieldErrorProps(errors, "whatsapp")} />
      <FieldError errors={errors} name="whatsapp" />
      <small className="hint">Activa el botón «Preguntar por WhatsApp» en cada pieza. El mensaje incluye la referencia.</small></div>
    {profileFields.map(([name, label, placeholder]) => <div className="field" key={name}><label htmlFor={name}>{label}</label>
      <input id={name} name={name} maxLength={300} autoComplete="off" placeholder={placeholder} defaultValue={profile?.[name] ?? ""} {...fieldErrorProps(errors, name)} />
      <FieldError errors={errors} name={name} /></div>)}
    <button className="button" disabled={busy}>{busy ? "Guardando…" : "Guardar información"}</button>
    {result && <p role={result.ok ? "status" : "alert"} className={result.ok ? "alert success" : "field-error"}>{result.text}</p>}
  </form>;
}
