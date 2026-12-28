import type { Draft } from "@/lib/messaging/draft";

/** El asistente propone o explica por qué debe contestar una persona. Nunca envía. */
export function DraftNote({ draft }: { draft: Draft | null }) {
  if (!draft) return null;
  return draft.text ? <section className="draft-note" aria-label="Borrador sugerido"><small>Borrador sugerido con tu inventario</small><p>{draft.text}</p>
    {draft.unread.length > 0 && <p role="status"><strong>Revisa antes de usarlo.</strong> El borrador no contesta esto: {draft.unread.slice(0, 5).map(word => `«${word}»`).join(", ")}.</p>}</section>
    : <p role="status"><strong>Contesta tú.</strong> {draft.handoff}</p>;
}
