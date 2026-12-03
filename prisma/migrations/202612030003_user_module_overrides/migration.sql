BEGIN;
-- Per-user module permissions. Effective access = role defaults (lib/modules.ts)
-- plus these overrides. No row = role default.
CREATE TABLE "UserModuleOverride" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "userId" TEXT NOT NULL,
  "module" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL,
  "updatedById" TEXT,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "UserModuleOverride_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "UserModuleOverride_module_check" CHECK (length("module") BETWEEN 1 AND 64)
);
CREATE UNIQUE INDEX "UserModuleOverride_userId_module_key"
  ON "UserModuleOverride"("userId", "module");
COMMIT;
