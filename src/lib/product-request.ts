import { createHash } from "node:crypto";

/**
 * Resumen de un alta: datos ya validados, paca y bytes de la foto. Un reintento
 * con la misma clave y el mismo resumen recupera la pieza creada; con otro
 * resumen se trata de otra pieza y se rechaza en lugar de devolver la anterior.
 */
export function productFingerprint(input: Record<string, unknown>, baleId: string | undefined, photo: Uint8Array) {
  const photoHash = createHash("sha256").update(photo).digest("hex");
  const fields = Object.keys(input).sort().map((key) => [key, input[key] ?? null]);
  return createHash("sha256").update(JSON.stringify({ fields, baleId: baleId ?? null, photoHash })).digest("hex");
}

export const REQUEST_REUSED = "Esta alta ya se guardó con otros datos o con otra foto. Revisa la pieza en Inventario. Si es una pieza distinta, vuelve a guardar.";

/** Respuesta para una clave ya usada: misma pieza (200) u otra pieza (409). */
export function replayProductRequest(previous: { productId: string; fingerprint: string }, fingerprint: string) {
  if (previous.fingerprint !== fingerprint) {
    return Response.json({ error: REQUEST_REUSED, id: previous.productId, reused: true }, { status: 409 });
  }
  return Response.json({ id: previous.productId, repeated: true }, { status: 200 });
}
