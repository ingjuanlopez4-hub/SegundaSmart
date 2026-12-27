CREATE TABLE "Customer" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastContactAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Customer_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Opportunity" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "saleId" TEXT,
    "origin" TEXT NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "nextAction" TEXT,
    "lossReason" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Opportunity_businessId_customerId_fkey" FOREIGN KEY ("businessId", "customerId") REFERENCES "Customer" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Opportunity_businessId_productId_fkey" FOREIGN KEY ("businessId", "productId") REFERENCES "Product" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Opportunity_businessId_productId_saleId_fkey" FOREIGN KEY ("businessId", "productId", "saleId") REFERENCES "Sale" ("businessId", "productId", "id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ContactEvent" (
    "businessId" TEXT NOT NULL,
    "requestKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "actorId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("businessId", "requestKey"),
    CONSTRAINT "ContactEvent_businessId_opportunityId_fkey" FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Customer_businessId_phone_key" ON "Customer"("businessId", "phone");

CREATE UNIQUE INDEX "Customer_businessId_id_key" ON "Customer"("businessId", "id");

CREATE UNIQUE INDEX "Opportunity_saleId_key" ON "Opportunity"("saleId");

CREATE INDEX "Opportunity_businessId_updatedAt_idx" ON "Opportunity"("businessId", "updatedAt");

CREATE UNIQUE INDEX "Opportunity_businessId_customerId_productId_key" ON "Opportunity"("businessId", "customerId", "productId");

CREATE UNIQUE INDEX "Opportunity_businessId_id_key" ON "Opportunity"("businessId", "id");

CREATE UNIQUE INDEX "Opportunity_businessId_productId_saleId_key" ON "Opportunity"("businessId", "productId", "saleId");

CREATE INDEX "ContactEvent_businessId_opportunityId_createdAt_idx" ON "ContactEvent"("businessId", "opportunityId", "createdAt");

CREATE UNIQUE INDEX "Product_businessId_id_key" ON "Product"("businessId", "id");

CREATE UNIQUE INDEX "Sale_businessId_productId_id_key" ON "Sale"("businessId", "productId", "id");
