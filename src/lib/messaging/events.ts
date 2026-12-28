import { db } from "../db";
import { linkedCustomer, storeMessage, type Provider } from ".";
import { recoverPhoto } from "./photo";
import type { ChannelEvents, DeliveryUpdate, IdentityChange, MessagingAdapter } from "./adapter";

// Un estado atrasado no reemplaza a uno posterior. Entregado y leído prueban que no falló.
const order: DeliveryUpdate["status"][] = ["enviado", "fallido", "entregado", "leído"];

const channelOf = (provider: Provider, externalId: string) => ({
  where: { provider_externalId: { provider, externalId } }, select: { id: true, businessId: true },
});

/** Se guarda aunque el envío todavía no tenga su identificador: el aviso puede llegar antes. */
async function recordDelivery(provider: Provider, update: DeliveryUpdate) {
  return db.$transaction(async tx => {
    const channel = await tx.messagingChannel.findUnique(channelOf(provider, update.channelExternalId));
    if (!channel) return false;
    const { externalId, status, occurredAt, requestKey } = update;
    const where = { channelId_externalId: { channelId: channel.id, externalId } };
    const current = await tx.deliveryStatus.upsert({ where, update: { externalId },
      create: { channelId: channel.id, businessId: channel.businessId, externalId, status, occurredAt } });
    if (order.indexOf(status) > order.indexOf(current.status as DeliveryUpdate["status"]))
      await tx.deliveryStatus.update({ where, data: { status, occurredAt } });
    // Un envío sin respuesta sí llegó al canal si este informa su estado.
    if (requestKey) await tx.message.updateMany({
      where: { businessId: channel.businessId, channelId: channel.id, requestKey, direction: "saliente", externalId: null, status: { in: ["pendiente", "incierto"] } },
      data: { externalId, status: "aceptado" },
    });
    return true;
  });
}

/** Al cambiar de número la persona recibe otro ID. Conserva su conversación y su cliente, y con él su baja. */
async function changeIdentity(provider: Provider, change: IdentityChange) {
  return db.$transaction(async tx => {
    const channel = await tx.messagingChannel.findUnique(channelOf(provider, change.channelExternalId));
    if (!channel) return false;
    const { id: channelId, businessId } = channel;
    const find = (externalUserId: string) => tx.conversation.findUnique({ where: { channelId_externalUserId: { channelId, externalUserId } } });
    const previous = await find(change.previousUserId);
    if (!previous) return true;
    const customerId = (await linkedCustomer(tx, previous))?.id ?? null;
    const current = await find(change.externalUserId);
    // Si ya escribió con el ID nuevo hay dos conversaciones: se enlazan al mismo cliente sin mezclar mensajes.
    if (current) await tx.conversation.update({ where: { id: current.id, businessId }, data: { customerId: customerId ?? current.customerId } });
    else await tx.conversation.update({ where: { id: previous.id, businessId }, data: {
      externalUserId: change.externalUserId, customerId, phone: change.phone ?? previous.phone } });
    return true;
  });
}

/** Cada elemento se confirma por separado. Una reentrega puede recuperar una foto pendiente sin duplicar el mensaje. */
export async function processEvents(provider: Provider, events: ChannelEvents, downloadPhoto?: MessagingAdapter["downloadPhoto"],
  startBefore = Infinity) {
  const photos = new Map<string, string>();
  let unknown = 0;
  for (const change of events.identities) if (!await changeIdentity(provider, change)) unknown += 1;
  for (const message of events.messages) {
    const result = await storeMessage(provider, message, !!downloadPhoto);
    if (result === "canal desconocido") unknown += 1;
    else if (downloadPhoto && typeof result !== "string" && result.photo)
      photos.set(result.photo.messageId, result.photo.businessId);
  }
  for (const update of events.deliveries) if (!await recordDelivery(provider, update)) unknown += 1;
  // Confirmar primero todos los eventos. Como máximo un intento por mensaje en este lote.
  if (downloadPhoto) for (const [messageId, businessId] of photos) {
    if (performance.now() >= startBefore) break;
    await recoverPhoto(businessId, messageId, provider, downloadPhoto, { startBefore });
  }
  return { unknown, skipped: events.skipped };
}
