import { z } from "zod";

// Ejercicio local con las fotos de ejemplo de public/demo. Tamaños en bytes.
export const samples = {
  chamarra: { caption: "¿Tienes esta chamarra en talla M?", name: "Chamarra de mezclilla", bytes: 44278 },
  bolsa: { caption: "También me interesa esta bolsa.", name: "Bolsa negra", bytes: 19276 },
};
export const photoKeys = ["chamarra", "bolsa"] as const;
type Photo = typeof photoKeys[number];
export type Chat = { photos: Photo[]; expanded: boolean; replies: string[] };
export const initialChat = (): Chat => ({ photos: [], expanded: false, replies: [] });
export const usedBytes = (chat: Chat) => chat.photos.reduce((sum, key) => sum + samples[key].bytes, 0);
export const quota = (chat: Chat) => (chat.expanded ? 96 : 48) * 1024;
export const fits = (chat: Chat, key: Photo) => usedBytes(chat) + samples[key].bytes <= quota(chat);
export const replyText = z.string().trim().min(1).max(4000);
export type ChatChange = { type: "message" } & (
  | { action: "recover"; photo: Photo }
  | { action: "expand" | "restart" }
  | { action: "reply"; body: string }
);

export function updateChat(chat: Chat, change: ChatChange): Chat {
  switch (change.action) {
    case "restart": return initialChat();
    case "expand": return { ...chat, expanded: true };
    case "reply": {
      const parsed = replyText.safeParse(change.body);
      if (!parsed.success) throw new Error("Escribe una respuesta de hasta 4000 caracteres.");
      return { ...chat, replies: [...chat.replies, parsed.data] };
    }
    case "recover": {
      const key = z.enum(photoKeys).parse(change.photo);
      if (chat.photos.includes(key)) return chat;
      if (!fits(chat, key)) throw new Error("No hay espacio para esta foto. Amplía la cuota de prueba.");
      return { ...chat, photos: [...chat.photos, key] };
    }
  }
}
