CREATE TABLE "Reservation" (
    "productId" TEXT NOT NULL PRIMARY KEY,
    "holder" TEXT NOT NULL,
    "paidCents" INTEGER NOT NULL CHECK ("paidCents" >= 0),
    "version" TEXT NOT NULL,
    CONSTRAINT "Reservation_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "ReservationEntry" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "action" TEXT NOT NULL CHECK ("action" IN ('open','pay','cancel')),
    "amountCents" INTEGER NOT NULL,
    "method" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReservationEntry_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ReservationEntry_productId_createdAt_idx" ON "ReservationEntry"("productId", "createdAt");
