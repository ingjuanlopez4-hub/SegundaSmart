import { reportZone } from "@/lib/report-day";
import { costCompletion, PAYMENT_METHODS } from "@/lib/validation";
import { Suggestion } from "./Suggestion";
import { useId, useRef, useState } from "react";
import { type Piece, type Change, demoBalance, movementSchema, dealSchema, demoCostProblem, draftSchema } from "@/lib/demo";
import { formatMoney, pesosToCents } from "@/lib/money";
import { ProductPhoto } from "@/components/ProductPhoto";
import { SaleReviewDialog } from "@/components/SaleReviewDialog";
import { priceDifferenceText, saleBreakdown } from "@/lib/sale-piece";

export const mx = (cents: number) => formatMoney(cents).replace(/\.00$/, "");
type Props = {
  busy: boolean;
  cancel: () => void;
  commit: (change: Change, again?: boolean) => Promise<boolean | undefined> | void;
};
export function Sale({
  piece: p,
  hidden,
  busy,
  cancel,
  commit,
}: Props & { piece: Piece; hidden: boolean }) {
  const [amount, setAmount] = useState(String(p.price / 100));
  const [method, setMethod] = useState("");
  const [review, setReview] = useState<{ amount: string; method: "Efectivo" | "Transferencia" } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const submitButton = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const deal = dealSchema.safeParse({ amount, method });
  const cents = pesosToCents(amount);
  const valid = cents > 0 && cents <= 100000000;
  // Mismo desglose que la app: la demo guarda el costo en null cuando está pendiente.
  const asSale = { priceCents: p.price, costCents: p.cost ?? 0, costPending: p.cost === null };
  const breakdown = saleBreakdown(asSale, valid ? cents : null);
  const reviewed = review ? saleBreakdown(asSale, pesosToCents(review.amount)) : null;
  return (
    <form
      className="stack panel"
      onSubmit={(e) => {
        e.preventDefault();
        if (!deal.success || busy) return;
        // Confirmación igual a la de la app: valores fijados al abrir y Cancelar explícito.
        setReview({ amount, method: deal.data.method });
        dialog.current?.showModal();
      }}
    >
      <div className="demo-item">
        <ProductPhoto src={p.photo} name={p.name} />
        <div>
          <h2>{p.name}</h2>
          {p.code} · Talla {p.size || "sin indicar"}
          <br />
          Publicado · {mx(p.price)}
        </div>
      </div>
      <label className="field">
        Precio final (MXN)
        <input
          autoComplete="off"
          required
          type="number"
          inputMode="decimal"
          step=".01"
          min=".01"
          max="1000000"
          value={amount}
          aria-describedby="demo-amount-difference"
          onChange={(e) => setAmount(e.target.value)}
        />
        <small className="hint" id="demo-amount-difference" aria-live="polite">
          {priceDifferenceText(breakdown, mx)}
        </small>
      </label>
      {breakdown && (
        <div className="breakdown" aria-live="polite">
          {breakdown.discountCents > 0 && (
            <div>
              Descuento <strong>{mx(breakdown.discountCents)}</strong>
            </div>
          )}
          {breakdown.surchargeCents > 0 && (
            <div>
              Arriba del publicado <strong>{mx(breakdown.surchargeCents)}</strong>
            </div>
          )}
          {!hidden && (
            <>
              <div>
                Costo{" "}
                <strong>
                  {p.cost === null ? "Costo pendiente" : mx(p.cost)}
                </strong>
              </div>
              <div>
                Ganancia bruta{" "}
                <strong>
                  {breakdown.profitCents === null ? "Incompleta" : mx(breakdown.profitCents)}
                </strong>
              </div>
              {breakdown.belowCost && (
                <div className="below-cost">El importe está por debajo del costo.</div>
              )}
            </>
          )}
        </div>
      )}
      <fieldset>
        <legend>Medio de pago</legend>
        <div className="choices">
          {["Efectivo", "Transferencia"].map((m) => (
            <label key={m}>
              <input
                type="radio"
                name="method"
                required
                checked={method === m}
                onChange={() => setMethod(m)}
              />
              {m}
            </label>
          ))}
        </div>
        <small className="muted">
          Elegir el medio no confirma la recepción del dinero.
        </small>
      </fieldset>
      <button ref={submitButton} className="button" disabled={busy || !valid}>
        {"Registrar venta" + (breakdown ? " · " + mx(breakdown.totalCents) : "")}
      </button>
      <button
        className="button secondary"
        disabled={busy}
        type="button"
        onClick={cancel}
      >
        Volver al inventario
      </button>
      <SaleReviewDialog
        dialog={dialog}
        titleId={titleId}
        money={mx}
        pending={busy}
        error=""
        catalogNote="La pieza saldrá del catálogo de prueba al confirmar."
        piece={
          <div className="demo-item">
            <ProductPhoto src={p.photo} name={p.name} />
            <div>
              <strong>{p.name}</strong>
              <br />
              <small>{p.code} · Talla {p.size || "sin indicar"}</small>
            </div>
          </div>
        }
        priceCents={p.price}
        breakdown={reviewed}
        method={review?.method ?? ""}
        profit={hidden ? "••••" : reviewed?.profitCents == null ? "Pendiente · falta el costo" : mx(reviewed.profitCents)}
        belowCostNote={hidden ? null : <p className="below-cost">El importe está por debajo del costo.</p>}
        onConfirm={async () => {
          if (!review || busy) return;
          const saved = await commit({ type: "sell", piece: p, deal: review });
          // Si no se guardó, se cierra para que se vea el error de la página.
          if (!saved) dialog.current?.close();
        }}
        onCancel={() => { if (!busy) dialog.current?.close(); }}
        onClose={() => { setReview(null); submitButton.current?.focus(); }}
      />
    </form>
  );
}

