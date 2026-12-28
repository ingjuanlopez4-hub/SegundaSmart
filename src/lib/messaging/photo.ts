import type { Provider } from "./index";
import { db } from "../db";
import sharp from "sharp";
import { maxPhotoBytes, type MessagingAdapter } from "./adapter";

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

/** La referencia y el canal se obtienen del mensaje original, nunca de la reentrega. */
export async function recoverPhoto(businessId: string, messageId: string, provider: Provider,
  download: NonNullable<MessagingAdapter["downloadPhoto"]>) {
  const message = await db.message.findFirst({
    where: { id: messageId, businessId, direction: "entrante", conversation: { channel: { provider } } },
    select: { conversation: { select: { channel: { select: { externalId: true } } } } },
  });
  if (!message) return false;

  const claim = crypto.randomUUID();
  const now = new Date();
  const [pending] = await db.pendingPhoto.updateManyAndReturn({
    where: { messageId, photo: { available: false, message: { businessId } }, OR: [{ expiresAt: null }, { expiresAt: { lte: now } }] },
    data: { claim, expiresAt: new Date(now.getTime() + 60_000) },
    select: { mediaId: true, failures: true },
  });
  if (!pending) return false;

  const where = { messageId, claim };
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
    // Un intento vencido no puede sustituir la imagen de quien lo relevó.
    if (!(await tx.pendingPhoto.deleteMany({ where })).count) return false;
    await tx.messagePhoto.update({ where: { messageId }, data: { jpeg, available: true } });
    return true;
  });
}
