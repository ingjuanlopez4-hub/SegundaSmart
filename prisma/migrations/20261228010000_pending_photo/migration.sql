CREATE TABLE "PendingPhoto" (
    "messageId" TEXT NOT NULL PRIMARY KEY,
    "mediaId" TEXT NOT NULL CHECK(length("mediaId") BETWEEN 1 AND 200),
    "failures" INTEGER NOT NULL DEFAULT 0 CHECK ("failures" BETWEEN 0 AND 2),
    "claim" TEXT,
    "expiresAt" DATETIME,
    CHECK (("claim" IS NULL) = ("expiresAt" IS NULL)),
    FOREIGN KEY ("messageId") REFERENCES "MessagePhoto" ("messageId") ON DELETE CASCADE ON UPDATE CASCADE
);
