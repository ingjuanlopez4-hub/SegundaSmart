"use client";

import { useSales } from "./SaleSync";
import { useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { pieceSummary, type SalePiece } from "@/lib/sale-piece";
import { ProductPhoto } from "./ProductPhoto";
import { PrivateAmount } from "./PrivateAmount";
import { amountsHiddenNow } from "@/lib/amount-privacy";
import { PAYMENT_METHODS, saleSchema, type PaymentMethod } from "@/lib/validation";

type SaleFormProps = { products: SalePiece[]; initialId?: string };

export function SaleForm(props: SaleFormProps) {
  const { rows } = useSales();
  const products = props.products.filter(item => !rows.some(row => row.productId === item.id));
  return <SaleEntry key={props.initialId} {...props} products={products} />;
}

function SaleEntry({ products, initialId }: SaleFormProps) {
  const { save } = useSales();
  const initial = initialId ? products.find((item) => item.id === initialId) : products[0];
  const [amount, setAmount] = useState(initial ? (initial.priceCents / 100).toFixed(2) : "");
  const [selectedId, setSelectedId] = useState(initial?.id ?? "");
  // Sin valor por defecto: el medio se elige en cada venta para no registrar uno supuesto.
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const selected = products.find((item) => item.id === selectedId);
  const amountCents = toCents(amount);
  const estimatedProfit = selected && !selected.costPending && amountCents !== null ? amountCents - selected.costCents : null;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const data = new FormData(event.currentTarget);
    const input = saleSchema.safeParse(Object.fromEntries(data));
    if (!input.success) {
      const issue = input.error.issues[0];
      setError(issue?.message ?? "Revisa los datos de la venta");
      const field = event.currentTarget.elements.namedItem(String(issue?.path[0]));
      const target = typeof RadioNodeList !== "undefined" && field instanceof RadioNodeList ? field[0] : field;
      if (target instanceof HTMLElement) target.focus();
      return;
    }
    const selected = products.find((item) => item.id === selectedId);
    if (!selected || !window.confirm(`Registrar la venta de ${pieceSummary(selected).confirmLabel} por $${amount} MXN en ${method.toLowerCase()}?${amountsHiddenNow() ? "" : ` Ganancia estimada: ${selected.costPending ? "pendiente, falta el costo" : estimatedProfit === null ? "por calcular" : formatMoney(estimatedProfit)}.`} La pieza saldrá del catálogo al sincronizarse.`)) return;
    saving.current = true;
    setPending(true); setError("");
    try {
      await save({ productId: selected.id, amount, method: input.data.method, reference: selected.reference });
      window.scrollTo(0, 0);
      setSelectedId("");
      setAmount("");
      setMethod("");
    } catch {
      setError("No se pudo guardar. Comprueba si la pieza ya está pendiente y si hay espacio en este dispositivo.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (products.length === 0) return <section className="panel"><h2>No hay piezas disponibles</h2><p className="muted">Las piezas vendidas o con ventas pendientes no se pueden volver a vender.</p></section>;
  return <form className="sale-form stack" onSubmit={submit}>
    {initialId && !initial && <div className="alert" role="status">La pieza del enlace ya no está disponible. Elige otra pieza para continuar.</div>}
    <div className="field"><label htmlFor="productId">Pieza disponible ({products.length})</label><select id="productId" name="productId" required disabled={pending} value={selected ? selectedId : ""} onChange={(event) => { setSelectedId(event.target.value); setError(""); const product = products.find((item) => item.id === event.target.value); if (product) setAmount((product.priceCents / 100).toFixed(2)); }}><option value="" disabled>Elige una pieza disponible</option>{products.map((product) => <option key={product.id} value={product.id}>{product.reference} · {product.name} · {product.category} · ${(product.priceCents / 100).toFixed(2)}</option>)}</select></div>
    {selected ? <SelectedPiece piece={selected} /> : <p className="sale-preview empty" role="status">Elige una pieza para ver su foto y confirmar que es la correcta.</p>}
    <div className="field"><label htmlFor="amount">Importe final (MXN)</label><input id="amount" name="amount" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required disabled={pending} value={amount} onChange={(event) => setAmount(event.target.value)} /></div>
    <fieldset className="payment-method" disabled={pending} aria-describedby="method-hint"><legend>Medio de pago</legend>
      <div className="choices">{PAYMENT_METHODS.map(option => <label key={option}><input type="radio" name="method" value={option} required checked={method === option} onChange={() => { setMethod(option); setError(""); }} />{option}</label>)}</div>
      <small className="hint" id="method-hint">Elegir el medio no confirma que recibiste el dinero. Confirma el cobro en el historial.</small>
    </fieldset>
    <div className="estimate-note" aria-live="polite"><span>Ganancia estimada</span><strong>{selected?.costPending ? "Pendiente · falta el costo" : estimatedProfit === null ? "Completa el importe" : <PrivateAmount>{formatMoney(estimatedProfit)}</PrivateAmount>}</strong><small>{selected?.costPending ? "Podrás registrar el costo después en el historial; hasta entonces la ganancia quedará incompleta." : "Importe final menos costo; no incluye otros gastos."}</small></div>
    {error && <div className="alert" role="alert">{error}</div>}
    <button className="button" disabled={pending || !selected}>{pending ? "Registrando venta…" : "Registrar venta"}</button>
  </form>;
}

function SelectedPiece({ piece }: { piece: SalePiece }) {
  const summary = pieceSummary(piece);
  // key reinicia el estado de error de la foto al cambiar de pieza.
  return <section className="sale-preview" aria-label="Pieza que vas a vender" aria-live="polite">
    <ProductPhoto key={piece.id} src={piece.photoPath} name={piece.name} />
    <div><strong>{piece.name}</strong><span>{summary.identity}</span><span>{summary.condition}</span><span className="sale-preview-price">{summary.price}</span></div>
  </section>;
}

function toCents(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
