"use client";

import { useRef, useState, type FormEvent } from "react";
import { channelInput, reminderHours } from "@/lib/messaging/input";
import { confirmDiscard } from "../[id]/ReplyForm";

function useChannel(url = "/api/mensajes/canal") {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  async function send(method: "POST" | "PATCH" | "DELETE", body: object) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      // router.refresh() a veces nunca aplica la respuesta en Next 15.5. La recarga siempre muestra lo guardado.
      if (response.ok) return window.location.reload();
      setError((await response.json().catch(() => ({})) as { error?: string }).error ?? "No se pudo guardar.");
    } catch {
      setError("Se perdió la conexión. Puedes repetirlo sin duplicar nada.");
    }
    pending.current = false;
    setBusy(false);
  }
  return { error, setError, busy, send };
}

export function LinkForm({ businessId, businessName }: { businessId: string; businessName: string }) {
  const { error, setError, busy, send } = useChannel();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const input = channelInput.safeParse({ businessId, externalId: data.get("externalId"), code: data.get("code") });
    if (!input.success) return setError(input.error.issues[0].message);
    void send("POST", input.data);
  }
  return <form method="post" className="panel stack" onSubmit={submit} noValidate>
    <p>Los mensajes que lleguen a este número aparecerán en <strong>{businessName}</strong>.</p>
    <fieldset className="stack" disabled={busy}>
      <label className="field">Identificador del número
        <input name="externalId" inputMode="numeric" autoComplete="off" maxLength={40} required aria-describedby="ayuda-numero" /></label>
      <small id="ayuda-numero" className="muted">Está en el panel de Meta, en WhatsApp, como «phone number ID». No es el teléfono.</small>
      <label className="field">Código de alta
        <input name="code" type="password" autoComplete="off" maxLength={200} required aria-describedby="ayuda-codigo" /></label>
      <small id="ayuda-codigo" className="muted">Lo tiene quien administra SegundaSmart en el servidor.</small>
      <button className="button">{busy ? "Asociando…" : "Asociar número"}</button>
    </fieldset>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form>;
}

export function UnlinkButton({ businessId, externalId }: { businessId: string; externalId: string }) {
  const { error, busy, send } = useChannel();
  return <><button type="button" className="button secondary" disabled={busy} onClick={() => {
    if (window.confirm(`¿Quitar el número ${externalId}? Los mensajes que le lleguen dejarán de guardarse.`)) void send("DELETE", { businessId, externalId });
  }}>{busy ? "Quitando…" : "Quitar número"}</button>
  {error && <p role="alert" className="field-error">{error}</p>}</>;
}

export function SendingSwitch({ businessId, externalId, enabled }: { businessId: string; externalId: string; enabled: boolean }) {
  const { error, busy, send } = useChannel();
  return <><button type="button" className={enabled ? "button secondary" : "button"} disabled={busy} onClick={() => {
    if (enabled || window.confirm("¿Activar los envíos? Las respuestas llegarán a clientes reales y Meta puede cobrarlas."))
      void send("PATCH", { businessId, externalId, sendingEnabled: !enabled });
  }}>{busy ? "Guardando…" : enabled ? "Desactivar envíos" : "Activar envíos"}</button>
  {error && <p role="alert" className="field-error">{error}</p>}</>;
}

export function AssistantSwitch({ businessId, enabled }: { businessId: string; enabled: boolean }) {
  const { error, busy, send } = useChannel("/api/mensajes/asistente");
  return <><button type="button" className="button secondary" disabled={busy} onClick={() => {
    if (enabled || window.confirm("¿Enviar a OpenAI el texto de los mensajes por responder? Se quitan teléfonos, correos y enlaces."))
      void send("PATCH", { businessId, readsMessages: !enabled });
  }}>{busy ? "Guardando…" : enabled ? "Dejar de usar IA" : "Usar IA para entender mensajes"}</button>
  {error && <p role="alert" className="field-error">{error}</p>}</>;
}

export function ReminderSwitch({ businessId, enabled }: { businessId: string; enabled: boolean }) {
  const { error, busy, send } = useChannel("/api/mensajes/recordatorio");
  return <><button type="button" className="button secondary" disabled={busy} onClick={() => {
    if (window.confirm(enabled ? "¿Apagar los recordatorios? Se cancelan los que ya están programados."
      : "¿Activar los recordatorios? SegundaSmart escribirá a clientes reales sin pedirte revisión y Meta puede cobrar cada mensaje."))
      void send("PATCH", { businessId, reminders: !enabled });
  }}>{busy ? "Guardando…" : enabled ? "Apagar recordatorios" : "Activar recordatorios"}</button>
  {error && <p role="alert" className="field-error">{error}</p>}</>;
}

export function CancelReminder({ businessId, id }: { businessId: string; id: string }) {
  const { error, busy, send } = useChannel("/api/mensajes/recordatorio");
  return <><button type="button" className="button secondary" disabled={busy} onClick={() => {
    if (confirmDiscard()) void send("DELETE", { businessId, id });
  }}>{busy ? "Cancelando…" : "Cancelar recordatorio"}</button>
  {error && <p role="alert" className="field-error">{error}</p>}</>;
}

const clock = (hour: number) => `${hour}:00`;
export function ScheduleForm({ businessId, enabled, schedule }: { businessId: string; enabled: boolean; schedule: Record<keyof typeof reminderHours, number> }) {
  const { error, busy, send } = useChannel("/api/mensajes/recordatorio");
  const fields = [["opensAt", "Escribir desde", clock], ["closesAt", "Escribir hasta", clock], ["waitHours", "Esperar", (hours: number) => `${hours} horas`]] as const;
  return <details><summary>Cambiar horario y espera</summary><form className="stack" onSubmit={event => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    void send("PATCH", { businessId, reminders: enabled, schedule: Object.fromEntries(fields.map(([name]) => [name, Number(data.get(name))])) });
  }}>
    {fields.map(([name, label, show]) => <label className="field" key={name}>{label}<select name={name} defaultValue={schedule[name]}>
      {reminderHours[name].map(hour => <option key={hour} value={hour}>{show(hour)}</option>)}</select></label>)}
    <small className="muted">Hora de Hermosillo. Lo ya programado conserva su hora.</small>
    <button className="button secondary" disabled={busy}>{busy ? "Guardando…" : "Guardar horario"}</button>
    {error && <p role="alert" className="field-error">{error}</p>}
  </form></details>;
}
