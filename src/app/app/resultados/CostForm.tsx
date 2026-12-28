"use client";

import { useRef, useState, type FormEvent } from "react";
import { collectFieldErrors, FieldError, fieldErrorProps, focusFirstError, type FieldErrors } from "@/components/form-errors";
import { costFields, costInput } from "@/lib/service-cost";

export function CostForm({ businessId, month, saved }: { businessId: string; month: string; saved: Record<typeof costFields[number][0], string> | null }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = event.currentTarget;
    const values = { businessId, month, ...Object.fromEntries(new FormData(form)) };
    const input = costInput.safeParse(values);
    const found = input.success ? {} : collectFieldErrors(input.error.issues);
    setErrors(found);
    setFailure("");
    if (!input.success) return focusFirstError(form, found);
    pending.current = true;
    setBusy(true);
    try {
      const response = await fetch("/api/negocios/costos", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values) });
      if (response.ok) return window.location.reload();
      setFailure((await response.json().catch(() => ({})) as { error?: string }).error ?? "No se pudo guardar.");
    } catch {
      setFailure("Se perdió la conexión. Vuelve a guardar.");
    }
    pending.current = false;
    setBusy(false);
  }

  return <form className="stack" onSubmit={submit} noValidate aria-busy={busy}>
    {costFields.map(([name, label]) => <div className="field" key={name}><label htmlFor={name}>{label} (MXN)</label>
      <input id={name} name={name} inputMode="decimal" autoComplete="off" maxLength={12} defaultValue={saved?.[name] ?? ""} {...fieldErrorProps(errors, name)} />
      <FieldError errors={errors} name={name} /></div>)}
    <button className="button secondary" disabled={busy}>{busy ? "Guardando…" : "Guardar costos"}</button>
    {failure && <p role="alert" className="field-error">{failure}</p>}
  </form>;
}
