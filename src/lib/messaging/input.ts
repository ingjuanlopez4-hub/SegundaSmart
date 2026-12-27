import { z } from "zod";
import { requestKey } from "../validation";

export const replyInput = z.object({
  businessId: z.string().cuid(), conversationId: z.string().cuid(), requestKey,
  body: z.string().trim().min(1, "Escribe un mensaje").max(4000, "Usa hasta 4000 caracteres"),
}).strict();
