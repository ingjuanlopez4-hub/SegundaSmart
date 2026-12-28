CREATE TABLE "MessagePhoto" (
    "messageId" TEXT NOT NULL PRIMARY KEY,
    "available" BOOLEAN NOT NULL DEFAULT false,
    "jpeg" BLOB,
    CHECK (("available" = 0 AND "jpeg" IS NULL) OR ("available" = 1 AND "jpeg" IS NOT NULL AND length("jpeg") BETWEEN 1 AND 524288)),
    CONSTRAINT "MessagePhoto_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "Message" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
