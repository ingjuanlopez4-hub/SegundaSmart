"use client";

import Link from "next/link";
import { useSales } from "./SaleSync";
import { useId, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { pieceSummary, saleBreakdown, type SaleBreakdown, type SalePiece } from "@/lib/sale-piece";
import { ProductPhoto } from "./ProductPhoto";
import { PrivateAmount } from "./PrivateAmount";
import { PAYMENT_METHODS, saleSchema, type PaymentMethod } from "@/lib/validation";

type SaleFormProps = { products: SalePiece[]; initialId?: string; /** El negocio ya registró alguna pieza (vendida, apartada o disponible). */ hasPieces?: boolean };
/** Lo que se va a guardar, fijado al abrir la confirmación. */
type PendingSale = { piece: SalePiece; amount: string; method: PaymentMethod; breakdown: SaleBreakdown };

export function SaleForm(props: SaleFormProps) {
  const { rows, delivered } = useSales();
  const products = props.products.filter(item => !rows.some(row => row.productId === item.id) && !delivered.includes(item.id));
  return <SaleEntry key={props.initialId} {...props} products={products} />;
}

function SaleEntry({ products, initialId, hasPieces = true }: SaleFormProps) {
  const { save } = useSales();
  const initial = initialId ? products.find((item) => item.id === initialId) : products[0];
  const [amount, setAmount] = useState(initial ? (initial.priceCents / 100).toFixed(2) : "");
  const [selectedId, setSelectedId] = useState(initial?.id ?? "");
  // Sin valor por defecto: el medio se elige en cada venta para no registrar uno supuesto.
  const [method, setMethod] = useState<PaymentMethod | "">("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [review, setReview] = useState<PendingSale | null>(null);
  const [reviewError, setReviewError] = useState("");
  const saving = useRef(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const selected = products.find((item) => item.id === selectedId);
  const breakdown = selected ? saleBreakdown(selected, toCents(amount)) : null;
  const estimatedProfit = breakdown?.profitCents ?? null;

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
    const piece = products.find((item) => item.id === selectedId);
    const totals = piece ? saleBreakdown(piece, toCents(amount)) : null;
    if (!piece || !totals || !input.data.method) return;
    // Confirmación propia en lugar de window.confirm: muestra pieza, descuento y total, y Cancelar explícito.
    setReview({ piece, amount, method: input.data.method, breakdown: totals });
    setReviewError("");
    dialog.current?.showModal();
  }

  function closeReview() {
    if (saving.current) return;
    dialog.current?.close();
  }

  async function confirmSale() {
    if (saving.current || !review) return;
    saving.current = true;
    setPending(true); setReviewError("");
    try {
      await save({ productId: review.piece.id, amount: review.amount, method: review.method, reference: review.piece.reference });
      saving.current = false;
      dialog.current?.close();
      window.scrollTo(0, 0);
      setSelectedId("");
      setAmount("");
      setMethod("");
    } catch {
      setReviewError("No se pudo guardar. Comprueba si la pieza ya está pendiente y si hay espacio en este dispositivo.");
    } finally {
      saving.current = false;
      setPending(false);
    }
  }

  if (products.length === 0) return hasPieces
    ? <section className="panel stack"><h2>No hay piezas disponibles</h2><p className="muted">Las piezas vendidas, apartadas o con ventas pendientes no se pueden volver a vender.</p><div className="cluster"><Link className="button" href="/app/productos/nuevo">Agregar pieza</Link><Link className="button secondary" href="/app/inventario">Ver inventario</Link></div></section>
    : <section className="panel stack"><h2>Aún no tienes piezas para vender</h2><p className="muted">Registra tu primera pieza con foto y precio. Después podrás venderla aquí.</p><Link className="button intake-button" href="/app/productos/nuevo">Tomar foto de mi primera pieza</Link></section>;
  return <form className="sale-form stack" onSubmit={submit}>
    {initialId && !initial && <div className="alert" role="status">La pieza del enlace ya no está disponible. Elige otra pieza para continuar.</div>}
    <div className="field"><label htmlFor="productId">Pieza disponible ({products.length})</label><select id="productId" name="productId" required disabled={pending} value={selected ? selectedId : ""} onChange={(event) => { setSelectedId(event.target.value); setError(""); const product = products.find((item) => item.id === event.target.value); if (product) setAmount((product.priceCents / 100).toFixed(2)); }}><option value="" disabled>Elige una pieza disponible</option>{products.map((product) => <option key={product.id} value={product.id}>{product.reference} · {product.name} · {product.category} · ${(product.priceCents / 100).toFixed(2)}</option>)}</select></div>
    {selected ? <SelectedPiece piece={selected} /> : <p className="sale-preview empty" role="status">Elige una pieza para ver su foto y confirmar que es la correcta.</p>}
    <div className="field"><label htmlFor="amount">Importe final (MXN)</label><input id="amount" name="amount" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required disabled={pending} aria-describedby="amount-difference" value={amount} onChange={(event) => setAmount(event.target.value)} /><small className="hint" id="amount-difference" aria-live="polite">{priceDifference(breakdown)}</small></div>
    <fieldset className="payment-method" disabled={pending} aria-describedby="method-hint"><legend>Medio de pago</legend>
      <div className="choices">{PAYMENT_METHODS.map(option => <label key={option}><input type="radio" name="method" value={option} required checked={method === option} onChange={() => { setMethod(option); setError(""); }} />{option}</label>)}</div>
      <small className="hint" id="method-hint">Elegir el medio no confirma que recibiste el dinero. Confirma el cobro en el historial.</small>
    </fieldset>
    <div className="estimate-note" aria-live="polite"><span>Ganancia estimada</span><strong>{selected?.costPending ? "Pendiente · falta el costo" : estimatedProfit === null ? "Completa el importe" : <PrivateAmount>{formatMoney(estimatedProfit)}</PrivateAmount>}</strong><small>{selected?.costPending ? "Podrás registrar el costo después en el historial; hasta entonces la ganancia quedará incompleta." : "Importe final menos costo; no incluye otros gastos."}</small>{breakdown?.belowCost && <small className="private-note below-cost">El importe está por debajo del costo.</small>}</div>
    {error && <div className="alert" role="alert">{error}</div>}
    <button ref={submitButton} className="button" disabled={pending || !selected}>{pending ? "Registrando venta…" : breakdown ? `Registrar venta · ${formatMoney(breakdown.totalCents)}` : "Registrar venta"}</button>
    <dialog ref={dialog} className="share-dialog sale-review" aria-labelledby={titleId}
      onCancel={(event) => { if (saving.current) event.preventDefault(); }}
      onClose={() => { setReview(null); setReviewError(""); submitButton.current?.focus(); }}>
      {review && <div className="stack">
        <div><p className="kicker">Confirmar venta</p><h2 id={titleId}>¿Vendes esta pieza?</h2></div>
        <SelectedPiece piece={review.piece} showPrice={false} />
        <dl className="sale-review-lines">
          <div><dt>Precio publicado</dt><dd>{formatMoney(review.piece.priceCents)}</dd></div>
          {review.breakdown.discountCents > 0 && <div><dt>Descuento</dt><dd>−{formatMoney(review.breakdown.discountCents)}</dd></div>}
          {review.breakdown.surchargeCents > 0 && <div><dt>Arriba del publicado</dt><dd>+{formatMoney(review.breakdown.surchargeCents)}</dd></div>}
          <div className="sale-review-total"><dt>Importe a cobrar</dt><dd>{formatMoney(review.breakdown.totalCents)}</dd></div>
          <div><dt>Medio de pago</dt><dd>{review.method}</dd></div>
          <div><dt>Ganancia estimada</dt><dd>{review.breakdown.profitCents === null ? "Pendiente · falta el costo" : <PrivateAmount>{formatMoney(review.breakdown.profitCents)}</PrivateAmount>}</dd></div>
        </dl>
        {review.breakdown.belowCost && <p className="private-note below-cost">El importe está por debajo del costo.</p>}
        <p className="hint">La pieza saldrá del catálogo al sincronizarse. Elegir el medio no confirma que recibiste el dinero.</p>
        {reviewError && <div className="alert" role="alert">{reviewError}</div>}
        <button type="button" className="button" disabled={pending} onClick={() => void confirmSale()}>{pending ? "Registrando venta…" : `Confirmar venta · ${formatMoney(review.breakdown.totalCents)}`}</button>
        <button type="button" className="button secondary" disabled={pending} onClick={closeReview}>Cancelar, no vender</button>
      </div>}
    </dialog>
  </form>;
}

function priceDifference(breakdown: SaleBreakdown | null) {
  if (!breakdown) return "";
  if (breakdown.discountCents > 0) return `Descuento de ${formatMoney(breakdown.discountCents)} sobre el precio publicado.`;
  if (breakdown.surchargeCents > 0) return `${formatMoney(breakdown.surchargeCents)} arriba del precio publicado.`;
  return "Igual al precio publicado.";
}

function SelectedPiece({ piece, showPrice = true }: { piece: SalePiece; showPrice?: boolean }) {
  const summary = pieceSummary(piece);
  // key reinicia el estado de error de la foto al cambiar de pieza.
  return <section className="sale-preview" aria-label="Pieza que vas a vender" aria-live="polite">
    <ProductPhoto key={piece.id} src={piece.photoPath} name={piece.name} />
    <div><strong>{piece.name}</strong><span>{summary.identity}</span><span>{summary.condition}</span>{showPrice && <span className="sale-preview-price">{summary.price}</span>}</div>
  </section>;
}

function toCents(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
