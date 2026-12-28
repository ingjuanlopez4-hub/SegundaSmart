import { formatMoney } from "../money";
import { profileFields, type Profile } from "../business-profile";

/**
 * Redacción sin dependencias de red ni de base de datos. Interpreta una consulta
 * y escribe la respuesta con datos ya comprobados. Quien interpreta (reglas o IA)
 * solo elige temas: nunca aporta precios, disponibilidad ni condiciones.
 */
export const topics = ["disponibilidad", "precio", "estado", "horario", "ubicación", "entrega", "pago", "apartado", "descuento", "persona"] as const;
export type Topic = typeof topics[number];
export type Piece = { id: string; name: string; reference: string; category: string; condition: string; defects: string | null; priceCents: number; available: boolean };

export const normalize = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const patterns: [Topic, RegExp][] = [
  ["persona", /\b(hablar con|una persona|encargad[oa]|queja|reclam|devol|reembols|garanti)/],
  ["descuento", /\b(descuento|rebaj|menos|ultimo precio|mejor precio|mas barat|te doy|te ofrezco|me l[oa] dejas|negocia)/],
  ["apartado", /\bapart/],
  ["entrega", /\b(envi[oa]|entreg|domicilio|mandan|paqueteria)/],
  ["ubicación", /\b(donde|direccion|ubica)/],
  ["horario", /\b(horario|abren|cierran|abierto|a que hora)/],
  ["pago", /\b(pag[oa]|transferencia|tarjeta|efectivo|deposito)/],
  ["estado", /\b(estado|detalles?|defecto|mancha|rot[oa]|talla|medidas?|mide)/],
  ["precio", /\b(precio|cuanto|cuesta|vale)/],
  ["disponibilidad", /\b(disponible|tienes|tienen|hay|sigue|todavia|queda)/],
];
export function readTopics(text: string): Topic[] {
  const plain = normalize(text);
  return patterns.filter(([, pattern]) => pattern.test(plain)).map(([topic]) => topic);
}

const common = new Set("para como esta este esto esa ese eso una unas unos del los las con por que cual tienes tienen hay todavia sigue disponible precio cuanto cuesta vale hola buenas buenos dias tardes noches gracias quiero busco interesa pieza algo mas muy donde estan quisiera saber favor aun".split(" "));
/** Palabras útiles para buscar, en singular aproximado. */
export function searchWords(text: string) {
  return [...new Set(normalize(text).replace(/https?:\S+/g, " ").match(/[a-z0-9ñ]{3,}/g) ?? [])]
    .filter(word => !common.has(word)).map(word => word.length > 4 ? word.replace(/(es|s)$/, "") : word).slice(0, 12);
}

/** Las piezas con más palabras coincidentes. Un empate se resuelve preguntando. */
export function bestMatches<T extends { name: string; category: string; description: string }>(words: string[], pieces: T[]) {
  const scored = pieces.map(piece => {
    const title = normalize(piece.name + " " + piece.category), rest = normalize(piece.description);
    return { piece, score: words.reduce((sum, word) => sum + (title.includes(word) ? 2 : rest.includes(word) ? 1 : 0), 0) };
  });
  const best = Math.max(0, ...scored.map(s => s.score));
  // Una coincidencia solo en la descripción es demasiado débil para afirmar algo.
  return best < 2 ? [] : scored.filter(s => s.score === best).map(s => s.piece);
}

const price = (piece: Piece) => `${formatMoney(piece.priceCents)} MXN`;
const infoTopics = { horario: "hours", ubicación: "location", entrega: "delivery", pago: "payment", apartado: "reservations" } as const;
export const maxOptions = 4;

export function greeting(name: string | null) {
  const first = name?.trim().split(/\s+/)[0] ?? "";
  return /^\p{L}{2,20}$/u.test(first) ? `Hola, ${first}.` : "Hola.";
}

export function composeReply({ name, topics, pieces, chosen, alternatives, profile, link }: {
  name: string | null; topics: Topic[]; pieces: Piece[];
  /** La pieza se identificó por referencia, enlace o vínculo, o es la única que coincide. */
  chosen: boolean;
  alternatives: Piece[]; profile: Profile | null; link: (piece: Piece) => string;
}) {
  const lines: string[] = [], notices: string[] = [], used: Piece[] = [];
  lines.push(greeting(name));
  const human = topics.includes("persona") || topics.includes("descuento");

  if (chosen) for (const piece of pieces) {
    used.push(piece);
    if (piece.available) {
      lines.push(`${piece.name} (${piece.reference}) está disponible en ${price(piece)}.`);
      if (topics.includes("estado")) lines.push(`Estado: ${piece.condition}.${piece.defects ? ` Detalles visibles: ${piece.defects}` : ""}`);
      lines.push(link(piece));
    } else lines.push(`${piece.name} (${piece.reference}) ya no está disponible.`);
  } else if (pieces.length) {
    used.push(...pieces);
    lines.push("¿Cuál de estas te interesa?", ...pieces.map(piece => `• ${piece.name} (${piece.reference}), ${price(piece)}`));
  }
  if (alternatives.length) {
    used.push(...alternatives);
    lines.push("Tengo algo parecido:", ...alternatives.map(piece => `• ${piece.name} (${piece.reference}), ${price(piece)}\n${link(piece)}`));
  }

  for (const topic of topics) {
    if (!(topic in infoTopics)) continue;
    const field = infoTopics[topic as keyof typeof infoTopics];
    const [, label] = profileFields.find(([key]) => key === field)!;
    if (profile?.[field]) lines.push(`${label}: ${profile[field]}`);
    else {
      lines.push(`${label}: te confirmo en un momento.`);
      notices.push(`Preguntan por ${label.toLowerCase()} y no lo has escrito en Información para clientes.`);
    }
  }
  if (topics.includes("apartado")) {
    lines.push("Antes de apartar te confirma una persona de la tienda.");
    notices.push("Quiere apartar. Este mensaje no aparta la pieza: hazlo en Inventario.");
  }
  if (topics.includes("descuento")) notices.push("Pide un descuento. Decide el precio antes de responder.");
  if (topics.includes("persona")) notices.push("Pide atención de una persona. Revisa la conversación completa.");
  if (human) lines.push("Reviso lo que me comentas y te respondo por aquí.");
  else if (!used.length && !topics.some(topic => topic in infoTopics)) {
    lines.push("¿Qué pieza te interesa? Si la viste en el catálogo, compárteme su referencia, empieza con PZ.");
    notices.push("No se reconoció ninguna pieza en los mensajes.");
  }
  return { body: lines.join("\n"), notices, used };
}
