import type { Prisma } from "@prisma/client";
import type { Provider } from "./index";
import { db } from "../db";
import sharp from "sharp";
import { maxPhotoBytes, type MessagingAdapter } from "./adapter";

/** Cuota de JPEG privados. Una configuración inválida detiene nuevas descargas. */
export async function hasPhotoSpace(businessId: string, bytes = 1, client: Prisma.TransactionClient = db) {
  const configured = process.env["MESSAGE_PHOTO_QUOTA_BYTES_" + businessId] ?? process.env.MESSAGE_PHOTO_QUOTA_BYTES;
  const limit = configured === undefined ? 100 * 1024 * 1024 : Number(configured);
  if ((configured !== undefined && !/^\d+$/.test(configured)) || !Number.isSafeInteger(limit) || limit < bytes) return false;
  // SQLite mide BLOB en bytes sin traer las imágenes al proceso.
  const [row] = await client.$queryRaw<{ used: bigint | number }[]>`
    SELECT COALESCE(SUM(length(p.jpeg)), 0) AS used
    FROM "Message" m JOIN "MessagePhoto" p ON p.messageId = m.id
    WHERE m.businessId = ${businessId}`;
  return Number(row.used) <= limit - bytes;
}

/** Únicamente se conserva una copia reducida sin metadatos. */
async function preparePhoto(bytes: Uint8Array) {
  try {
    if (!bytes.length || bytes.length > maxPhotoBytes) return null;
    const image = sharp(bytes, { limitInputPixels: 25_000_000, failOn: "warning" });
    const { format, pages } = await image.metadata();
    if ((format !== "jpeg" && format !== "png") || (pages ?? 1) > 1) return null;
    const jpeg = await image.rotate().resize(1280, 1280, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "white" }).jpeg({ quality: 78 }).toBuffer();
    return jpeg.length <= 512 * 1024 ? new Uint8Array(jpeg) : null;
  } catch {
    return null;
  }
}

/**
 * Retira las referencias más antiguas que el plazo configurado. Sin plazo se
 * conservan todas. No borra mensajes ni fotos, ni una descarga en curso.
 */
export async function dropOldReferences(now = new Date(), days = process.env.MESSAGE_PHOTO_REFERENCE_DAYS) {
  if (!days || !/^[1-9]\d{0,3}$/.test(days)) return 0;
  const { count } = await db.pendingPhoto.deleteMany({ where: {
    photo: { message: { createdAt: { lte: new Date(now.getTime() - Number(days) * 86_400_000) } } },
    OR: [{ expiresAt: null }, { expiresAt: { lte: now } }],
  } });
  return count;
}

/** La referencia y el canal se obtienen del mensaje original, nunca de la reentrega. */
export async function recoverPhoto(businessId: string, messageId: string, provider: Provider,
  download: NonNullable<MessagingAdapter["downloadPhoto"]>, { startBefore = Infinity, failures }: { startBefore?: number; failures?: number } = {}) {
  const message = await db.message.findFirst({
    where: { id: messageId, businessId, direction: "entrante", conversation: { channel: { provider } } },
    select: { conversation: { select: { channel: { select: { externalId: true } } } } },
  });
  if (!message) return false;

  await dropOldReferences();
  const claim = crypto.randomUUID();
  const now = new Date();
  const [pending] = await db.pendingPhoto.updateManyAndReturn({
    where: { messageId, failures, photo: { available: false, message: { businessId } }, OR: [{ expiresAt: null }, { expiresAt: { lte: now } }] },
    data: { claim, expiresAt: new Date(now.getTime() + 60_000) },
    select: { mediaId: true, failures: true },
  });
  if (!pending) return false;

  const where = { messageId, claim };
  if (!await hasPhotoSpace(businessId)) {
    await db.pendingPhoto.updateMany({ where, data: { claim: null, expiresAt: null } });
    return "quota" as const;
  }
  // La reserva puede haber esperado un bloqueo de escritura. Aún no hubo intento.
  if (performance.now() >= startBefore) {
    await db.pendingPhoto.updateMany({ where, data: { claim: null, expiresAt: null } });
    return false;
  }
  let bytes: Uint8Array | null;
  try {
    bytes = await download(message.conversation.channel.externalId, pending.mediaId);
  } catch {
    // Nunca registrar errores del proveedor que puedan incluir URLs privadas.
    if (pending.failures >= 2) await db.pendingPhoto.deleteMany({ where });
    else await db.pendingPhoto.updateMany({ where, data: {
      failures: { increment: 1 }, claim: null, expiresAt: null,
    } });
    return false;
  }

  const jpeg = bytes && await preparePhoto(bytes);
  if (!jpeg) {
    await db.pendingPhoto.deleteMany({ where });
    return false;
  }
  return db.$transaction(async tx => {
    // Escribir primero serializa las comprobaciones de espacio en SQLite.
    // Solo el titular puede liberar la reserva. El cambio es visible al confirmar.
    const released = await tx.pendingPhoto.updateMany({ where, data: { claim: null, expiresAt: null } });
    if (!released.count) return false;
    if (!await hasPhotoSpace(businessId, jpeg.byteLength, tx)) return "quota" as const;
    await tx.pendingPhoto.delete({ where: { messageId } });
    await tx.messagePhoto.update({ where: { messageId }, data: { jpeg, available: true } });
    return true;
  });
}
