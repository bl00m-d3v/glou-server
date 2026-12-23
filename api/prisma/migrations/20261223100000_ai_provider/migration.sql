-- #1000: the AI provider choice. #1002: what a scan job reads.
CREATE TYPE "AiMode" AS ENUM ('NONE', 'PRIVATE', 'PUBLIC');
CREATE TYPE "AiProvider" AS ENUM ('OPENROUTER', 'MISTRAL');

ALTER TABLE "SystemConfig"
  ADD COLUMN "aiMode" "AiMode" NOT NULL DEFAULT 'PRIVATE',
  ADD COLUMN "aiProvider" "AiProvider" NOT NULL DEFAULT 'OPENROUTER',
  ADD COLUMN "aiModel" TEXT,
  ADD COLUMN "openrouterKeyEnc" TEXT,
  ADD COLUMN "mistralKeyEnc" TEXT,
  ADD COLUMN "aiSommelierFields" TEXT[] DEFAULT ARRAY['name', 'producer', 'vintage', 'style', 'grapes', 'region', 'maturity']::TEXT[],
  ADD COLUMN "openrouterPkceEnc" TEXT,
  ADD COLUMN "openrouterPkceBy" TEXT,
  ADD COLUMN "openrouterPkceAt" TIMESTAMP(3);

ALTER TABLE "scan_jobs" ADD COLUMN "kind" TEXT NOT NULL DEFAULT 'label';
