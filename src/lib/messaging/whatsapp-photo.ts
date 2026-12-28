import { z } from "zod";
import { maxPhotoBytes } from "./adapter";

export const photoTimeoutMs = 10_000;

const media = z.object({
  id: z.string(), url: z.string().url(), mime_type: z.enum(["image/jpeg", "image/png"]),
  file_size: z.union([z.number(), z.string().regex(/^\d+$/).transform(Number)]).pipe(z.number().int().positive().max(maxPhotoBytes)),
});

// Content-Length puede faltar o medir bytes comprimidos. Contar también los bytes leídos.
async function readLimited(response: Response, limit: number, ...types: string[]) {
  const mime = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (response.status !== 200 || !mime || !types.includes(mime) || Number(response.headers.get("content-length")) > limit) {
    await response.body?.cancel();
    if (response.status !== 200) throw new Error("Medio no disponible");
    return null;
  }
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks, size);
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

export async function downloadWhatsAppPhoto(token: string, channel: string, id: string) {
  if (!/^\d{5,30}$/.test(channel) || !/^\d{1,30}$/.test(id)) return null;
  const options = {
    headers: { Authorization: "Bearer " + token }, cache: "no-store", redirect: "error",
    signal: AbortSignal.timeout(photoTimeoutMs),
  } satisfies RequestInit;
  const lookup = await fetch(`https://graph.facebook.com/v27.0/${id}?phone_number_id=${channel}`, options);
  const json = await readLimited(lookup, 32 * 1024, "application/json");
  if (!json) return null;
  const result = media.safeParse(JSON.parse(json.toString("utf8")));
  if (!result.success || result.data.id !== id) return null;
  const url = new URL(result.data.url);
  if (url.origin !== "https://lookaside.fbsbx.com" || url.username || url.password ||
      !url.pathname.startsWith("/whatsapp_business/attachments/")) return null;
  const response = await fetch(url, options);
  const photo = await readLimited(response, result.data.file_size, result.data.mime_type, "application/octet-stream");
  return photo?.length === result.data.file_size ? photo : null;
}
