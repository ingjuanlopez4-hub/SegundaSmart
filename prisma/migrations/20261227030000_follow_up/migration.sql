CREATE TABLE "FollowUp" (
    "businessId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "dueOn" TEXT NOT NULL CHECK ("dueOn" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
    PRIMARY KEY ("businessId", "opportunityId"),
    CONSTRAINT "FollowUp_businessId_opportunityId_fkey" FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "FollowUp_businessId_dueOn_idx" ON "FollowUp"("businessId", "dueOn");
