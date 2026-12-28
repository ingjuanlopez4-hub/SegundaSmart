CREATE TABLE "BusinessProfile" (
    "businessId" TEXT NOT NULL PRIMARY KEY,
    "whatsapp" TEXT,
    "hours" TEXT,
    "location" TEXT,
    "delivery" TEXT,
    "payment" TEXT,
    "reservations" TEXT,
    CONSTRAINT "BusinessProfile_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
