import { reportZone } from "@/lib/report-day";

export const messageDate = new Intl.DateTimeFormat("es-MX", { timeZone: reportZone, dateStyle: "medium", timeStyle: "short" });
export const messageText = (body: string | null) => body ?? "Contenido que no es texto. Revísalo en la aplicación del canal.";
const statuses: Record<string, string> = {
  recibido: "Recibido", pendiente: "Sin confirmar", aceptado: "Aceptado por el canal", rechazado: "No se envió", incierto: "Sin confirmar",
  enviado: "Enviado", entregado: "Entregado", leído: "Leído", fallido: "No se entregó",
};
export const statusLabel = (status: string) => statuses[status] ?? status;
const reminders: Record<string, string> = { enviando: "Enviando.", enviado: "Enviado.", cancelado: "No se envió.", fallido: "No se envió.", incierto: "Sin confirmar." };
export const reminderLabel = (status: string) => reminders[status] ?? status;
