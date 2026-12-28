import { hasPhotoSpace } from "./photo";
import { configuredPhotoDownload } from "./whatsapp";
import { closed } from "../crm-input";
import { db } from "../db";
import { linkedCustomer, replyBlock } from ".";

export const inboxPageSize = 30;
const newest = [{ sentAt: "desc" }, { createdAt: "desc" }] as const;

type Row = { channelId: string; externalId: string | null; direction: string; status: string };
/** El estado de entrega reemplaza al resultado del envío. */
async function withDelivery<T extends Row>(businessId: string, messages: T[]) {
  const sent = messages.filter(m => m.direction === "saliente" && m.externalId);
  if (!sent.length) return messages;
  const found = await db.deliveryStatus.findMany({ where: { businessId,
    channelId: { in: [...new Set(sent.map(m => m.channelId))] }, externalId: { in: sent.map(m => m.externalId!) } } });
  const byId = new Map(found.map(d => [d.channelId + " " + d.externalId, d.status]));
  return messages.map(m => ({ ...m, status: (m.direction === "saliente" && byId.get(m.channelId + " " + m.externalId)) || m.status }));
}
const shown = { photo: { select: { available: true } }, id: true, channelId: true, externalId: true, body: true, direction: true, status: true, sentAt: true } as const;

export async function listConversations(businessId: string, page = 1) {
  const rows = await db.conversation.findMany({
    where: { businessId }, orderBy: [{ lastInboundAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * inboxPageSize, take: inboxPageSize + 1,
    select: { id: true, name: true, phone: true, customer: { select: { name: true } },
      messages: { orderBy: [...newest], take: 1, select: shown } },
  });
  const last = new Map((await withDelivery(businessId, rows.flatMap(row => row.messages))).map(m => [m.id, m]));
  return { rows: rows.slice(0, inboxPageSize).map(row => ({ ...row, messages: row.messages.map(m => last.get(m.id)!) })), more: rows.length > inboxPageSize };
}

export const historySize = 100;
export async function getConversation(businessId: string, id: string) {
  const conversation = await db.conversation.findFirst({
    where: { businessId, id },
    include: { channel: true,
      inquiries: { where: { businessId }, orderBy: { createdAt: "desc" }, select: { opportunity: { select: { id: true, status: true,
        product: { select: { id: true, name: true, reference: true, status: true, reservation: { select: { productId: true } } } } } } } },
      messages: { orderBy: [...newest], take: historySize + 1,
      select: { ...shown, photo: { select: { available: true, pending: { select: { failures: true } } } } } } },
  });
  if (!conversation) return null;
  const [customer, blocked] = await Promise.all([linkedCustomer(db, conversation), replyBlock(db, conversation)]);
  const { messages, name, phone } = conversation;
  const enabled = conversation.channel.provider === "whatsapp" && !!configuredPhotoDownload();
  const history = messages.slice(0, historySize).map(({ photo, ...message }) => ({
    ...message, photo: photo && { available: photo.available },
    retryFailures: enabled && message.direction === "entrante" ? photo?.pending?.failures ?? null : null,
  }));
  const storageFull = history.some(m => m.retryFailures !== null) && !await hasPhotoSpace(businessId);
  const inquiries = conversation.inquiries.map(({ opportunity: { product: { reservation, ...product }, ...opportunity } }) => ({ ...opportunity, product,
    status: closed(opportunity.status) ? opportunity.status : product.status === "SOLD" ? "Pieza vendida" : reservation ? "Pieza apartada" : opportunity.status }));
  return { id, name, phone, inquiries, customer, blocked, storageFull, older: messages.length > historySize,
    messages: (await withDelivery(businessId, history)).reverse() };
}
