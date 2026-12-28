CREATE TABLE "ServiceCost" (
    "businessId" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "monthlyCents" INTEGER NOT NULL CHECK ("monthlyCents" >= 0),
    "aiCents" INTEGER NOT NULL CHECK ("aiCents" >= 0),
    "messagingCents" INTEGER NOT NULL CHECK ("messagingCents" >= 0),
    "infrastructureCents" INTEGER NOT NULL CHECK ("infrastructureCents" >= 0),
    "owner" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("businessId", "month"),
    CONSTRAINT "ServiceCost_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
