-- Costo pendiente: la pieza se registra sin costo conocido (costCents queda en 0
-- y no se usa para ganancias hasta completarlo). Aditiva: no reescribe filas.
ALTER TABLE "Product" ADD COLUMN "costPending" BOOLEAN NOT NULL DEFAULT false;
