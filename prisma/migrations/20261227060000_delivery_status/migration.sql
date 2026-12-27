CREATE TABLE "DeliveryStatus" (
    "channelId" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "status" TEXT NOT NULL CHECK ("status" IN ('enviado', 'fallido', 'entregado', 'leído')),
    "occurredAt" DATETIME NOT NULL,
    PRIMARY KEY ("channelId", "externalId"),
    CONSTRAINT "DeliveryStatus_businessId_channelId_fkey" FOREIGN KEY ("businessId", "channelId") REFERENCES "MessagingChannel" ("businessId", "id") ON DELETE CASCADE ON UPDATE CASCADE
);
