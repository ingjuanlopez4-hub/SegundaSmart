import { createSession, verifyLoginPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { clearRateLimit, clientIp, consumeRateLimit, rateLimits, tooManyRequests } from "@/lib/rate-limit";
import { loginSchema } from "@/lib/validation";

export async function POST(request: Request) {
  try {
    const input = loginSchema.parse(await request.json());
    // Count before verifying the password so parallel guesses cannot slip through.
    for (const [scope, identifier, rule] of [
      ["login-ip", clientIp(request), rateLimits.loginIp],
      ["login-email", input.email, rateLimits.loginEmail],
    ] as const) {
      const attempt = await consumeRateLimit(scope, identifier, rule);
      if (!attempt.allowed) return tooManyRequests(attempt.retryAfterSeconds);
    }
    const user = await db.user.findUnique({ where: { email: input.email } });
    // Always verify (against a dummy hash if needed) before branching on `user`.
    const valid = await verifyLoginPassword(input.password, user?.passwordHash);
    if (!user || !valid) return apiError("Correo o contraseña incorrectos", 401);
    await clearRateLimit("login-email", input.email);
    await createSession(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return handleApiError(error);
  }
}
