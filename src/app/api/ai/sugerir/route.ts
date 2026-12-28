import { requireApiUser } from "@/lib/auth";
import { aiSchema } from "@/lib/validation";
import { apiError, handleApiError } from "@/lib/http";
import { askOpenAi } from "@/lib/openai";

type Suggestion = {
  description: string;
  suggestedPrice: string;
  suggestedMin: string;
  suggestedMax: string;
  explanation: string;
  source: "ai" | "local";
};
/** Sin costo no hay precio: solo descripción. */
type DescriptionOnly = Pick<Suggestion, "description" | "source">;
type Input = { name: string; category: string; condition: string; cost?: number };

const maxPriceCents = 100_000_000;

function withRange(
  suggestion: Omit<Suggestion, "suggestedMin" | "suggestedMax" | "explanation">,
  condition: string,
): Suggestion {
  const priceCents = Math.round(Number(suggestion.suggestedPrice) * 100);
  const roundToFivePesos = (cents: number) => Math.min(maxPriceCents, Math.max(1, Math.round(cents / 500) * 500));
  return {
    ...suggestion,
    suggestedMin: (Math.min(priceCents, roundToFivePesos(priceCents * 0.9)) / 100).toFixed(2),
    suggestedMax: (Math.max(priceCents, roundToFivePesos(priceCents * 1.1)) / 100).toFixed(2),
    explanation: suggestion.source === "ai"
      ? `Rango orientativo alrededor de la sugerencia, considerando el estado “${condition}”. Compáralo con tu mercado.`
      : `Rango orientativo calculado desde tu costo y el estado “${condition}”. Compáralo con piezas similares.`,
  };
}

function localDescription(input: Input) {
  return `${input.name} de segunda mano en ${input.condition.toLowerCase()}. Pieza de la categoría ${input.category}, lista para encontrar un nuevo hogar. Revisa la fotografía y agrega aquí medidas, materiales o detalles importantes.`;
}

function localSuggestion(input: Input): Suggestion | DescriptionOnly {
  if (input.cost === undefined) return { description: localDescription(input), source: "local" };
  const factors: Record<string, number> = { "Como nuevo": 2.1, "Buen estado": 1.8, "Con detalles": 1.5 };
  const cents = Math.min(maxPriceCents, Math.max(100, Math.ceil((input.cost * (factors[input.condition] ?? 1.8)) / 500) * 500));
  return withRange({ description: localDescription(input), suggestedPrice: (cents / 100).toFixed(2), source: "local" }, input.condition);
}

async function aiSuggestion(businessId: string, input: Input): Promise<Suggestion | DescriptionOnly | null> {
  const { name, category, condition, cost } = input;
  return askOpenAi<Suggestion | DescriptionOnly>(businessId, { temperature: 0.4,
    system: cost === undefined
      ? "Redactas fichas de artículos usados en México. Devuelve JSON estricto con description (español, honesta, máximo 500 caracteres, no inventes atributos)."
      : "Eres valuador de artículos usados en México. Devuelve JSON estricto con description (español, honesta, máximo 500 caracteres, no inventes atributos) y suggestedPrice (número MXN).",
    user: JSON.stringify(cost === undefined ? { name, category, condition } : { ...input, cost: cost / 100 }),
  }, content => {
    const parsed = JSON.parse(content) as { description?: unknown; suggestedPrice?: unknown };
    const description = typeof parsed.description === "string" ? parsed.description.trim() : "", price = parsed.suggestedPrice;
    if (description.length < 10 || description.length > 1200) return null;
    if (cost === undefined) return { description, source: "ai" };
    if (typeof price !== "number" || !Number.isFinite(price) || price > maxPriceCents / 100 || Math.round(price * 100) < 1) return null;
    return withRange({ description, suggestedPrice: price.toFixed(2), source: "ai" }, condition);
  });
}

export async function POST(request: Request) {
  const user = await requireApiUser();
  if (!user) return apiError("Inicia sesión para continuar", 401);
  try {
    const input = aiSchema.parse(await request.json());
    return Response.json((await aiSuggestion(user.businessId, input)) ?? localSuggestion(input));
  } catch (error) { return handleApiError(error); }
}
