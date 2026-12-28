CREATE TABLE "BusinessProfile" (
    "businessId" TEXT NOT NULL PRIMARY KEY,
    "whatsapp" TEXT,
    "hours" TEXT,
    "location" TEXT,
    "delivery" TEXT,
    "payments" TEXT,
    "layaway" TEXT,
    "attributionDays" INTEGER NOT NULL DEFAULT 7 CHECK ("attributionDays" BETWEEN 1 AND 90),
    "serviceCents" INTEGER CHECK ("serviceCents" >= 0),
    "extraCents" INTEGER CHECK ("extraCents" >= 0),
    "baselineMarginCents" INTEGER CHECK ("baselineMarginCents" >= 0),
    "updatedAt" DATETIME NOT NULL,
    FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Intervention" (
    "messageId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "origin" TEXT NOT NULL CHECK ("origin" IN ('manual', 'borrador', 'seguimiento')),
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY ("messageId", "opportunityId"),
    FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "Intervention_businessId_opportunityId_idx" ON "Intervention"("businessId", "opportunityId");
CREATE TABLE "ScheduledMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "priceCents" INTEGER NOT NULL,
    "anchorAt" DATETIME NOT NULL,
    "dueAt" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'programado' CHECK ("status" IN ('programado', 'enviado', 'cancelado', 'fallido', 'incierto')),
    "reason" TEXT,
    "actorId" TEXT NOT NULL,
    "owner" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY ("businessId", "channelId", "conversationId") REFERENCES "Conversation" ("businessId", "channelId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "ScheduledMessage_status_dueAt_idx" ON "ScheduledMessage"("status", "dueAt");
CREATE INDEX "ScheduledMessage_businessId_conversationId_idx" ON "ScheduledMessage"("businessId", "conversationId");
CREATE UNIQUE INDEX "ScheduledMessage_active_key" ON "ScheduledMessage"("businessId", "conversationId") WHERE "status" = 'programado';
