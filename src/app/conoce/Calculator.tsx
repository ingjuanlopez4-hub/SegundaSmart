"use client";

import { useState } from "react";
import { simulateReturn } from "@/lib/estimate-return";
import { formatMoney, pesosToCents } from "@/lib/money";

const fields = [
  ["missed", "Consultas sin responder al mes", "20"], ["share", "De cada 100, cuántas comprarían", "10"],
  ["price", "Precio promedio (MXN)", "350"], ["cost", "Costo promedio (MXN)", "200"], ["monthly", "Lo que pagarías al mes (MXN)", ""],
] as const;
type Name = typeof fields[number][0];
const count = (value: string, max: number) => /^\d{1,6}$/.test(value.trim()) && Number(value) <= max ? Number(value) : NaN;

export function Calculator() {
  const [values, setValues] = useState(() => Object.fromEntries(fields.map(([name, , initial]) => [name, initial])) as Record<Name, string>);
  const input = { missed: count(values.missed, 100_000), share: count(values.share, 100), price: pesosToCents(values.price), cost: pesosToCents(values.cost), monthly: pesosToCents(values.monthly) };
  const invalid = (name: Name) => values[name] !== "" && !(input[name] >= 0 && input[name] <= 100_000_000);
  const ready = fields.every(([name]) => values[name] !== "" && !invalid(name));
  const result = ready ? simulateReturn(input) : null;
  return <div className="panel stack">
    {fields.map(([name, label]) => <div className="field" key={name}><label htmlFor={name}>{label}</label>
      <input id={name} inputMode="decimal" autoComplete="off" maxLength={12} value={values[name]} aria-invalid={invalid(name)} aria-describedby={invalid(name) ? name + "-error" : undefined}
        onChange={event => setValues(current => ({ ...current, [name]: event.target.value }))} />
      {invalid(name) && <small id={name + "-error"} className="field-error">{name === "share" ? "Escribe un entero de 0 a 100" : name === "missed" ? "Escribe un entero" : "Escribe un importe válido"}</small>}</div>)}
    <div role="status" className="stack">
      {!result ? <p className="muted">Completa los cinco datos para ver la estimación.</p> : <>
        <p>{result.sales} {result.sales === 1 ? "venta" : "ventas"} · Margen {formatMoney(result.margin)}</p>
        <p><strong>{result.net! < 0 ? "Te faltarían " : "Te quedarían "}{formatMoney(Math.abs(result.net!))} al mes</strong>{result.roi !== null && ` · ROI ${Math.round(result.roi)} %`}</p>
      </>}
    </div>
    <small className="muted">Las cifras iniciales son un ejemplo. El resultado depende solo de lo que escribas, no es una promesa ni un promedio de clientes.</small>
  </div>;
}
