import { createHash, timingSafeEqual } from "node:crypto";
import type { z } from "zod";
import { db } from "../db";
import { MessagingConflict, messagingAdapter } from ".";
import type { channelInput } from "./input";

const provider = "whatsapp";
const digest = (value: string) => createHash("sha256").update(value).digest();

/** Código de alta que conoce solo quien administra el servidor. Uno corto se podría adivinar. */
function linkCode() {
  const code = process.env.WHATSAPP_LINK_CODE?.trim() ?? "";
  return code.length >= 20 ? code : null;
}

/** El alta se ofrece solo si el servidor puede verificar y recibir los eventos. */
export const whatsappReady = () => Boolean(process.env.WHATSAPP_APP_SECRET && process.env.WHATSAPP_VERIFY_TOKEN && linkCode());

export async function getWhatsAppChannel(businessId: string) {
  const channel = await db.messagingChannel.findFirst({ where: { businessId, provider },
    select: { externalId: true, sendingEnabled: true, _count: { select: { conversations: true } } } });
  if (!channel) return null;
  const last = await db.conversation.findFirst({ where: { businessId, channel: { provider } }, orderBy: { lastInboundAt: "desc" }, select: { lastInboundAt: true } });
  return { externalId: channel.externalId, sendingEnabled: channel.sendingEnabled, removable: channel._count.conversations === 0, lastInboundAt: last?.lastInboundAt ?? null };
}

/**
 * Asocia un número a la tienda con los envíos apagados. El registro es abierto,
 * por eso el código evita que una cuenta reclame el número de otra tienda.
 */
export async function linkWhatsApp(businessId: string, { externalId, code }: Pick<z.infer<typeof channelInput>, "externalId" | "code">) {
  const expected = linkCode();
  if (!expected || !whatsappReady()) throw new MessagingConflict("La recepción de WhatsApp no está configurada.");
  if (!timingSafeEqual(digest(code), digest(expected))) throw new MessagingConflict("El código de alta no es correcto.");
  await db.$transaction(async tx => {
    // Escribir primero toma el bloqueo: dos altas simultáneas no pueden ganar ambas.
    const channel = await tx.messagingChannel.upsert({ where: { provider_externalId: { provider, externalId } },
      create: { businessId, provider, externalId }, update: { externalId } });
    if (channel.businessId !== businessId) throw new MessagingConflict("Ese número ya está asociado a otra tienda.");
    if (await tx.messagingChannel.count({ where: { businessId, provider } }) > 1)
      throw new MessagingConflict("Esta tienda ya tiene un número asociado.");
  });
}

export function canSend() {
  try {
    return Boolean(messagingAdapter(provider));
  } catch (error) {
    if (error instanceof MessagingConflict) return false;
    throw error;
  }
}

/** Activar los envíos es una decisión explícita de cada tienda, porque Meta puede cobrarlos. Apagarlos siempre se puede. */
export async function setSending(businessId: string, externalId: string, sendingEnabled: boolean) {
  if (sendingEnabled && !canSend()) throw new MessagingConflict("El servidor no tiene permiso para enviar por WhatsApp.");
  const { count } = await db.messagingChannel.updateMany({ where: { businessId, provider, externalId }, data: { sendingEnabled } });
  if (!count) throw new MessagingConflict("El número ya no está asociado. Actualiza la página.");
}

/** Corrige un alta equivocada. Con conversaciones no se quita, porque se borraría su historial. */
export async function unlinkWhatsApp(businessId: string, externalId: string) {
  await db.$transaction(async tx => {
    const where = { businessId, provider, externalId };
    const { count } = await tx.messagingChannel.updateMany({ where, data: { externalId } });
    if (!count) return;
    if (await tx.conversation.count({ where: { businessId, channel: where } }))
      throw new MessagingConflict("El número ya tiene conversaciones y no se puede quitar.");
    await tx.messagingChannel.deleteMany({ where });
  });
}
