CREATE TABLE "FollowUp" (
    "businessId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "dueDay" TEXT NOT NULL,
    PRIMARY KEY ("businessId", "opportunityId"),
    CONSTRAINT "FollowUp_businessId_opportunityId_fkey" FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "FollowUp_businessId_dueDay_idx" ON "FollowUp"("businessId", "dueDay");
