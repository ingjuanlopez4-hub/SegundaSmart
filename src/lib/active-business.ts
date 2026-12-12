// Shared by API routes and client forms: keep this module free of server-only imports.
export const BUSINESS_CHANGED = "BUSINESS_CHANGED";
export const businessChangedMessage =
  "Cambiaste de negocio en otra pestaña o dispositivo. Recarga la página para seguir con el negocio activo; no se guardó nada.";

/**
 * The active business lives on the account (`User.businessId`) and is shared by
 * every tab and device. Forms send the business they were rendered for; a
 * mismatch means another tab switched business, so the write is refused
 * instead of silently landing in a business the person is not looking at.
 * The sent value is never used to choose where to write.
 */
export function rejectIfBusinessChanged(activeBusinessId: string, sentBusinessId: unknown) {
  if (sentBusinessId === activeBusinessId) return null;
  return Response.json({ error: businessChangedMessage, code: BUSINESS_CHANGED }, { status: 409 });
}
