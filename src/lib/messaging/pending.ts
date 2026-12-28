import { Prisma } from "@prisma/client";
import { serviceWindowMs } from ".";
import { db } from "../db";
import { timestamp } from "../monthly-report";

const forgottenMs = 7 * 24 * 60 * 60 * 1000;

/** Conversaciones cuyo último mensaje es del cliente. Omite a quien pidió la baja. Primero las que están por perder la ventana de 24 horas. */
export async function pendingReplies(businessId: string, take: number, now = Date.now()) {
  const inbound = timestamp(Prisma.sql`c.lastInboundAt`);
  // Se compara la recepción: WhatsApp fecha en segundos enteros y puede avisar tarde.
  const saved = timestamp(Prisma.sql`m.createdAt`), received = timestamp(Prisma.sql`i.createdAt`);
  const rows = await db.$queryRaw<{ id: string; name: string | null; phone: string | null; customer: string | null; at: bigint | number; total: bigint | number }[]>`
    SELECT c.id, c.name, c.phone, k.name AS customer, ${inbound} AS at, COUNT(*) OVER () AS total
    FROM Conversation c LEFT JOIN Customer k ON k.id = c.customerId AND k.businessId = c.businessId
    WHERE c.businessId = ${businessId} AND ${inbound} > ${now - forgottenMs}
      AND NOT EXISTS (SELECT 1 FROM Message m WHERE m.conversationId = c.id AND m.direction = 'saliente'
        AND m.status != 'rechazado'
        AND NOT EXISTS (SELECT 1 FROM Message i WHERE i.conversationId = c.id AND i.direction = 'entrante' AND ${received} > ${saved}))
      AND COALESCE((SELECT x.granted FROM CustomerConsent x WHERE x.businessId = c.businessId AND x.customerId = c.customerId
        AND x.purpose = 'Seguimiento' ORDER BY x.id DESC LIMIT 1), 1) != 0
    ORDER BY ${inbound} <= ${now - serviceWindowMs}, at, c.id LIMIT ${take}`;
  return { total: Number(rows[0]?.total ?? 0), rows: rows.map(row => ({
    id: row.id, title: row.customer ?? row.name ?? row.phone ?? "Sin nombre",
    /** Horas completas que quedan para responder dentro de la ventana, o null si ya pasó. */
    hoursLeft: Number(row.at) > now - serviceWindowMs ? Math.floor((Number(row.at) + serviceWindowMs - now) / 3_600_000) : null,
  })) };
}
