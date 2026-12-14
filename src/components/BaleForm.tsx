"use client";

import { useRef, useState } from "react";
import { baleAction } from "@/lib/bales";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/validation";
import { formatMoney } from "@/lib/money";

type Payment = { baleId?: string; productId: string; balance: number; total: number };

type Assignment = {
  baleId: string; cost: number;
  options: { id: string; name: string; reference: string; costCents: number; costPending: boolean }[];
};

export function BaleForm({ payment, assignment, suggestedPayment }: { suggestedPayment?: number; payment?: Payment; assignment?: Assignment }) {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const [kind, setKind] = useState(payment?.balance === payment?.total ? "refund" : "payment");
  const limit = payment ? kind === "refund" ? payment.balance : payment.total - payment.balance : 0;
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const direct = Boolean(payment && !payment.baleId);
  const busy = useRef(false);
  const operation = useRef("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    operation.current ||= crypto.randomUUID();
    const payload = payment
      ? { action: "movement", ...fields, ...payment, id: operation.current, kind, ...(direct && method ? { method } : {}) }
      : assignment ? { action: "assign", baleId: assignment.baleId, cost: assignment.cost, ...fields }
      : { action: "create", ...fields };
    const parsed = baleAction.safeParse(payload);
    if (!parsed.success) return setMessage(parsed.error.issues[0].message);
    if (direct && !method) {
      form.querySelector<HTMLInputElement>('input[name="method"]')?.focus();
      return setMessage("Elige el medio de pago: efectivo o transferencia");
    }
    if (parsed.data.action === "assign" &&
      !window.confirm(`¿Vincular esta pieza y sustituir su costo por ${formatMoney(parsed.data.cost)}? El precio de venta se conserva.`)) return;
    if (parsed.data.action === "movement") {
      const verb = kind === "refund" ? "devolviste" : "recibiste";
      const via = direct ? ` por ${method.toLowerCase()}` : "";
      if (!window.confirm(`¿Confirmas que ya ${verb} ${formatMoney(parsed.data.amount)}${via}? Solo se registrará el movimiento.`)) return;
    }
    busy.current = true;
    setPending(true);
    setMessage("");
    try {
      const response = await fetch(direct ? "/api/ventas/cobros" : "/api/pacas", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "No se pudo guardar.");
      // Una navegación completa evita reutilizar saldos anteriores del router.
      if (direct && payment) {
        const url = new URL(window.location.href);
        url.searchParams.set("cobro", payment.productId);
        url.searchParams.delete("venta");
        url.hash = url.searchParams.get("saldo") === "pendiente" ? "historial" : "venta-" + payment.productId;
        window.location.replace(url);
        return;
      }
      const lot = payment?.baleId ?? assignment?.baleId ?? result.id;
      const focus = payment ? "&pieza=" + payment.productId + "#mov-" + payment.productId : "";
      window.location.replace("/app/pacas?id=" + lot + "&registro=" + result.id + focus);
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message : "Revisa tu conexión y actualiza el saldo antes de reintentar.");
      busy.current = false;
      setPending(false);
    }
  }

  return <form onSubmit={submit}><fieldset className="stack" disabled={pending}>
    {assignment ? <label className="field">Pieza disponible sin paca
      <select name="productId" required defaultValue="">
        <option value="" disabled>Elige una pieza</option>
        {assignment.options.map(option => <option value={option.id} key={option.id}>
          {option.reference} · {option.name} · {option.costPending ? "costo pendiente" : `costo actual ${formatMoney(option.costCents)}`}
        </option>)}
      </select>
      <small>Nuevo costo por pieza · {formatMoney(assignment.cost)}</small>
    </label> : payment ? <>
      <label className="field">Movimiento
        <select value={kind} onChange={event => setKind(event.target.value)}>
          {payment.balance < payment.total && <option value="payment">Registrar cobro</option>}
          {payment.balance > 0 && <option value="refund">Registrar reembolso</option>}
        </select>
      </label>
      <label className="field">Importe (MXN) · máximo {formatMoney(limit)}
        <input key={kind} name="amount" required type="number" inputMode="decimal" step="0.01" min="0.01" max={limit / 100} defaultValue={kind === "refund" ? "" : (Math.min(suggestedPayment ?? limit, limit) / 100).toFixed(2)} />
      </label>
      {direct && <fieldset className="payment-method"><legend>{kind === "refund" ? "Medio del reembolso" : "Medio de pago"}</legend>
        <div className="choices">{PAYMENT_METHODS.map(option => <label key={option}><input type="radio" name="method" value={option} required checked={method === option} onChange={() => { setMethod(option); setMessage(""); }} />{option}</label>)}</div>
      </fieldset>}
    </> : <>
      <label className="field">Nombre de la paca<input name="name" required minLength={2} maxLength={80} placeholder="Ej. Mezclilla de diciembre" /></label>
      <label className="field">Total de prendas<input name="quantity" required type="number" inputMode="numeric" min="1" max="99999" placeholder="100" /></label>
      <label className="field">Inversión total (MXN)<input name="investment" required type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" placeholder="4000" /></label>
    </>}
    <button className="button" disabled={pending}>{pending ? "Guardando…" : payment ? "Confirmar movimiento" : assignment ? "Vincular pieza" : "Crear paca"}</button>
    </fieldset>
    {message && <span role="status">{message}</span>}
  </form>;
}
