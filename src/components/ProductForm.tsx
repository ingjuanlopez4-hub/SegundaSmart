"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { PHOTO_ACCEPT, moveIntoInput, photoProblem } from "@/lib/photo-choice";
import { formatMoney } from "@/lib/money";
import { newRequestKey } from "@/lib/request-key";
import { aiSchema, productSchema, requestKey as requestKeySchema } from "@/lib/validation";
import { SuggestionProposal, type Proposal } from "./SuggestionProposal";
import { collectFieldErrors, FieldError, fieldErrorProps, focusFirstError, type FieldErrors } from "./form-errors";

type Option = { id: string; name: string; cost: string; left: number };

/** Pieza existente que se edita; importes en pesos como texto para los campos. */
export type EditableProduct = {
  id: string; version: string; name: string; category: string; condition: string; defects: string;
  description: string; cost: string; costPending: boolean; price: string; suggestedPrice: string; photoPath: string; baleName: string | null;
};

export function ProductForm({ lots = [], initial, product }: { lots?: Option[]; initial?: Option; product?: EditableProduct }) {
  const editing = Boolean(product);
  const [lot, setLot] = useState(initial);
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [aiPending, setAiPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState("");
  const [photoError, setPhotoError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const suggestionRequest = useRef<AbortController | null>(null);
  const saving = useRef(false);
  // Una clave por alta: si la respuesta se pierde, reintentar no duplica la pieza.
  const requestKey = useRef("");
  // Foto de la cámara que el navegador no permitió pasar al campo principal.
  const cameraPhoto = useRef<File | null>(null);
  const [condition, setCondition] = useState(product?.condition ?? "Buen estado");
  const [cost, setCost] = useState(product?.cost ?? initial?.cost ?? "");
  const [costPending, setCostPending] = useState(product?.costPending ?? false);
  const [price, setPrice] = useState(product?.price ?? "");
  const [suggestedPrice, setSuggestedPrice] = useState(product?.suggestedPrice ?? "");
  const [suggestedRange, setSuggestedRange] = useState<{ min: string; max: string; explanation: string } | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const descriptionField = useRef<HTMLTextAreaElement>(null);
  const proposalCard = useRef<HTMLDivElement>(null);
  const proposalShown = Boolean(proposal);
  // Al llegar una sugerencia, se muestra la propuesta sin mover el foco.
  useEffect(() => {
    if (proposalShown) proposalCard.current?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [proposalShown, proposal?.description]);

  const costCents = toCents(cost);
  const priceCents = toCents(price);
  const estimatedProfit = !costPending && costCents !== null && priceCents !== null ? priceCents - costCents : null;
  // Las piezas de paca reciben su costo de la paca: no pueden quedar pendientes.
  const canLeaveCostPending = !lot && !product?.baleName;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => () => { suggestionRequest.current?.abort(); suggestionRequest.current = null; }, []);

  function cancelSuggestion() {
    suggestionRequest.current?.abort();
    suggestionRequest.current = null;
    setAiPending(false);
    setNotice("Sugerencia cancelada. Puedes completar y guardar la pieza manualmente.");
  }

  function showPhoto(file: File | undefined, input: HTMLInputElement): boolean {
    if (!file) return false;
    const problem = photoProblem(file);
    if (problem) {
      setPhotoError(problem);
      setPreview("");
      input.value = "";
      return false;
    }
    setPhotoError("");
    setPreview(URL.createObjectURL(file));
    return true;
  }

  function selectPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    cameraPhoto.current = null;
    if (!file) { setPreview(""); setPhotoError(""); return; }
    showPhoto(file, event.target);
  }

  function takePhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const camera = event.target;
    const file = camera.files?.[0];
    // Cancelar la cámara conserva la foto que ya estaba elegida.
    if (!file) return;
    const main = camera.form?.elements.namedItem("photo") as HTMLInputElement | null;
    if (showPhoto(file, camera) && main) {
      if (moveIntoInput(file, main)) cameraPhoto.current = null;
      else { main.value = ""; cameraPhoto.current = file; }
    } else if (main) {
      main.value = ""; cameraPhoto.current = null;
    }
    camera.value = "";
  }

  async function generate(form: HTMLFormElement) {
    if (suggestionRequest.current || saving.current) return;
    setError(""); setNotice("");
    const data = new FormData(form);
    const requiredForSuggestion = ["name", "category", "cost"] as const;
    // Sin costo (vacío o pendiente) solo se sugiere la descripción.
    const sentCost = costPending ? "" : String(data.get("cost") ?? "");
    const input = aiSchema.safeParse({ ...Object.fromEntries(data), cost: sentCost });
    const missing = input.success ? undefined : String(input.error.issues[0]?.path[0]);
    if (missing) {
      const field = form.elements.namedItem(missing) as HTMLInputElement;
      setError(`Revisa ${missing === "name" ? "el nombre (al menos 2 caracteres)" : missing === "category" ? "la categoría (al menos 2 caracteres)" : "el costo (de 0 a 1,000,000 MXN, con hasta 2 decimales)"} antes de crear una sugerencia.`);
      field.focus();
      return;
    }
    const controller = new AbortController();
    suggestionRequest.current = controller;
    setAiPending(true);
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch("/api/ai/sugerir", { method: "POST", signal: controller.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: data.get("name"), category: data.get("category"), condition: data.get("condition"), cost: sentCost }) });
      const result = (await response.json()) as { description?: string; suggestedPrice?: string; suggestedMin?: string; suggestedMax?: string; explanation?: string; source?: string; error?: string };
      if (controller.signal.aborted || suggestionRequest.current !== controller || saving.current) return;
      if (!response.ok) throw new Error(result.error ?? "No se pudo crear la sugerencia");
      const currentData = new FormData(form);
      if ([...requiredForSuggestion, "condition"].some((name) => currentData.get(name) !== data.get(name))) {
        setNotice("Los datos de la pieza cambiaron. Pide otra sugerencia para usar la información actual.");
        return;
      }
      if (!result.description) throw new Error("Sugerencia vacía");
      // La sugerencia nunca borra lo escrito: solo llena campos vacíos y ofrece el resto.
      const description = form.elements.namedItem("description") as HTMLTextAreaElement;
      const descriptionApplied = !description.value.trim();
      if (descriptionApplied) description.value = result.description;
      const currentPrice = form.elements.namedItem("price") as HTMLInputElement;
      const priceApplied = Boolean(result.suggestedPrice) && !currentPrice.value;
      if (result.suggestedPrice) setSuggestedPrice(result.suggestedPrice);
      if (priceApplied) setPrice(result.suggestedPrice ?? "");
      const range = result.suggestedMin && result.suggestedMax && result.explanation ? { min: result.suggestedMin, max: result.suggestedMax, explanation: result.explanation } : undefined;
      setSuggestedRange(range ?? null);
      setProposal({ source: result.source === "ai" ? "ai" : "local", description: result.description, price: result.suggestedPrice, range, descriptionApplied, priceApplied });
    } catch {
      if (suggestionRequest.current === controller) setError(controller.signal.aborted
        ? "La sugerencia tardó demasiado. Puedes reintentar o completar y guardar la pieza manualmente."
        : "No se pudo crear la sugerencia. Tus datos siguen aquí: reintenta o completa y guarda la pieza manualmente.");
    } finally {
      window.clearTimeout(timeout);
      if (suggestionRequest.current === controller) {
        suggestionRequest.current = null;
        setAiPending(false);
      }
    }
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving.current) return;
    const form = event.currentTarget;
    const another = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "another";
    const body = new FormData(form);
    if (cameraPhoto.current) body.set("photo", cameraPhoto.current);
    const input = productSchema.safeParse(Object.fromEntries(body));
    const errors = input.success ? {} : collectFieldErrors(input.error.issues);
    const photo = body.get("photo");
    // Al editar, la foto es opcional: sin archivo nuevo se conserva la actual.
    const keepPhoto = editing && photo instanceof File && photo.size === 0 && photo.name === "";
    const invalidPhoto = !keepPhoto && (!(photo instanceof File) || !["image/jpeg", "image/png", "image/webp"].includes(photo.type) || photo.size === 0 || photo.size > 5 * 1024 * 1024);
    const nextPhotoError = invalidPhoto ? photoError || "Agrega una fotografía JPG, PNG o WebP de hasta 5 MB, que no esté vacía." : "";
    setFieldErrors(errors);
    setPhotoError(nextPhotoError);
    if (!input.success || invalidPhoto) {
      setError(`Revisa los campos indicados antes de guardar ${editing ? "los cambios" : "la pieza"}.`);
      focusFirstError(form, { ...errors, ...(nextPhotoError ? { photo: nextPhotoError } : {}) });
      return;
    }
    // FormData includes the file and every field BEFORE pending disables controls.
    saving.current = true;
    suggestionRequest.current?.abort();
    suggestionRequest.current = null;
    setAiPending(false);
    setPending(true); setError(""); setNotice("");
    try {
      if (product) body.set("version", product.version);
      else body.set("requestKey", requestKeySchema.parse(requestKey.current ||= newRequestKey()));
      const response = await fetch(product ? `/api/productos/${product.id}` : "/api/productos", { method: product ? "PATCH" : "POST", body });
      const data = (await response.json().catch(() => ({}))) as { error?: string; reused?: boolean };
      // La clave ya creó otra pieza: el siguiente guardado será un alta nueva.
      if (data.reused) requestKey.current = "";
      if (!response.ok) throw new Error(data.error ?? (product ? "No se pudieron guardar los cambios" : "No se pudo guardar el producto"));
      if (product) {
        router.push(`/app/inventario?editado=1#producto-${product.id}`); router.refresh();
        return;
      }
      if (another) {
        window.location.replace("/app/productos/nuevo?otra=1" + (lot ? "&paca=" + lot.id : ""));
        return;
      }
      router.push("/app/inventario?creado=1"); router.refresh();
    } catch (cause) { setError(cause instanceof Error && cause.message !== "Failed to fetch" ? cause.message : "No se pudo conectar. Tus datos siguen aquí: revisa la conexión y reintenta."); saving.current = false; setPending(false); }
  }

  return <form className="intake-form stack" onSubmit={submit} noValidate aria-busy={pending}>
    <fieldset className="form-section" disabled={pending}><legend><span>1</span><strong>Conoce la pieza</strong><small>Fotografía y detalles que la hacen única</small></legend><div className="form-section-body form-grid">
      <div className="field photo-field full"><label htmlFor="photo">Fotografía principal</label><div className={`photo-input ${preview || product ? "has-preview" : ""}`}>{preview || product ? <Image src={preview || product!.photoPath} alt={preview ? "Vista previa de la pieza" : "Fotografía actual de la pieza"} fill sizes="(max-width: 760px) 100vw, 45vw" unoptimized /> : <div><span aria-hidden="true">+</span><strong>Toma o elige una foto</strong><small>La imagen será la portada del catálogo</small></div>}<input id="photo" name="photo" type="file" accept={PHOTO_ACCEPT} required={!editing} aria-invalid={Boolean(photoError)} aria-describedby={`photo-hint${photoError ? " photo-error" : ""}`} onChange={selectPhoto} /></div><div className="photo-sources">
        <label className="button secondary photo-source"><input className="sr-only" type="file" accept={PHOTO_ACCEPT} capture="environment" disabled={pending} aria-describedby="photo-hint" onChange={takePhoto} />Tomar foto</label>
        <label className="button secondary photo-source" htmlFor="photo">Elegir de galería</label>
      </div><span className="hint" id="photo-hint">JPG, PNG o WebP; máximo 5 MB.{preview ? " Toca la foto o usa los botones para cambiarla." : product && " Toca la foto o usa los botones para reemplazarla; si no eliges otra, se conserva la actual."}</span>{photoError && <span className="field-error" id="photo-error" role="alert">{photoError}</span>}</div>
      <div className="field"><label htmlFor="name">Nombre de la pieza</label><input id="name" name="name" defaultValue={product?.name} required minLength={2} maxLength={120} placeholder="Ej. Cámara instantánea" {...fieldErrorProps(fieldErrors, "name")} /><FieldError errors={fieldErrors} name="name" /></div>
      <div className="field"><label htmlFor="category">Categoría</label><input id="category" name="category" defaultValue={product?.category} required minLength={2} maxLength={60} placeholder="Ej. Fotografía" {...fieldErrorProps(fieldErrors, "category")} /><FieldError errors={fieldErrors} name="category" /></div>
      <div className="field full"><label htmlFor="condition">Estado físico</label><select id="condition" name="condition" required value={condition} onChange={(event) => setCondition(event.target.value)} {...fieldErrorProps(fieldErrors, "condition")}><option>Como nuevo</option><option>Buen estado</option><option>Con detalles</option></select><FieldError errors={fieldErrors} name="condition" /></div>
      <div className="field full"><label htmlFor="defects">Defectos o detalles visibles {condition !== "Con detalles" && <span className="muted">(opcional)</span>}</label><textarea id="defects" name="defects" defaultValue={product?.defects} required={condition === "Con detalles"} maxLength={600} {...fieldErrorProps(fieldErrors, "defects", "defects-hint")} placeholder="Ej. Rasguño de 2 cm en el costado; funciona correctamente." /><span className="hint" id="defects-hint">Si eliges “Con detalles”, describe aquí lo que la persona compradora debe saber.</span><FieldError errors={fieldErrors} name="defects" /></div>
    </div></fieldset>
    <fieldset className="form-section" disabled={pending}><legend><span>2</span><strong>Valor</strong><small>Lo que pagaste y lo que quieres recibir</small></legend><div className="form-section-body form-grid">
      {product?.baleName && <p className="hint full">Pieza de la paca <strong>{product.baleName}</strong>: el costo lo asigna la paca y no se edita aquí.</p>}
      {!product && lots.length > 0 && <div className="field full">
        <label htmlFor="baleId">Paca (opcional)</label>
        <select id="baleId" name="baleId" value={lot?.id ?? ""} onChange={event => {
          const selected = lots.find(option => option.id === event.target.value);
          setLot(selected);
          setCost(selected?.cost ?? "");
          if (selected) setCostPending(false);
          if (aiPending) cancelSuggestion();
        }}>
          <option value="">Sin paca · costo individual</option>
          {lots.map(option => <option key={option.id} value={option.id}>{option.name} · {option.left} por registrar</option>)}
        </select>
        {lot && <small>El costo se distribuye entre todas las prendas de la paca.</small>}
      </div>}
      <div className="field"><label htmlFor="cost">Costo (MXN)</label><input id="cost" name="cost" type="number" inputMode="decimal" min="0" max="1000000" step="0.01" required={!costPending} disabled={costPending} placeholder={costPending ? "Pendiente" : "0.00"} readOnly={!!lot || !!product?.baleName} value={cost} onChange={(event) => setCost(event.target.value)} {...fieldErrorProps(fieldErrors, "cost", canLeaveCostPending ? "cost-pending-hint" : undefined)} /><FieldError errors={fieldErrors} name="cost" />
        {canLeaveCostPending && <><label className="check-field"><input type="checkbox" name="costPending" checked={costPending} onChange={(event) => { setCostPending(event.target.checked); if (event.target.checked) setCost(""); setFieldErrors((current) => { const next = { ...current }; delete next.cost; return next; }); }} />Aún no sé el costo</label>
        <span className="hint" id="cost-pending-hint">{costPending ? "Podrás registrarlo después desde el inventario o el historial de ventas. Mientras tanto, su ganancia quedará incompleta." : "Márcalo si recibiste la pieza sin precio de compra."}</span></>}</div>
      <div className="field"><label htmlFor="price">Precio de venta (MXN)</label><input id="price" name="price" type="number" inputMode="decimal" min="0.01" max="1000000" step="0.01" required placeholder="0.00" value={price} onChange={(event) => setPrice(event.target.value)} {...fieldErrorProps(fieldErrors, "price")} /><FieldError errors={fieldErrors} name="price" /></div>
      <div className="field full"><label htmlFor="suggestedPrice">Precio orientativo (MXN)</label><input id="suggestedPrice" name="suggestedPrice" type="number" inputMode="decimal" min="0" max="1000000" step="0.01" placeholder="Se completa al pedir una sugerencia" value={suggestedPrice} onChange={(event) => setSuggestedPrice(event.target.value)} {...fieldErrorProps(fieldErrors, "suggestedPrice", "suggestedPrice-hint")} /><span className="hint" id="suggestedPrice-hint">Es una referencia editable, no una tasación, y no cambia tu precio final.</span><FieldError errors={fieldErrors} name="suggestedPrice" />{suggestedRange && <div className="estimate-note" role="status"><strong>Rango orientativo: ${suggestedRange.min}–${suggestedRange.max} MXN</strong><span>{suggestedRange.explanation}</span></div>}</div>
      <div className="field full"><div className="estimate-note" aria-live="polite"><span>Ganancia estimada al precio de venta</span><strong>{costPending ? "Pendiente · falta el costo" : estimatedProfit === null ? "Completa costo y precio" : formatMoney(estimatedProfit)}</strong><small>Precio de venta menos costo; no incluye otros gastos.</small></div></div>
    </div></fieldset>
    <fieldset className="form-section" disabled={pending}><legend><span>3</span><strong>Ficha publicable</strong><small>El texto que verá quien abra tu catálogo</small></legend><div className="form-section-body">
      <div className="field"><label htmlFor="description">Descripción</label><textarea ref={descriptionField} id="description" name="description" defaultValue={product?.description} required minLength={10} maxLength={1200} placeholder="Describe materiales, medidas y detalles visibles." {...fieldErrorProps(fieldErrors, "description")} /><FieldError errors={fieldErrors} name="description" /></div>
    </div></fieldset>
    {proposal && <div ref={proposalCard} className="suggestion-anchor"><SuggestionProposal proposal={proposal} disabled={pending}
      onUseDescription={() => {
        const field = descriptionField.current;
        if (!field) return;
        const previousDescription = field.value;
        field.value = proposal.description;
        setProposal({ ...proposal, descriptionApplied: true, previousDescription });
        field.focus();
      }}
      onUndoDescription={() => {
        const field = descriptionField.current;
        if (!field || proposal.previousDescription === undefined) return;
        field.value = proposal.previousDescription;
        setProposal({ ...proposal, descriptionApplied: false, previousDescription: undefined });
        field.focus();
      }}
      onUsePrice={() => { if (proposal.price) { setPrice(proposal.price); setProposal({ ...proposal, priceApplied: true }); } }}
      onClose={() => setProposal(null)} /></div>}
    {error && <div className="alert" role="alert">{error}</div>}{notice && <div className="alert success" role="status">{notice}</div>}
    <div className="form-actions">{aiPending ? <button type="button" className="button secondary" onClick={cancelSuggestion}>Cancelar sugerencia</button> : <button type="button" className="button secondary" disabled={pending} onClick={(event) => generate(event.currentTarget.form!)}>{costPending ? "Sugerir descripción" : "Sugerir texto y precio"}</button>}<button className="button" disabled={pending}>{editing ? (pending ? "Guardando cambios…" : "Guardar cambios") : (pending ? "Guardando pieza…" : "Guardar pieza")}</button>{product ? <Link className="button secondary full" href={`/app/inventario#producto-${product.id}`} aria-disabled={pending} onClick={(event) => { if (pending) event.preventDefault(); }}>Cancelar y volver</Link> : <button className="button secondary full" value="another" disabled={pending}>Guardar y agregar otra</button>}<span className="hint full" role="status">{aiPending ? "Creando sugerencia… Puedes seguir editando o guardar sin esperar." : "La sugerencia es opcional. Tú decides el texto y el precio final."}</span></div>
  </form>;
}

function toCents(value: string): number | null {
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  return Math.round(Number(value) * 100);
}
