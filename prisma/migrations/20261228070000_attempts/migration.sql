CREATE TABLE "Attempt" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "count" INTEGER NOT NULL DEFAULT 1,
    "expiresAt" BIGINT NOT NULL
);

CREATE INDEX "Attempt_expiresAt_idx" ON "Attempt"("expiresAt");
