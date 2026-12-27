import { reportZone } from "@/lib/report-day";

export const messageDate = new Intl.DateTimeFormat("es-MX", { timeZone: reportZone, dateStyle: "medium", timeStyle: "short" });
export const messageText = (body: string | null) => body ?? "Contenido que no es texto. Revísalo en la aplicación del canal.";
const statuses: Record<string, string> = {
  recibido: "Recibido", pendiente: "Sin confirmar", aceptado: "Aceptado por el canal", rechazado: "No se envió", incierto: "Sin confirmar",
};
export const statusLabel = (status: string) => statuses[status] ?? status;
