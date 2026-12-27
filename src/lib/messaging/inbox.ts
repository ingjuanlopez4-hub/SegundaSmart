import { db } from "../db";
import { linkedCustomer, replyBlock } from ".";

export const inboxPageSize = 30;
const newest = [{ sentAt: "desc" }, { createdAt: "desc" }] as const;

export async function listConversations(businessId: string, page = 1) {
  const rows = await db.conversation.findMany({
    where: { businessId }, orderBy: [{ lastInboundAt: "desc" }, { id: "desc" }],
    skip: (page - 1) * inboxPageSize, take: inboxPageSize + 1,
    select: { id: true, name: true, phone: true, customer: { select: { name: true } },
      messages: { orderBy: [...newest], take: 1, select: { body: true, direction: true, status: true, sentAt: true } } },
  });
  return { rows: rows.slice(0, inboxPageSize), more: rows.length > inboxPageSize };
}

export const historySize = 100;
export async function getConversation(businessId: string, id: string) {
  const conversation = await db.conversation.findFirst({
    where: { businessId, id },
    include: { channel: true, messages: { orderBy: [...newest], take: historySize + 1,
      select: { id: true, body: true, direction: true, status: true, sentAt: true } } },
  });
  if (!conversation) return null;
  const [customer, blocked] = await Promise.all([linkedCustomer(db, conversation), replyBlock(db, conversation)]);
  const { messages, name, phone } = conversation;
  return { id, name, phone, customer, blocked, older: messages.length > historySize,
    messages: messages.slice(0, historySize).reverse() };
}
