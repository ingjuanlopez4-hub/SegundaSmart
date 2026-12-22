// Formato persistido de Sale.id. Los reintentos de versiones anteriores deben producir el mismo ID.
export async function saleReceiptId(businessId: string, operationId: string) {
  const key = new TextEncoder().encode(businessId + ":" + operationId);
  const digest = await crypto.subtle.digest("SHA-256", key);
  return "sync_" + Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
