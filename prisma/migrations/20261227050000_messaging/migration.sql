CREATE TABLE "MessagingChannel" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "provider" TEXT NOT NULL CHECK ("provider" IN ('simulado', 'whatsapp')),
    "externalId" TEXT NOT NULL,
    "sendingEnabled" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MessagingChannel_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Conversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "externalUserId" TEXT NOT NULL,
    "customerId" TEXT,
    "name" TEXT,
    "phone" TEXT,
    "lastInboundAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Conversation_businessId_channelId_fkey" FOREIGN KEY ("businessId", "channelId") REFERENCES "MessagingChannel" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Conversation_businessId_customerId_fkey" FOREIGN KEY ("businessId", "customerId") REFERENCES "Customer" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "Message" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "businessId" TEXT NOT NULL,
    "channelId" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "direction" TEXT NOT NULL CHECK ("direction" IN ('entrante', 'saliente')),
    "status" TEXT NOT NULL CHECK ("status" IN ('recibido', 'pendiente', 'aceptado', 'rechazado', 'incierto')),
    "externalId" TEXT,
    "requestKey" TEXT,
    "actorId" TEXT,
    "body" TEXT,
    "sentAt" DATETIME NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Message_businessId_channelId_conversationId_fkey" FOREIGN KEY ("businessId", "channelId", "conversationId") REFERENCES "Conversation" ("businessId", "channelId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "MessagingChannel_provider_externalId_key" ON "MessagingChannel"("provider", "externalId");
CREATE UNIQUE INDEX "MessagingChannel_businessId_id_key" ON "MessagingChannel"("businessId", "id");
CREATE UNIQUE INDEX "Conversation_channelId_externalUserId_key" ON "Conversation"("channelId", "externalUserId");
CREATE UNIQUE INDEX "Conversation_businessId_channelId_id_key" ON "Conversation"("businessId", "channelId", "id");
CREATE INDEX "Conversation_businessId_lastInboundAt_idx" ON "Conversation"("businessId", "lastInboundAt");
CREATE UNIQUE INDEX "Message_channelId_externalId_key" ON "Message"("channelId", "externalId");
CREATE UNIQUE INDEX "Message_businessId_requestKey_key" ON "Message"("businessId", "requestKey");
CREATE INDEX "Message_conversationId_sentAt_idx" ON "Message"("conversationId", "sentAt");
