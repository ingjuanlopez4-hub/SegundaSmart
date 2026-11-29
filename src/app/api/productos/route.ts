import { Prisma } from "@prisma/client";
import sharp from "sharp";
import { rejectIfBusinessChanged } from "@/lib/active-business";
import { BodyTooLargeError, readBoundedFormData } from "@/lib/bounded-body";
import { BusyError, createSemaphore } from "@/lib/semaphore";
import { requireApiUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { storeProductPhoto } from "@/lib/photo-storage";
import { invalidateCatalog } from "@/lib/public-catalog";
import { generateProductReference } from "@/lib/product-reference";
import { productSchema } from "@/lib/validation";

export const runtime = "nodejs";
const imageTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;

// Bound decompression independently of the compressed 5 MiB upload limit.
const maxPhotoPixels = 16 * 1024 * 1024;
const maxPhotoDimension = 8192;
const maxPhotoBytes = 5 * 1024 * 1024;
// Photo plus text fields (≤ ~3 KB) and multipart boundaries/headers.
const maxBodyBytes = maxPhotoBytes + 64 * 1024;
// Decoding and re-encoding are the expensive steps: at most two at a time per
// instance, a few more waiting, the rest asked to retry.
const photoWork = createSemaphore(2, 8);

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

async function isValidPhoto(bytes: Uint8Array, mime: keyof typeof imageTypes) {
  const decoder = sharp(bytes, { failOn: "warning", limitInputPixels: maxPhotoPixels });
  try {
    const metadata = await decoder.metadata();
    if (
      `image/${metadata.format}` !== mime ||
      !metadata.width ||
      !metadata.height ||
      metadata.width > maxPhotoDimension ||
      metadata.height > maxPhotoDimension ||
      metadata.width * metadata.height > maxPhotoPixels ||
      (metadata.pages ?? 1) !== 1
    )
      return false;
    // libpng can decode pixels even when the final IEND chunk is missing.
    const pngEnd = [0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82];
    if (
      metadata.format === "png" &&
      (!hasStaticPngChunks(bytes) || !pngEnd.every((byte, index) => bytes[bytes.length - 12 + index] === byte))
    )
      return false;
    // metadata() only reads headers. Consume every decoded pixel to detect corrupt/truncated data.
    await decoder.raw().toBuffer();
    return true;
  } catch {
    return false;
  } finally {
    decoder.destroy();
  }
}

// Re-encode instead of storing client bytes: sharp drops EXIF (GPS, device),
// XMP, IPTC and ICC metadata unless asked to keep it. rotate() first bakes the
// EXIF orientation into the pixels so photos still display upright.
async function sanitizePhoto(bytes: Uint8Array, mime: keyof typeof imageTypes) {
  const pipeline = sharp(bytes, { failOn: "warning", limitInputPixels: maxPhotoPixels }).rotate();
  try {
    if (mime === "image/jpeg") return new Uint8Array(await pipeline.jpeg({ quality: 88 }).toBuffer());
    if (mime === "image/webp") return new Uint8Array(await pipeline.webp({ quality: 88 }).toBuffer());
    return new Uint8Array(await pipeline.png().toBuffer());
  } finally {
    pipeline.destroy();
  }
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  let removeSavedPhoto: (() => Promise<void>) | null = null;
  try {
    const form = await readBoundedFormData(request, maxBodyBytes);
    const businessChanged = rejectIfBusinessChanged(user.businessId, form.get("businessId"));
    if (businessChanged) return businessChanged;
    // Cheap checks first: text fields and photo metadata before any decoding.
    const input = productSchema.parse({
      name: form.get("name"),
      category: form.get("category"),
      condition: form.get("condition"),
      defects: form.get("defects"),
      description: form.get("description"),
      cost: form.get("cost"),
      price: form.get("price"),
      suggestedPrice: form.get("suggestedPrice") ?? "",
    });
    const photo = form.get("photo");
    if (!(photo instanceof File)) return apiError("Agrega una fotografía", 422);
    if (!Object.prototype.hasOwnProperty.call(imageTypes, photo.type))
      return apiError("La foto debe ser JPG, PNG o WebP", 422);
    if (photo.size === 0 || photo.size > maxPhotoBytes) return apiError("La foto debe pesar menos de 5 MB", 422);
    const bytes = new Uint8Array(await photo.arrayBuffer());
    const mime = photo.type as keyof typeof imageTypes;
    const cleanBytes = await photoWork.run(async () =>
      (await isValidPhoto(bytes, mime)) ? sanitizePhoto(bytes, mime) : null,
    );
    if (!cleanBytes) return apiError("El archivo no contiene una imagen válida", 422);
    const photoStorage = await storeProductPhoto(user.businessId, cleanBytes, imageTypes[mime]);
    removeSavedPhoto = photoStorage.remove;
    let product: Awaited<ReturnType<typeof db.product.create>> | null = null;
    for (let attempt = 0; attempt < 5 && !product; attempt += 1) {
      try {
        product = await db.product.create({
          data: {
            businessId: user.businessId,
            reference: generateProductReference(),
            name: input.name,
            category: input.category,
            condition: input.condition,
            defects: input.defects,
            description: input.description,
            costCents: input.cost,
            priceCents: input.price,
            suggestedCents: typeof input.suggestedPrice === "number" ? input.suggestedPrice : null,
            photoPath: photoStorage.url,
          },
        });
      } catch (error) {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002" || attempt === 4)
          throw error;
      }
    }
    if (!product) throw new Error("No se pudo generar una referencia única");
    invalidateCatalog(user.business.slug);
    return Response.json({ id: product.id }, { status: 201 });
  } catch (error) {
    if (removeSavedPhoto) await removeSavedPhoto().catch(() => undefined);
    if (error instanceof BodyTooLargeError) return apiError("La foto debe pesar menos de 5 MB", 413);
    if (error instanceof BusyError) {
      const response = apiError("Estamos procesando muchas fotos. Intenta de nuevo en unos segundos.", 503);
      response.headers.set("Retry-After", "5");
      return response;
    }
    return handleApiError(error);
  }
}
