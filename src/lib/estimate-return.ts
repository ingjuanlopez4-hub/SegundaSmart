// Sin dependencias de servidor: Resultados y la calculadora pública usan la misma fórmula.
export function estimateReturn(input: {
  monthly: number; ai: number; messaging: number; infrastructure: number; incrementalMargin: number | null;
}) {
  const costs = [input.monthly, input.ai, input.messaging, input.infrastructure];
  const cost = costs.reduce((sum, value) => sum + value, 0);
  const margin = input.incrementalMargin;
  if (costs.some(c => !Number.isSafeInteger(c) || c < 0) || !Number.isSafeInteger(cost) ||
    (margin !== null && (!Number.isSafeInteger(margin) || !Number.isSafeInteger(margin - cost))))
    throw new RangeError("Importes inválidos en centavos");
  const net = margin === null ? null : margin - cost;
  return { cost, net, roi: net === null || cost === 0 ? null : 100 * (net / cost) };
}

/** Con las cifras que escribe la persona. Los porcentajes son enteros de 0 a 100. */
export function simulateReturn({ missed, share, price, cost, monthly }: { missed: number; share: number; price: number; cost: number; monthly: number }) {
  const sales = Math.floor(missed * share / 100);
  return { sales, margin: sales * (price - cost), ...estimateReturn({ monthly, ai: 0, messaging: 0, infrastructure: 0, incrementalMargin: sales * (price - cost) }) };
}
