CREATE UNIQUE INDEX "Opportunity_businessId_productId_id_key" ON "Opportunity"("businessId", "productId", "id");
CREATE TABLE "ReservationLink" (
    "productId" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    CONSTRAINT "ReservationLink_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Reservation" ("productId") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReservationLink_businessId_productId_opportunityId_fkey" FOREIGN KEY ("businessId", "productId", "opportunityId") REFERENCES "Opportunity" ("businessId", "productId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
