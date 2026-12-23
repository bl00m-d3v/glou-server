-- #1008: named rows and columns, disabled cells, double depth, nested storage.
ALTER TABLE "cellars"
  ADD COLUMN "columnLabels" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "rowLabels" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "disabledSlots" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "depth" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "parentId" TEXT;
ALTER TABLE "cellars" ADD CONSTRAINT "cellars_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "cellars"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "cellars" ADD CONSTRAINT "cellars_depth_range" CHECK ("depth" BETWEEN 1 AND 2);

ALTER TABLE "item_slots" ADD COLUMN "depth" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "item_slots" ADD CONSTRAINT "item_slots_depth_range" CHECK ("depth" BETWEEN 1 AND 2);
DROP INDEX "item_slots_cell_unique";
CREATE UNIQUE INDEX "item_slots_cell_unique" ON "item_slots"("cellarId", "column", "row", "depth") WHERE "deletedAt" IS NULL;
