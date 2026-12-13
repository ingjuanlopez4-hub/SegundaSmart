"use client";
import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { type Listing, shareMessage, whatsappUrl } from "@/lib/product-share";

import { formatMoney } from "@/lib/money";
import { PublicationAssistant } from "./PublicationAssistant";
import type { Channel } from "@/lib/publication";

type Props = { listing: Listing; productId?: string } & (
  { url: string; demoPhoto?: never } | { url?: never; demoPhoto: string }
);
type State = "loading" | "ready" | "unavailable" | "failed";
export function ProductShare({ listing, url, demoPhoto, productId }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button share-trigger"
        onClick={() => setOpen(true)}
      >
        {productId ? "Crear publicación" : url ? "Compartir por WhatsApp" : "Vista previa"}
      </button>
      {open && (
        <Composer
          listing={listing}
          productId={productId}
          url={url}
          demoPhoto={demoPhoto}
          close={() => setOpen(false)}
        />
      )}
    </>
  );
}

function Composer({
  productId,
  listing,
  url,
  demoPhoto,
  close,
}: {
  productId?: string;
  listing: Listing;
  url?: string;
  demoPhoto?: string;
  close: () => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const assisted = !!productId || !!demoPhoto;
  const [channel, setChannel] = useState<Channel>("WhatsApp");
  const [edits, setEdits] = useState<Partial<Record<Channel, string>>>({});
  const [review, setReview] = useState<Partial<Record<Channel, boolean>>>({});
  const description = edits[channel] ?? listing.description;
  const needsReview = review[channel] === true;
  const whatsapp = channel === "WhatsApp";
  function update(text: string, generated = false) {
    setEdits(previous => ({ ...previous, [channel]: text }));
    if (generated || review[channel] !== undefined)
      setReview(previous => ({ ...previous, [channel]: true }));
    setNotice("");
    setManual(false);
  }
  const [state, setState] = useState<State>(url ? "loading" : "ready");
  const [file, setFile] = useState<File>();
  const [photo, setPhoto] = useState(demoPhoto);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [manual, setManual] = useState(false);
  const message = shareMessage(listing, description, url ?? "");
  const endpoint = url ? new URL(url).pathname + "/foto" : "";
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  useEffect(() => {
    if (!endpoint) return;
    let active = true;
    let objectUrl: string | undefined;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    async function load() {
      try {
        const response = await fetch(endpoint, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!active) return;
        if (response.status === 410) {
          setState("unavailable");
          return;
        }
        if (!response.ok) throw new Error();
        const blob = await response.blob();
        if (!active) return;
        if (blob.type !== "image/jpeg" || !blob.size) throw new Error();
        objectUrl = URL.createObjectURL(blob);
        setPhoto(objectUrl);
        const image = new File([blob], "pieza.jpg", { type: "image/jpeg" });
        if (navigator.canShare?.({ files: [image] })) setFile(image);
        setState("ready");
      } catch {
        if (active) setState("failed");
      } finally {
        clearTimeout(timeout);
      }
    }
    void load();
    return () => {
      active = false;
      controller.abort();
      clearTimeout(timeout);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [endpoint, attempt]);

  async function act(action: "copy" | "whatsapp" | "native") {
    if (!url || busy || needsReview || !description.trim()) return;
    setBusy(true);
    setNotice("");
    setManual(false);
    try {
      const check = await fetch(endpoint, {
        method: "HEAD",
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!dialog.current?.open) return;
      if (check.status === 410) {
        setState("unavailable");
        return;
      }
      if (!check.ok) throw new Error();
      const latest = check.headers.get("X-Price-Cents");
      if (latest && !listing.title.endsWith(" · " + formatMoney(Number(latest)) + " MXN")) {
        setNotice("El precio cambió. Actualiza la página antes de compartir.");
        return;
      }
      if (action === "whatsapp") {
        window.location.assign(whatsappUrl(message));
      } else if (action === "native" && file) {
        try {
          await navigator.share({ files: [file], text: message });
        } catch (error) {
          if (!(error instanceof DOMException && error.name === "AbortError"))
            setNotice(
              "No se pudo adjuntar la foto. Descárgala y copia el mensaje.",
            );
        }
      } else {
        try {
          await navigator.clipboard.writeText(message);
          setNotice("Mensaje copiado.");
        } catch {
          setManual(true);
        }
      }
    } catch {
      setNotice(
        "No pudimos verificar la disponibilidad. Revisa tu conexión y vuelve a intentar.",
      );
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || needsReview || !description.trim() || state === "loading";
  return (
    <dialog
      className={assisted ? "share-dialog assisted" : "share-dialog"}
      aria-labelledby={title}
      ref={dialog}
      onCancel={close}
    >
      <div className="share-top">
        <h2 id={title}>{assisted ? "Preparar publicación" : "Vista previa de WhatsApp"}</h2>
        <button
          className="link-button"
          type="button"
          aria-label="Cerrar vista previa"
          onClick={() => {
            dialog.current?.close();
            close();
          }}
        >
          Cerrar
        </button>
      </div>
      <div className="share-body">
        {state === "unavailable" ? (
          <p className="alert" role="alert">
            Esta pieza ya no está disponible. Actualiza el inventario o el
            catálogo.
          </p>
        ) : (
          <>
            <div className="share-preview">
              {photo && (
                <Image
                  alt={listing.title}
                  src={photo}
                  width={360}
                  height={360}
                  unoptimized
                />
              )}
              {state === "loading" && (
                <p role="status">Preparando fotografía…</p>
              )}
              {state === "failed" && (
                <div role="alert">
                  No pudimos cargar la foto. Puedes compartir el texto y el
                  enlace.{" "}
                  <button
                    type="button"
                    className="link-button"
                    onClick={() => {
                      setState("loading");
                      setAttempt((n) => n + 1);
                    }}
                  >
                    Reintentar foto
                  </button>
                </div>
              )}
              <h3>{listing.title}</h3>
              {assisted && <fieldset className="publication-panel" disabled={busy}>
                <legend>Canal de publicación</legend>
                <PublicationAssistant
                  original={listing.description}
                  productId={productId}
                  channel={channel}
                  changeChannel={next => { setChannel(next); setNotice(""); setManual(false); }}
                  apply={text => update(text, true)}
                  unavailable={() => setState("unavailable")}
                />
              </fieldset>}
              <label className="field">
                Descripción para compartir
                <textarea
                  readOnly={busy}
                  value={description}
                  onChange={(e) => update(e.target.value)}
                  maxLength={1200}
                  required
                  rows={3}
                />
              </label>
              {!description.trim() && (
                <small role="alert">
                  Escribe una descripción antes de compartir.
                </small>
              )}
              {assisted && edits[channel] !== undefined && <button
                type="button" className="link-button" disabled={busy}
                onClick={() => {
                  setEdits(prev => ({ ...prev, [channel]: undefined }));
                  setReview(prev => ({ ...prev, [channel]: undefined }));
                  setManual(false);
                  setNotice("");
                }}
              >Restaurar descripción original</button>}
              <span>{listing.details}</span>
              {listing.defects && <span>{listing.defects}</span>}
              {url ? (
                <a href={url} title={url} target="_blank" rel="noreferrer">
                  Ver ficha pública
                </a>
              ) : (
                <small>En la tienda, aquí aparecerá el enlace público.</small>
              )}
            </div>
            {review[channel] !== undefined && <label className="publication-check">
              <input type="checkbox" checked={!needsReview} disabled={busy}
                onChange={() => { setReview(prev => ({ ...prev, [channel]: !needsReview })); setManual(false); setNotice(""); }} />
              Revisé el texto y coincide con la pieza.
            </label>}
            {url ? (
              <>
                <small className="muted">
                  {whatsapp ? "Revisa el texto y elige el chat en WhatsApp. La miniatura depende de WhatsApp."
                    : `Copia el texto y descarga la foto. Revisa la publicación en ${channel} antes de publicarla.`}
                </small>
                <span role="status">
                  {busy ? "Verificando disponibilidad…" : notice}
                </span>
                <button
                  className="button"
                  type="button"
                  disabled={disabled}
                  onClick={() => act(whatsapp ? "whatsapp" : "copy")}
                >
                  {whatsapp ? "Abrir WhatsApp" : "Copiar para " + channel}
                </button>
                {file && (
                  <button
                    className="button secondary"
                    type="button"
                    disabled={disabled}
                    onClick={() => act("native")}
                  >
                    Compartir con foto desde el celular
                  </button>
                )}
                <div className="cluster">
                  {whatsapp && <button
                    type="button"
                    className="link-button"
                    disabled={disabled}
                    onClick={() => act("copy")}
                  >
                    Copiar mensaje
                  </button>}
                  {photo && (
                    <a className="text-link" href={photo} download="pieza.jpg">
                      Descargar foto
                    </a>
                  )}
                </div>
                {manual && (
                  <label className="field">
                    Selecciona el texto para copiarlo
                    <textarea
                      readOnly
                      value={message}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                )}
              </>
            ) : (
              <p className="muted">
                Demo privada. Puedes ensayar el mensaje sin publicar la pieza ni
                abrir WhatsApp.
              </p>
            )}
          </>
        )}
      </div>
    </dialog>
  );
}