export function Intake({
  piece,
  batch,
  busy,
  cancel,
  commit,
}: Props & { piece?: Piece; batch: string }) {
  const [photo, setPhoto] = useState(piece?.photo ?? "");
  const [name, setName] = useState(piece?.name ?? "");
  const [description, setDescription] = useState(piece?.description ?? "");
  // Una pieza guardada sin costo vuelve a abrirse con la casilla marcada.
  const [costPending, setCostPending] = useState(piece ? piece.cost === null : false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  function choose(file?: File) {
    if (!file) return;
    setPhoto("");
    setError("");
    if (
      !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
      !file.size ||
      file.size > 5242880
    ) {
      setError("Elige una foto JPG, PNG o WebP de hasta 5 MB.");
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 800 / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas
          .getContext("2d")!
          .drawImage(img, 0, 0, canvas.width, canvas.height);
        setPhoto(canvas.toDataURL("image/jpeg", 0.8));
        setReading(false);
      };
      img.onerror = failed;
      img.src = String(reader.result);
    };
    function failed() {
      setReading(false);
      setError("No pudimos leer la foto. Elige otra.");
    }
    reader.onerror = failed;
    reader.readAsDataURL(file);
  }
  return (
    <form
      className="stack panel"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = new FormData(e.currentTarget);
        const draft = {
          name: String(fields.get("name")),
          size: String(fields.get("size")),
          batch: String(fields.get("batch")),
          description: String(fields.get("description")),
          price: String(fields.get("price")),
          cost: costPending ? "" : String(fields.get("cost") ?? ""),
          photo,
        };
        const costProblem = demoCostProblem(draft.cost, costPending);
        if (costProblem) {
          setError(costProblem);
          e.currentTarget.querySelector<HTMLInputElement>('input[name="cost"]')?.focus();
          return;
        }
        if (!draftSchema.safeParse(draft).success) {
          setError(
            "Comprueba la foto, el nombre (mínimo dos caracteres) y los importes.",
          );
          return;
        }
        setError("");
        commit(
          { type: "save", piece, draft },
          (e.nativeEvent as SubmitEvent).submitter?.id === "again",
        );
      }}
    >
      {photo && <ProductPhoto key={photo} src={photo} name="vista previa" />}
      <div className="choices">
        {["Cámara", "Galería"].map((label, i) => (
          <label key={label} className="button secondary picker">
            {label}
            <input
              type="file"
              disabled={reading || busy}
              accept="image/jpeg,image/png,image/webp"
              capture={i ? undefined : "environment"}
              onChange={(e) => {
                choose(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        ))}
      </div>
      <small role="status">
        {reading
          ? "Leyendo foto…"
          : "Usa fotos de prueba. Se guardan en este navegador hasta reiniciar."}
      </small>
      {photo.startsWith("data:") && (
        <Suggestion
          photo={photo}
          apply={(n, d) => {
            if (
              (name || description) &&
              !confirm("¿Reemplazar nombre y descripción por la sugerencia?")
            )
              return;
            setName(n);
            setDescription(d);
          }}
        />
      )}
      <label className="field">
        Nombre
        <input
          required
          name="name"
          minLength={2}
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <label className="field">
        Descripción
        <textarea
          name="description"
          maxLength={1200}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      <div className="choices">
        <label className="field">
          Talla
          <input name="size" maxLength={20} defaultValue={piece?.size} />
        </label>
        <label className="field">
          Paca
          <input
            name="batch"
            maxLength={60}
            defaultValue={piece?.batch ?? batch}
          />
        </label>
      </div>
      <div className="choices">
        <label className="field">
          Costo (MXN)
          <input
            key={String(costPending)}
            name="cost"
            type="number"
            inputMode="decimal"
            step=".01"
            min="0"
            max="1000000"
            disabled={costPending}
            placeholder={costPending ? "Pendiente" : undefined}
            defaultValue={!costPending && piece?.cost != null ? piece.cost / 100 : ""}
          />
        </label>
        <label className="field">
          Precio (MXN)
          <input
            required
            name="price"
            type="number"
            inputMode="decimal"
            step=".01"
            min=".01"
            max="1000000"
            defaultValue={piece ? piece.price / 100 : ""}
          />
        </label>
      </div>
      <label className="check-field">
        <input
          type="checkbox"
          name="costPending"
          checked={costPending}
          onChange={(e) => {
            setCostPending(e.target.checked);
            setError("");
          }}
        />
        Aún no sé el costo
      </label>
      <small>
        {costPending
          ? "Podrás registrarlo después al editar la pieza. Mientras tanto, su ganancia quedará incompleta."
          : "Márcalo si recibiste la pieza sin precio de compra."}
      </small>
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      <button className="button" disabled={reading || busy}>
        {busy ? "Guardando…" : "Guardar pieza"}
      </button>
      {!piece && (
        <button
          className="button secondary"
          id="again"
          disabled={reading || busy}
        >
          Guardar y agregar otra
        </button>
      )}
      <button
        className="link-button"
        type="button"
        disabled={busy}
        onClick={cancel}
      >
        Cancelar
      </button>
    </form>
  );
}

type ReviewProps = Pick<Props, "busy" | "commit"> & { piece: Piece; hidden: boolean };

export function DemoCost({ piece, hidden, busy, commit }: ReviewProps) {
  if (piece.cost !== null || hidden) return null;
  return <form className="cost-completion" onSubmit={e => {
    e.preventDefault();
    const cost = String(new FormData(e.currentTarget).get("cost"));
    const parsed = costCompletion.safeParse({ cost });
    if (!parsed.success) return;
    if (confirm(`¿Registrar ${mx(parsed.data.cost)} como costo de “${piece.name}” en la demo?`))
      void commit({ type: "cost", piece, cost });
  }}>
    <label>Completa el costo (MXN)
      <input name="cost" type="number" min="0" max="1000000" step="0.01" inputMode="decimal" required disabled={busy} />
    </label>
    <button className="button secondary" disabled={busy}>Guardar costo</button>
  </form>;
}

export function DemoReceipts({ piece, hidden, busy, commit }: ReviewProps) {
  const { net, due } = demoBalance(piece);
  const remaining = piece.sale!.amount - net;
  const [refund, setRefund] = useState(!remaining);
  const limit = refund ? net : remaining;
  if (hidden) return null;
  const records = [...(piece.movements ?? []), ...(piece.entries ?? [])].filter(m => m.amountCents);
  return <details className="sale-receipts">
    <summary>Cobrado neto · {mx(net)} · Ver movimientos</summary>
    <form onSubmit={e => {
      e.preventDefault();
      const result = movementSchema.safeParse(Object.fromEntries(new FormData(e.currentTarget)));
      if (!result.success || result.data.amount > limit) return;
      const { amount, method, kind } = result.data;
      if (confirm(`¿Simular un ${refund ? "reembolso" : "cobro"} de ${mx(amount)} por ${method.toLowerCase()}?`))
        void commit({ type: "movement", piece, movement: { amount: (amount / 100).toFixed(2), method, kind } });
    }}>
      <fieldset className="stack" disabled={busy}>
        <label className="field">Movimiento de prueba
          <select name="kind" value={refund ? "refund" : "payment"} onChange={e => setRefund(e.target.value === "refund")}>
            {remaining > 0 && <option value="payment">Registrar cobro</option>}
            {net > 0 && <option value="refund">Registrar reembolso</option>}
          </select>
        </label>
        <label className="field">Importe (MXN) · máximo {mx(limit)}
          <input key={String(refund)} name="amount" type="number" inputMode="decimal" min="0.01" max={limit / 100}
            step="0.01" required defaultValue={refund || !due ? "" : (due / 100).toFixed(2)} />
        </label>
        <label className="field">Medio de pago
          <select name="method" required defaultValue="">
            <option value="" disabled>Elige el medio</option>
            {PAYMENT_METHODS.map(method => <option key={method}>{method}</option>)}
          </select>
        </label>
        <button className="button" disabled={busy}>Confirmar movimiento</button>
      </fieldset>
    </form>
    {records.map((m, i) => <p key={i}>
      {new Date(m.createdAt).toLocaleDateString("es-MX", { timeZone: reportZone })} · {m.amountCents < 0 ? "Reembolso" : "Cobro"} {mx(Math.abs(m.amountCents))} {m.method}
    </p>)}
  </details>;
}
