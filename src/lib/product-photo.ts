import sharp from "sharp";

export const imageTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export type ImageMime = keyof typeof imageTypes;

// Bound decompression independently of the compressed 5 MiB upload limit.
const maxPhotoPixels = 16 * 1024 * 1024;
const maxPhotoDimension = 8192;

function hasStaticPngChunks(bytes: Uint8Array) {
  // Called only after sharp identifies PNG. Walk chunk boundaries after its
  // 8-byte signature; never search payloads for animation marker strings.
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 8;
  while (offset < bytes.length) {
    // Every chunk needs length, type and CRC, even with an empty payload.
    if (bytes.length - offset < 12) return false;
    const length = view.getUint32(offset, false);
    if (length > 0x7fffffff || length > bytes.length - offset - 12) return false;
    const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
    if (type === "acTL" || type === "fcTL" || type === "fdAT") return false;
    offset += length + 12;
    if (type === "IEND") return length === 0 && offset === bytes.length;
  }
  return false; // Missing IEND, including an otherwise complete last chunk.
}

export async function isValidPhoto(bytes: Uint8Array, mime: ImageMime) {
  const decoder = sharp(bytes, { failOn: "warning", limitInputPixels: maxPhotoPixels });
  try {
    const metadata = await decoder.metadata();
    if (`image/${metadata.format}` !== mime || !metadata.width || !metadata.height
      || metadata.width > maxPhotoDimension || metadata.height > maxPhotoDimension
      || metadata.width * metadata.height > maxPhotoPixels || (metadata.pages ?? 1) !== 1) return false;
    // libpng can decode pixels even when the final IEND chunk is missing.
    const pngEnd = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
    if (metadata.format === "png" && (!hasStaticPngChunks(bytes)
      || !pngEnd.every((byte, index) => bytes[bytes.length - 12 + index] === byte))) return false;
    // metadata() only reads headers. Consume every decoded pixel to detect corrupt/truncated data.
    await decoder.raw().toBuffer();
    return true;
  } catch {
    return false;
  } finally {
    decoder.destroy();
  }
}

export type PhotoUpload = { bytes: Uint8Array; extension: (typeof imageTypes)[ImageMime] };

/** Valida tipo, tamaño y contenido real de la fotografía enviada en un formulario. */
export async function readPhotoUpload(photo: File): Promise<PhotoUpload | string> {
  if (!Object.prototype.hasOwnProperty.call(imageTypes, photo.type)) return "La foto debe ser JPG, PNG o WebP";
  if (photo.size === 0 || photo.size > 5 * 1024 * 1024) return "La foto debe pesar menos de 5 MB";
  const bytes = new Uint8Array(await photo.arrayBuffer());
  const mime = photo.type as ImageMime;
  if (!await isValidPhoto(bytes, mime)) return "El archivo no contiene una imagen válida";
  return { bytes, extension: imageTypes[mime] };
}
