-- FEAT-124: restock link of a wine, photo and known wine of a wish.
ALTER TABLE "products" ADD COLUMN "restockUrl" TEXT;
ALTER TABLE "wishlist_items" ADD COLUMN "productId" TEXT, ADD COLUMN "photoUrl" TEXT;
ALTER TABLE "wishlist_items" ADD CONSTRAINT "wishlist_items_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE SET NULL ON UPDATE CASCADE;
