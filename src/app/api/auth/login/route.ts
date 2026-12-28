import { allowAttempt, clientIp, forgetAttempts } from "@/lib/attempts";
import { createSession, verifyPassword } from "@/lib/auth";
import { db } from "@/lib/db";
import { apiError, handleApiError } from "@/lib/http";
import { loginSchema } from "@/lib/validation";

// Una cuenta inexistente tarda lo mismo que una contraseña incorrecta.
const nobody = "0".repeat(32) + ":" + "0".repeat(128);

export async function POST(request: Request) {
  try {
    const input = loginSchema.parse(await request.json());
    const ip = clientIp(request) ?? "sin dirección";
    // El límite por conexión va primero: quien lo agota no bloquea la cuenta para su dueño.
    const pair = ["acceso", input.email, ip], account = ["acceso", input.email];
    if (!await allowAttempt([{ key: pair, max: 10 }, { key: ["acceso-ip", ip], max: 100 }, { key: account, max: 60 }]))
      return apiError("Demasiados intentos. Espera 15 minutos o recupera tu contraseña.", 429);
    const user = await db.user.findUnique({ where: { email: input.email } });
    if (!(await verifyPassword(input.password, user?.passwordHash ?? nobody)) || !user) return apiError("Correo o contraseña incorrectos", 401);
    await createSession(user.id);
    await forgetAttempts([pair, account]);
    return Response.json({ ok: true });
  } catch (error) { return handleApiError(error); }
}
