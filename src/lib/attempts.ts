import { createHash } from "node:crypto";
import { db } from "./db";

const windowMs = 15 * 60_000;
type Limit = { key: string[]; max: number };
// Solo se guarda un resumen, y se borra al vencer.
const digest = (key: string[]) => createHash("sha256").update(JSON.stringify(key)).digest("hex");

/** En Vercel la plataforma escribe este encabezado. En otro servidor lo debe fijar el proxy. */
export const clientIp = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || null;

/** Cuenta un intento en cada límite, en orden. El primero agotado detiene el conteo de los demás. */
export async function allowAttempt(limits: Limit[], now = Date.now()) {
  for (const limit of limits) {
    // Una sola sentencia: una ráfaga no se pierde la cuenta ni retiene la base con transacciones.
    const [{ count }] = await db.$queryRaw<{ count: number | bigint }[]>`
      INSERT INTO "Attempt" ("key", "count", "expiresAt") VALUES (${digest(limit.key)}, 1, ${now + windowMs})
      ON CONFLICT ("key") DO UPDATE SET
        "count" = CASE WHEN "expiresAt" <= ${now} THEN 1 ELSE "count" + 1 END,
        "expiresAt" = CASE WHEN "expiresAt" <= ${now} THEN excluded."expiresAt" ELSE "expiresAt" END
      RETURNING "count"`;
    if (Number(count) > limit.max) return false;
    if (Number(count) === 1) await db.attempt.deleteMany({ where: { expiresAt: { lte: now } } });
  }
  return true;
}

export const forgetAttempts = (keys: string[][]) => db.attempt.deleteMany({ where: { key: { in: keys.map(digest) } } });
