import { createHash } from "node:crypto";
import { db } from "@/lib/db";
import { apiError } from "@/lib/http";

type Rule = { limit: number; windowMs: number };

const minute = 60 * 1000;

// Per-IP limits stop one client from hammering an endpoint; per-email limits
// stop distributed password guessing against one account. A per-email limit
// also lets anyone delay a victim's login for one window: keep it generous.
export const rateLimits = {
  loginIp: { limit: 20, windowMs: 15 * minute },
  loginEmail: { limit: 10, windowMs: 15 * minute },
  registerIp: { limit: 5, windowMs: 60 * minute },
  aiUser: { limit: 30, windowMs: 60 * minute },
} satisfies Record<string, Rule>;

function storageKey(scope: string, identifier: string) {
  return createHash("sha256").update(`${scope}\0${identifier}`).digest("hex");
}

/**
 * Atomically counts one attempt and reports whether it is within the rule.
 * A single upsert avoids the check-then-write race that would let a burst of
 * parallel requests all pass before any of them is recorded.
 */
export async function consumeRateLimit(scope: string, identifier: string, rule: Rule, now = Date.now()) {
  const key = storageKey(scope, identifier);
  const nextReset = BigInt(now + rule.windowMs);
  const current = BigInt(now);
  const rows = await db.$queryRaw<Array<{ count: number | bigint; resetAt: number | bigint }>>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt") VALUES (${key}, 1, ${nextReset})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" <= ${current} THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" <= ${current} THEN excluded."resetAt" ELSE "RateLimit"."resetAt" END
    RETURNING "count", "resetAt"`;
  // Expired rows are harmless (they reset on next use); prune them now and then.
  if (Math.random() < 0.01)
    await db.rateLimit.deleteMany({ where: { resetAt: { lte: current } } }).catch(() => undefined);
  const count = Number(rows[0].count);
  const retryAfterSeconds = Math.max(1, Math.ceil((Number(rows[0].resetAt) - now) / 1000));
  return { allowed: count <= rule.limit, retryAfterSeconds };
}

export async function clearRateLimit(scope: string, identifier: string) {
  await db.rateLimit.deleteMany({ where: { key: storageKey(scope, identifier) } });
}

/**
 * Client IP as reported by the platform proxy. Vercel overwrites these headers.
 * Without a trusted proxy in front (e.g. `next start` directly, or the local
 * staging proxy, which does not set them) they can be spoofed or be missing,
 * which only weakens per-IP limits (missing → one shared "unknown" bucket),
 * not per-email or per-user ones.
 */
export function clientIp(request: Request) {
  return (
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export function tooManyRequests(retryAfterSeconds: number) {
  const minutes = Math.ceil(retryAfterSeconds / 60);
  const response = apiError(
    `Demasiados intentos. Intenta de nuevo en ${minutes} ${minutes === 1 ? "minuto" : "minutos"}.`,
    429,
  );
  response.headers.set("Retry-After", String(retryAfterSeconds));
  return response;
}
