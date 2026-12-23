-- #1006: Web Push subscriptions and the new notification choices.
ALTER TABLE "SystemConfig" ADD COLUMN "vapidPublicKey" TEXT, ADD COLUMN "vapidPrivateKeyEnc" TEXT;
ALTER TABLE "products" ADD COLUMN "drinkNowYear" INTEGER;

CREATE TABLE "push_subscriptions" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" TEXT NOT NULL,
    "auth" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- "Drink it now" starts on, like the drinking window: a member who had narrowed their choice and kept it gets both.
UPDATE "users" SET "notifCategories" = array_append("notifCategories", 'drink_now') WHERE 'peak' = ANY("notifCategories");
