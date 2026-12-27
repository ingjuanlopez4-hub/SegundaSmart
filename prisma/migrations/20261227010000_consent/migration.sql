CREATE TABLE "CustomerConsent" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL CHECK ("purpose" IN ('Seguimiento', 'Promociones')),
    "granted" BOOLEAN NOT NULL CHECK ("granted" IN (0, 1)),
    "source" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "requestKey" TEXT NOT NULL,
    "previousId" INTEGER,
    CONSTRAINT "CustomerConsent_businessId_customerId_fkey" FOREIGN KEY ("businessId", "customerId") REFERENCES "Customer" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "CustomerConsent_businessId_requestKey_key" ON "CustomerConsent"("businessId", "requestKey");
CREATE INDEX "CustomerConsent_businessId_customerId_purpose_id_idx" ON "CustomerConsent"("businessId", "customerId", "purpose", "id");
