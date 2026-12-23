-- #1005: glasses served from an open bottle, and how it is kept.
ALTER TABLE "bottles" ADD COLUMN "preservation" TEXT, ADD COLUMN "openReminderSentAt" TIMESTAMP(3);

CREATE TABLE "pours" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "volumeMl" INTEGER NOT NULL,
    "pouredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT,
    CONSTRAINT "pours_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "pours_itemId_pouredAt_idx" ON "pours"("itemId", "pouredAt");
ALTER TABLE "pours" ADD CONSTRAINT "pours_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "bottles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "pours" ADD CONSTRAINT "pours_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
