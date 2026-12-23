-- FEAT-130/131/132: read-only members (#1012), single sign-on (#998), outside AI assistant (#997).
ALTER TABLE "User" ADD COLUMN "isViewer" BOOLEAN NOT NULL DEFAULT false, ADD COLUMN "oidcSubject" TEXT;
CREATE UNIQUE INDEX "User_oidcSubject_key" ON "User"("oidcSubject");
ALTER TABLE "SystemConfig" ADD COLUMN "assistantEnabled" BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE "assistant_tokens" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "tokenHash" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lastUsedAt" TIMESTAMP(3),
  CONSTRAINT "assistant_tokens_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "assistant_tokens_userId_key" ON "assistant_tokens"("userId");
CREATE UNIQUE INDEX "assistant_tokens_tokenHash_key" ON "assistant_tokens"("tokenHash");
ALTER TABLE "assistant_tokens" ADD CONSTRAINT "assistant_tokens_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
