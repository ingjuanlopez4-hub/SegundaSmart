import type { BusinessProfile } from "@prisma/client";
import { categoryKey } from "../interests";
import { formatMoney } from "../money";

/** Solo datos publicables. El costo y la ganancia nunca llegan al agente. */
export type DraftPiece = { id: string; name: string; reference: string; category: string; condition: string; defects: string | null;
  description: string; priceCents: number; available: boolean };
export type PublicProfile = Pick<BusinessProfile, "hours" | "location" | "delivery" | "payments" | "layaway">;
export type Draft = {
  text: string | null;
  /** Por qué debe decidir una persona. */
  handoff: string | null;
  /** Piezas ofrecidas como disponibles. Se verifican otra vez al enviar. */
  pieces: { id: string; priceCents: number }[];
};

const human: [RegExp, string][] = [
  [/\b(rebaj\w*|descuent\w*|lo menos|ultimo precio|mas barat\w*|menos precio|(me )?la dej\w* en|me lo dej\w* en|ofrezco|te doy)\b/, "Pide un descuento. Tú decides el precio."],
  [/\b(ya (te )?(pague|deposite|transferi)|comprobante|deposito hecho)\b/, "Habla de un pago. Compruébalo antes de contestar."],
  [/\b(devolu\w*|devolver|reembols\w*|reclam\w*|queja|roto|rota|no sirve|estafa\w*|fraude)\b/, "Puede ser una queja o devolución. Atiéndela tú."],
  [/\b(costo te|cuanto te costo|cuanto ganas|ganancia\w*|telefono de otr\w*|otros? clientes?)\b/, "Pide información privada. Atiéndela tú."],
  [/\b(no me escrib\w*|deja\w* de escribir\w*|no quiero mas mensajes|dar\w* de baja|baja|stop)\b/, "Puede pedir la baja. Registra su decisión en Clientes."],
];
const topics: [RegExp, keyof PublicProfile, string, string][] = [
  [/\b(horario\w*|a que hora|abren|abierto|cierran|estan hoy)\b/, "hours", "Nuestro horario: ", "el horario"],
  [/\b(donde (estan|esta|se ubican|quedan)|ubicacion|direccion|domicilio de la tienda)\b/, "location", "Estamos en: ", "la ubicación"],
  [/\b(envi(o|os|an|as)|entrega\w*|a domicilio|mandan)\b/, "delivery", "Entregas: ", "las entregas"],
  [/\b(tarjeta|transferencia|efectivo|formas? de pago|como (te )?pago|a pagos|meses)\b/, "payments", "Formas de pago: ", "las formas de pago"],
  [/\b(apart\w*|separ\w*|abon\w*|enganche)\b/, "layaway", "Apartados: ", "la política de apartados"],
];
const ignored = new Set("hola buenas buenos dias tardes noches todavia tienes tienen tiene sigue disponible disponibles aun esta este esto precio cuanto cuesta vale busco quiero quisiera interesa informes info favor gracias para como donde cual algun alguna unos unas pieza piezas".split(" "));
const words = (value: string) => [...new Set(categoryKey(value).match(/[a-z0-9]+/g) ?? [])]
  .filter(word => word.length > 3 && !ignored.has(word)).map(word => word.replace(/(es|s)$/, ""));

/** Piezas que mejor coinciden con las palabras del mensaje. Un empate se devuelve completo para pedir precisión. */
export function matchPieces(text: string, pieces: DraftPiece[], take = 4) {
  const wanted = words(text);
  const scored = pieces.map(piece => {
    const known = new Set(words([piece.name, piece.category, piece.description].join(" ")));
    const named = new Set(words(piece.name + " " + piece.category));
    // Al menos una palabra debe estar en el nombre o la categoría.
    return { piece, score: wanted.some(w => named.has(w)) ? wanted.filter(w => known.has(w)).length : 0 };
  }).filter(({ score }) => score > 0);
  const best = Math.max(0, ...scored.map(({ score }) => score));
  return scored.filter(({ score }) => score === best).slice(0, take).map(({ piece }) => piece);
}

const line = (piece: DraftPiece) => `• ${piece.name} (${piece.reference}), ${formatMoney(piece.priceCents)} MXN`;
const offer = (pieces: DraftPiece[]) => pieces.map(({ id, priceCents }) => ({ id, priceCents }));

/**
 * Borrador con reglas, sin red y sin proveedor de IA. Los precios y la disponibilidad
 * salen de la base de datos. El texto del cliente solo elige el tema.
 */
export function buildDraft({ text, mentioned, open, inventory, profile }: {
  text: string; mentioned: DraftPiece[]; open: DraftPiece[]; inventory: DraftPiece[]; profile: PublicProfile | null;
}): Draft {
  const none = (handoff: string): Draft => ({ text: null, handoff, pieces: [] });
  const message = categoryKey(text);
  if (!message) return none("El mensaje no tiene texto. Revísalo tú.");
  for (const [pattern, reason] of human) if (pattern.test(message)) return none(reason);

  const answers: string[] = [], missing: string[] = [];
  for (const [pattern, field, prefix, label] of topics) if (pattern.test(message)) {
    const value = profile?.[field];
    if (value) answers.push(prefix + value); else missing.push(label);
  }
  if (missing.length) return none(`Pregunta por ${missing.join(" y ")}. Agrégalo en Ajustes de la tienda o contesta tú.`);

  const matched = mentioned.length ? mentioned : matchPieces(text, inventory);
  // «¿Sigue disponible?» sin nombrar la pieza se refiere a la consulta abierta.
  const pieces = matched.length ? matched : answers.length ? [] : open;
  const available = pieces.filter(p => p.available), gone = pieces.filter(p => !p.available);
  const parts: string[] = [];
  let offered = available;
  if (available.length === 1 && !gone.length) {
    const [piece] = available;
    parts.push(`Sí, ${piece.name} (${piece.reference}) sigue disponible en ${formatMoney(piece.priceCents)} MXN.`,
      `Estado: ${piece.condition.toLowerCase()}.` + (piece.defects ? ` Detalles visibles: ${piece.defects}` : ""));
  } else if (available.length) parts.push((gone.length ? "De las que preguntas, siguen disponibles:" : "¿Te refieres a alguna de estas?"), ...available.map(line));
  if (gone.length && !available.length) {
    parts.push(gone.length === 1 ? `${gone[0].name} (${gone[0].reference}) ya no está disponible.` : "Esas piezas ya no están disponibles.");
    const categories = new Set(gone.map(p => categoryKey(p.category)));
    offered = inventory.filter(p => p.available && categories.has(categoryKey(p.category))).slice(0, 3);
    if (offered.length) parts.push("Tenemos algo parecido:", ...offered.map(line));
  }
  parts.push(...answers);
  if (!parts.length) return /^(hola|buen[oa]s)\b/.test(message) && message.length < 40
    ? { text: "¡Hola! Gracias por escribir. ¿Qué pieza te interesa? Puedes mandarme su enlace o su referencia.", handoff: null, pieces: [] }
    : none("No identificamos la pieza ni el tema. Contesta tú.");
  return { text: ["¡Hola!", ...parts].join("\n"), handoff: null, pieces: offer(offered) };
}
