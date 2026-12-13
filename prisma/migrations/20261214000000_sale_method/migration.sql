-- Medio de pago declarado al vender. Nulo en ventas anteriores: no se infiere.
ALTER TABLE "Sale" ADD COLUMN "method" TEXT;
