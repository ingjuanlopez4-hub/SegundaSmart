import sharp from "sharp";
import type { MessagingAdapter } from "./adapter";

/** Únicamente se conserva una copia reducida sin metadatos. */
export async function preparePhoto(download: NonNullable<MessagingAdapter["downloadPhoto"]>, channel: string, id: string) {
  try {
    const bytes = await download(channel, id);
    if (!bytes.length || bytes.length > 5 * 1024 * 1024) return null;
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" });
    const { format, pages } = await image.metadata();
    if ((format !== "jpeg" && format !== "png") || (pages ?? 1) > 1) return null;
    const jpeg = await image.rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" }).jpeg({ quality: 78 }).toBuffer();
    return jpeg.length <= 512 * 1024 ? new Uint8Array(jpeg) : null;
  } catch {
    // No registrar datos del comprador ni errores del proveedor con URLs privadas.
    return null;
  }
}
