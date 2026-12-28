CREATE UNIQUE INDEX "Conversation_businessId_id_key" ON "Conversation"("businessId", "id");

CREATE TABLE "Inquiry" (
    "businessId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "opportunityId" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY ("conversationId", "opportunityId"),
    CONSTRAINT "Inquiry_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES "Conversation" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Inquiry_businessId_opportunityId_fkey" FOREIGN KEY ("businessId", "opportunityId") REFERENCES "Opportunity" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
