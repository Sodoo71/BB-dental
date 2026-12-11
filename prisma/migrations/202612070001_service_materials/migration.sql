BEGIN;
-- BOM: which inventory items (and how many) one service consumes. Recording a
-- treatment for the service deducts exactly these, replacing the old guess by
-- name keywords. Additive only: nothing existing changes.
CREATE TABLE "ServiceMaterial" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "serviceId" TEXT NOT NULL,
  "itemId" TEXT NOT NULL,
  "quantity" INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT "ServiceMaterial_serviceId_fkey"
    FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ServiceMaterial_itemId_fkey"
    FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ServiceMaterial_quantity_check" CHECK ("quantity" BETWEEN 1 AND 1000)
);
CREATE UNIQUE INDEX "ServiceMaterial_serviceId_itemId_key" ON "ServiceMaterial"("serviceId", "itemId");
CREATE INDEX "ServiceMaterial_itemId_idx" ON "ServiceMaterial"("itemId");
ALTER TABLE "ServiceMaterial" ENABLE ROW LEVEL SECURITY;
COMMIT;
