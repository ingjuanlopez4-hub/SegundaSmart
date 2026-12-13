CREATE TABLE "Bale" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "investment" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Bale_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "BaleItem" (
    "productId" TEXT NOT NULL PRIMARY KEY,
    "baleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    CONSTRAINT "BaleItem_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "BaleItem_baleId_fkey" FOREIGN KEY ("baleId") REFERENCES "Bale" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "BaleMovement" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "productId" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "BaleMovement_productId_fkey" FOREIGN KEY ("productId") REFERENCES "BaleItem" ("productId") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Bale_businessId_name_key" ON "Bale"("businessId", "name");

CREATE UNIQUE INDEX "BaleItem_baleId_position_key" ON "BaleItem"("baleId", "position");

CREATE INDEX "BaleMovement_productId_idx" ON "BaleMovement"("productId");
