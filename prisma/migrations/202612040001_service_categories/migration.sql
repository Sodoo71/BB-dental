BEGIN;
-- Public service categories (home page cards, price list). Created from the
-- existing Service.category values; services are linked by name. The text
-- column Service.category is kept, so nothing existing changes or is lost.
CREATE TABLE "ServiceCategory" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "icon" TEXT NOT NULL DEFAULT '',
  "imageUrl" TEXT NOT NULL DEFAULT '',
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "active" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "ServiceCategory_name_check" CHECK (length(trim("name")) BETWEEN 1 AND 100)
);
CREATE UNIQUE INDEX "ServiceCategory_name_key" ON "ServiceCategory"("name");

INSERT INTO "ServiceCategory" ("id", "name", "sortOrder")
SELECT gen_random_uuid()::text, c.name, (row_number() OVER (ORDER BY min(c.sort), c.name)) - 1
FROM (
  SELECT trim("category") AS name, min("sortOrder") AS sort
  FROM "Service"
  WHERE trim("category") <> ''
  GROUP BY trim("category")
) c
GROUP BY c.name;

ALTER TABLE "Service" ADD COLUMN "categoryId" TEXT;
UPDATE "Service" s SET "categoryId" = c."id"
FROM "ServiceCategory" c WHERE c."name" = trim(s."category");
ALTER TABLE "Service" ADD CONSTRAINT "Service_categoryId_fkey"
  FOREIGN KEY ("categoryId") REFERENCES "ServiceCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "Service_categoryId_idx" ON "Service"("categoryId");
COMMIT;
