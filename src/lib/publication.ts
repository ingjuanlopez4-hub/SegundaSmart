export const channels = ["WhatsApp", "Facebook", "Instagram"] as const;
export type Channel = typeof channels[number];
export type Draft = { text: string; source: "ai" | "local" };

export function template(description: string, channel: Channel): Draft {
  const invitation = {
    WhatsApp: "¿Te interesa? Escríbeme y te cuento más.",
    Facebook: "Consulta la ficha y mándame un mensaje si tienes preguntas.",
    Instagram: "Escríbeme por mensaje directo para conocer más detalles.\n\n#SegundaMano #Reutiliza",
  }[channel];
  const text = description.trim();
  const combined = [text, invitation].filter(Boolean).join("\n\n");
  return { text: combined.length <= 1200 ? combined : text, source: "local" };
}
