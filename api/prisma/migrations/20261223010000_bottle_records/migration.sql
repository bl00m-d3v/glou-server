-- #1028: an optional record per bottle of a wine. The bottle count stays the
-- reference: these rows describe some of the bottles, they do not count them.
CREATE TABLE "bottle_records" (
    "id" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "acquiredAt" DATE,
    "source" TEXT,
    "price" DECIMAL(12,2),
    "note" TEXT,
    "leftAt" DATE,
    "leftReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bottle_records_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "bottle_records_productId_idx" ON "bottle_records"("productId");

ALTER TABLE "bottle_records" ADD CONSTRAINT "bottle_records_productId_fkey"
    FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
