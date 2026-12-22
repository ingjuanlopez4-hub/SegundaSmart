"use client";
import { reportZone } from "@/lib/report-day";
import { useRef, useState } from "react";

import { formatMoney, pesosToCents } from "@/lib/money";
import {
  operationSchema,
  type Operation,
  type Entry,
  type Reservation,
} from "@/lib/reservation";

type Props = {
  price: number;
  reservation?: Reservation | null;
  entries?: Entry[];
  sold: boolean;
  hidden?: boolean;
  busy?: boolean;
} & (
  | { productId: string; onOperation?: never }
  | { productId?: never; onOperation: (op: Operation) => Promise<boolean> }
);
export function ReservationPanel({
  price,
  reservation,
  entries = [],
  sold,
  hidden,
  busy,
  productId,
  onOperation,
}: Props) {
  const [mode, setMode] = useState<"closed" | "amount" | "cancel">("closed");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"Efectivo" | "Transferencia">(
    "Efectivo",
  );
  const [error, setError] = useState("");

  const [pending, setPending] = useState(false);
  const saving = useRef(false);
  const disabled = busy || pending;
  const paid = reservation?.paidCents ?? 0;
  const remaining = price - paid;
  const cents = pesosToCents(amount || "0");
  const valid =
    cents >= 0 &&
    (reservation ? cents > 0 && cents <= remaining : cents < remaining);
  const settles = !!reservation && remaining === cents;
  function show(next: typeof mode) {
    setMode(next);
    setAmount("");
    setError("");

    setMethod("Efectivo");
  }
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving.current || disabled) return;
    const fields = new FormData(e.currentTarget);
    const id = crypto.randomUUID();
    const payment = { id, method, amount: amount || "0" };
    const op: Operation = reservation
      ? mode === "cancel"
        ? {
            action: "cancel",
            id,
            version: reservation.version,
            refunded: fields.has("refunded"),
          }
        : { action: "pay", version: reservation.version, ...payment }
      : {
          action: "open",
          holder: String(fields.get("holder") ?? ""),
          ...payment,
        };
    if (
      !operationSchema.safeParse(op).success ||
      (mode !== "cancel" && !valid)
    ) {
      setError("Revisa el alias y el importe.");
      return;
    }
    saving.current = true;
    setPending(true);
    setError("");
    try {
      if (onOperation) {
        if (!(await onOperation(op))) return;
      } else {
        const response = await fetch("/api/apartados", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productId, operation: op }),
        });
        const result = await response.json();
        if (!response.ok && response.status !== 409) {
          setError(result.error ?? "No se pudo registrar el movimiento.");
          return;
        }
        // Evitar que la caché del enrutador muestre una disponibilidad anterior.
        const url = new URL(window.location.href);
        url.searchParams.set(
          "movimiento",
          response.status === 409
            ? "conflict"
            : result.settled
              ? "sale"
              : op.action,
        );
        url.hash = "";
        window.location.replace(url.href);
        return;
      }
      show("closed");
    } catch {
      setError(
        "No se pudo confirmar. Revisa el saldo antes de volver a intentar.",
      );
    } finally {
      saving.current = false;
      setPending(false);
    }
  }
  if ((!reservation && !entries.length && sold) || hidden) return null;
  return (
    <div className="reservation">
      {reservation && (
        <div className="reservation-balance">
          <strong>{reservation.holder}</strong>

          <span>Abonado · {formatMoney(paid)}</span>
          <strong>Pendiente · {formatMoney(remaining)}</strong>
        </div>
      )}

      {!sold && mode === "closed" && (
        <div className="reservation-actions">
          <button
            type="button"
            disabled={disabled}
            className="button secondary"
            onClick={() => show("amount")}
          >
            {reservation ? "Registrar abono" : "Apartar"}
          </button>
          {reservation && (
            <button
              type="button"
              className="link-button"
              disabled={disabled}
              onClick={() => show("cancel")}
            >
              Cancelar apartado
            </button>
          )}
        </div>
      )}
      {!sold && mode !== "closed" && (
        <form onSubmit={submit} className="stack">
          {mode === "cancel" ? (
            <>
              <strong>La pieza volverá al catálogo.</strong>
              {paid > 0 && (
                <label className="refund">
                  <input type="checkbox" name="refunded" required />
                  Ya devolví {formatMoney(paid)}. La app solo registra la
                  devolución.
                </label>
              )}
            </>
          ) : (
            <>
              {!reservation && (
                <label className="field">
                  {onOperation
                    ? "Alias ficticio"
                    : "Nombre o alias del cliente"}
                  <input
                    name="holder"
                    required
                    maxLength={60}
                    autoComplete="off"
                  />
                </label>
              )}
              <label className="field">
                {reservation ? "Abono (MXN)" : "Anticipo opcional (MXN)"}
                <input
                  type="number"
                  inputMode="decimal"
                  required={!!reservation}
                  step=".01"
                  min={reservation ? ".01" : "0"}
                  max={(remaining - (reservation ? 0 : 1)) / 100}
                  value={amount}
                  placeholder="0.00"
                  onChange={(e) => setAmount(e.target.value)}
                />
              </label>
              {reservation && (
                <button
                  type="button"
                  className="link-button"
                  onClick={() => setAmount(String(remaining / 100))}
                >
                  Usar saldo completo
                </button>
              )}
              <strong aria-live="polite">
                {valid || !amount
                  ? "Saldo pendiente · " + formatMoney(remaining - cents)
                  : reservation
                    ? "El abono debe ser positivo y no superar el saldo."
                    : "El anticipo debe ser menor al precio."}
              </strong>
              {cents > 0 && (
                <>
                  <label className="field">
                    Medio de pago
                    <select
                      value={method}
                      onChange={(e) =>
                        setMethod(
                          e.target.value === "Efectivo"
                            ? "Efectivo"
                            : "Transferencia",
                        )
                      }
                    >
                      <option>Efectivo</option>
                      <option>Transferencia</option>
                    </select>
                  </label>
                  <small>
                    Confirma solo si ya recibiste el dinero. La app no realiza
                    cobros.
                  </small>
                </>
              )}
            </>
          )}
          {error && (
            <div className="alert" role="alert">
              {error}
            </div>
          )}
          <button
            className="button"
            disabled={disabled || (mode !== "cancel" && !valid)}
          >
            {disabled
              ? "Guardando…"
              : mode === "cancel"
                ? "Confirmar cancelación"
                : settles
                  ? "Liquidar y registrar venta"
                  : reservation
                    ? "Confirmar abono"
                    : "Confirmar apartado"}
          </button>
          <button
            className="link-button"
            type="button"
            disabled={disabled}
            onClick={() => show("closed")}
          >
            Volver sin guardar
          </button>
        </form>
      )}
      {entries.length > 0 && (
        <details>
          <summary>Movimientos de apartado</summary>
          {entries.slice(0, 20).map((entry, i) => (
            <small key={i}>
              {new Date(entry.createdAt).toLocaleString("es-MX", { timeZone: reportZone })} ·{" "}
              {entry.action === "open"
                ? "Apartado"
                : entry.action === "pay"
                  ? "Abono"
                  : "Cancelación"}{" "}
              · {formatMoney(entry.amountCents)} {entry.method}
            </small>
          ))}
          {entries.length >= 20 && (
            <small>Se muestran los 20 más recientes.</small>
          )}
        </details>
      )}
    </div>
  );
}
