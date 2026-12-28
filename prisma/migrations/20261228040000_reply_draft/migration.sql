CREATE TABLE "ReplyDraft" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "messageId" TEXT NOT NULL,
    "source" TEXT NOT NULL CHECK ("source" IN ('reglas', 'ia')),
    "body" TEXT NOT NULL,
    "facts" TEXT NOT NULL,
    "sentMessageId" TEXT,
    "edited" BOOLEAN,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ReplyDraft_businessId_conversationId_fkey" FOREIGN KEY ("businessId", "conversationId") REFERENCES "Conversation" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReplyDraft_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReplyDraft_sentMessageId_fkey" FOREIGN KEY ("sentMessageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ReplyDraft_sentMessageId_key" ON "ReplyDraft"("sentMessageId");

CREATE INDEX "ReplyDraft_businessId_conversationId_idx" ON "ReplyDraft"("businessId", "conversationId");
