CREATE TABLE "Automation" (
    "businessId" TEXT NOT NULL PRIMARY KEY,
    "reminders" BOOLEAN NOT NULL DEFAULT false,
    "opensAt" INTEGER NOT NULL DEFAULT 9,
    "closesAt" INTEGER NOT NULL DEFAULT 20,
    "waitHours" INTEGER NOT NULL DEFAULT 20,
    "actorId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Automation_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE "Reminder" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'programado' CHECK ("status" IN ('programado', 'enviando', 'enviado', 'cancelado', 'fallido', 'incierto')),
    "reason" TEXT,
    "dueAt" DATETIME NOT NULL,
    "inboundAt" DATETIME NOT NULL,
    "scheduledAt" DATETIME NOT NULL,
    "claimedAt" DATETIME,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Reminder_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES "Conversation" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Reminder_businessId_opportunityId_fkey" FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "Reminder_conversationId_opportunityId_key" ON "Reminder"("conversationId", "opportunityId");

CREATE INDEX "Reminder_status_dueAt_idx" ON "Reminder"("status", "dueAt");
