CREATE TABLE "CustomerInterest" (
    "businessId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "categoryKey" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "detail" TEXT,
    "maxCents" INTEGER CHECK ("maxCents" > 0),
    "owner" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("businessId", "customerId", "categoryKey"),
    CONSTRAINT "CustomerInterest_businessId_customerId_fkey" FOREIGN KEY ("businessId", "customerId") REFERENCES "Customer" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
