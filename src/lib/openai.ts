import { z } from "zod";
import { db } from "./db";
import { todayRange } from "./report-day";

const aiKey = () => process.env.OPENAI_API_KEY?.trim() || null;
export const aiReady = () => Boolean(aiKey());

/** Consultas diarias por tienda. Una configuración inválida las detiene en lugar de quitar el límite. */
export function dailyLimit(value = process.env.AI_DAILY_LIMIT) {
  if (value === undefined || value === "") return 100;
  return /^\d{1,6}$/.test(value) ? Number(value) : 0;
}

const envelope = z.object({
  choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1),
  usage: z.object({ prompt_tokens: z.number().int().nonnegative(), completion_tokens: z.number().int().nonnegative() }).optional(),
});

/** Se registra antes de llamar: solicitudes simultáneas no superan el límite. */
async function reserve(businessId: string, model: string) {
  const start = new Date(todayRange().start);
  return db.$transaction(async tx => {
    const call = await tx.aiCall.create({ data: { businessId, model, ok: false }, select: { id: true } });
    if (await tx.aiCall.count({ where: { businessId, createdAt: { gte: start } } }) <= dailyLimit()) return call;
    await tx.aiCall.delete({ where: { id: call.id } });
    return null;
  });
}

/**
 * Única salida hacia OpenAI. Aplica el límite, mide el consumo y valida la
 * respuesta. Devuelve null ante cualquier falla: quien llama usa su alternativa local.
 */
export async function askOpenAi<T>(businessId: string, { system, user, temperature, maxTokens }: { system: string; user: string; temperature: number; maxTokens?: number },
  parse: (content: string) => T | null): Promise<T | null> {
  const key = aiKey();
  if (!key) return null;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const call = await reserve(businessId, model).catch(() => null);
  if (!call) return null;
  const started = performance.now();
  let result: T | null = null, usage = { prompt_tokens: 0, completion_tokens: 0 };
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ model, temperature, max_tokens: maxTokens, response_format: { type: "json_object" },
        messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (response.ok) {
      const payload = envelope.parse(await response.json());
      usage = payload.usage ?? usage;
      result = parse(payload.choices[0].message.content);
    }
  } catch {
    // Sin registrar el error: puede citar el texto enviado.
    result = null;
  }
  await db.aiCall.update({ where: { id: call.id }, data: { ok: result !== null, latencyMs: Math.round(performance.now() - started),
    inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens } }).catch(() => null);
  return result;
}
