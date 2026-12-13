-- Medio de pago de cada cobro o reembolso directo. Nulo en movimientos anteriores: no se infiere.
ALTER TABLE "SaleMovement" ADD COLUMN "method" TEXT;
