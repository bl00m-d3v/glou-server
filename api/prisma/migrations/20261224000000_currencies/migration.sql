-- #1004: a currency per purchase, and the last observed price in the value rule.
ALTER TABLE "bottles" ADD COLUMN "paidPrice" DECIMAL(14,2), ADD COLUMN "paidCurrency" TEXT, ADD COLUMN "observedPrice" DECIMAL(12,2);
ALTER TABLE "products" ADD COLUMN "seenPriceEur" DECIMAL(12,2);

CREATE TABLE "exchange_rates" (
    "currency" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "perEur" DECIMAL(18,6) NOT NULL,
    CONSTRAINT "exchange_rates_pkey" PRIMARY KEY ("currency", "day")
);

-- A price seen in euros needs no rate; another currency is converted by the API.
CREATE FUNCTION "products_seen_price_eur"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."seenPrice" IS NULL THEN NEW."seenPriceEur" := NULL;
  ELSIF NEW."seenPriceCurrency" = 'EUR' THEN NEW."seenPriceEur" := NEW."seenPrice";
  ELSIF TG_OP = 'UPDATE' AND (NEW."seenPrice" IS DISTINCT FROM OLD."seenPrice"
      OR NEW."seenPriceCurrency" IS DISTINCT FROM OLD."seenPriceCurrency") THEN NEW."seenPriceEur" := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "products_seen_price_eur" BEFORE INSERT OR UPDATE ON "products"
  FOR EACH ROW EXECUTE FUNCTION "products_seen_price_eur"();

-- The price seen is the one of a 75 cl bottle of that wine: no other size takes it.
CREATE FUNCTION "bottles_observed_price"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."observedPrice" := NULL;
  IF coalesce(btrim(NEW."bottleSize"), '') IN ('', '75cl') THEN
    SELECT p."seenPriceEur" INTO NEW."observedPrice" FROM "products" p
      WHERE p."id" = NEW."productId" AND p."category" IN ('wine', 'sparkling');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER "bottles_observed_price" BEFORE INSERT OR UPDATE OF "productId", "bottleSize", "observedPrice" ON "bottles"
  FOR EACH ROW EXECUTE FUNCTION "bottles_observed_price"();

CREATE FUNCTION "products_observed_price_spread"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE "bottles" SET "observedPrice" = NULL WHERE "productId" = NEW."id";
  RETURN NULL;
END $$;
CREATE TRIGGER "products_observed_price_spread" AFTER UPDATE ON "products" FOR EACH ROW
  WHEN (OLD."seenPriceEur" IS DISTINCT FROM NEW."seenPriceEur" OR OLD."category" IS DISTINCT FROM NEW."category")
  EXECUTE FUNCTION "products_observed_price_spread"();

UPDATE "products" SET "seenPriceEur" = "seenPrice" WHERE "seenPriceCurrency" = 'EUR';
