import { after } from "next/server";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth";
import { apiError, handleApiError } from "@/lib/http";
import { registerSchema } from "@/lib/validation";

const inputSchema = z.union([
  registerSchema.pick({ email: true }).strict(),
  registerSchema
    .pick({ password: true })
    .extend({ token: z.string().max(256) })
    .strict(),
]);
const interval = 5 * 60_000;
const signature = (key: string, id: string, expiry: number, hash: string) =>
  createHmac("sha256", key)
    .update(JSON.stringify([id, expiry, hash]))
    .digest("hex");

export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await request.json());
    const { APP_URL, RESEND_API_KEY, RECOVERY_FROM, RECOVERY_SECRET } =
      process.env;
    if (
      !RECOVERY_SECRET ||
      RECOVERY_SECRET.length < 32 ||
      !RESEND_API_KEY ||
      !RECOVERY_FROM ||
      !APP_URL
    )
      return apiError(
        "La recuperación por correo aún no está configurada. Contacta al administrador de SegundaSmart.",
        503,
      );
    if ("email" in input) {
      // Responder antes de consultar la cuenta. El proveedor deduplica por ventana.
      after(async () => {
        const user = await db.user.findUnique({
          where: { email: input.email },
          select: { id: true, passwordHash: true },
        });
        if (!user) return;
        const expiry = (Math.floor(Date.now() / interval) + 4) * interval;
        const mac = signature(
          RECOVERY_SECRET,
          user.id,
          expiry,
          user.passwordHash,
        );
        const url = new URL("/recuperar", APP_URL);
        url.hash = user.id + "." + expiry + "." + mac;
        const result = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + RESEND_API_KEY,
            "Content-Type": "application/json",
            "Idempotency-Key": "reset-" + user.id + "-" + expiry,
          },
          body: JSON.stringify({
            from: RECOVERY_FROM,
            to: [input.email],
            subject: "Cambia tu contraseña de SegundaSmart",
            text:
              "Abre este enlace en los próximos 15 minutos para crear una contraseña nueva. Si no lo solicitaste, ignora este mensaje.\n" +
              url.href,
          }),
        });
        if (!result.ok)
          console.error(
            "No se pudo enviar el correo de recuperación",
            result.status,
          );
      });
      return Response.json({ ok: true });
    }
    const invalid = () =>
      apiError("Enlace vencido o inválido. Solicita uno nuevo.");
    const match = /^(c[a-z0-9]+)\.(\d{13})\.([a-f0-9]{64})$/.exec(input.token);
    if (!match || Number(match[2]) <= Date.now()) return invalid();
    const [, id, expiry, mac] = match;
    const user = await db.user.findUnique({
      where: { id },
      select: { passwordHash: true },
    });
    if (
      !user ||
      !timingSafeEqual(
        Buffer.from(mac),
        Buffer.from(
          signature(RECOVERY_SECRET, id, Number(expiry), user.passwordHash),
        ),
      )
    )
      return invalid();
    const passwordHash = await hashPassword(input.password);
    const changed = await db.$transaction(async (tx) => {
      const applied = await tx.user.updateMany({
        where: { id, passwordHash: user.passwordHash },
        data: { passwordHash },
      });
      if (!applied.count) return false;
      await tx.session.deleteMany({ where: { userId: id } });
      return true;
    });
    return changed ? Response.json({ ok: true }) : invalid();
  } catch (error) {
    return handleApiError(error);
  }
}
