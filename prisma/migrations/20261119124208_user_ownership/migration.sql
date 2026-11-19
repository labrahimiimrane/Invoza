-- Feature 13: every business record belongs to one user.
-- Existing rows go to the only registered account. If there is existing data and
-- not exactly one account, the guard below aborts before any change, and the
-- transaction leaves the schema and data untouched.
BEGIN;

DO $$
DECLARE
  user_count integer;
  data_count bigint;
BEGIN
  SELECT count(*) INTO user_count FROM "user";
  SELECT (SELECT count(*) FROM "Client")
       + (SELECT count(*) FROM "Service")
       + (SELECT count(*) FROM "Invoice")
       + (SELECT count(*) FROM "BusinessProfile")
    INTO data_count;

  IF data_count > 0 AND user_count <> 1 THEN
    RAISE EXCEPTION 'Cannot assign existing Invoza data: found % user accounts, expected exactly 1. Register the owner account first (and only that account), then rerun the migration.', user_count;
  END IF;

  -- The seeded settings row only holds defaults; without a single owner it is
  -- dropped and recreated per user on first use.
  IF user_count <> 1 THEN
    DELETE FROM "InvoiceSettings";
  END IF;
END $$;

-- Add ownership columns, assign existing rows, then require them.
ALTER TABLE "BusinessProfile" ADD COLUMN "userId" TEXT, ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "InvoiceSettings" ADD COLUMN "userId" TEXT, ALTER COLUMN "id" DROP DEFAULT;
ALTER TABLE "Client" ADD COLUMN "userId" TEXT;
ALTER TABLE "Service" ADD COLUMN "userId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "userId" TEXT;

-- The guard guarantees exactly one user whenever any of these tables has rows.
UPDATE "BusinessProfile" SET "userId" = (SELECT "id" FROM "user");
UPDATE "InvoiceSettings" SET "userId" = (SELECT "id" FROM "user");
UPDATE "Client" SET "userId" = (SELECT "id" FROM "user");
UPDATE "Service" SET "userId" = (SELECT "id" FROM "user");
UPDATE "Invoice" SET "userId" = (SELECT "id" FROM "user");

ALTER TABLE "BusinessProfile" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "InvoiceSettings" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Client" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Service" ALTER COLUMN "userId" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "userId" SET NOT NULL;

-- Indexes and uniqueness: one profile and one settings row per user, invoice
-- numbers unique per user. The composite unique exists before the global one goes.
CREATE UNIQUE INDEX "BusinessProfile_userId_key" ON "BusinessProfile"("userId");
CREATE UNIQUE INDEX "InvoiceSettings_userId_key" ON "InvoiceSettings"("userId");
CREATE INDEX "Client_userId_idx" ON "Client"("userId");
CREATE INDEX "Service_userId_idx" ON "Service"("userId");
CREATE INDEX "Invoice_userId_idx" ON "Invoice"("userId");
CREATE UNIQUE INDEX "Invoice_userId_number_key" ON "Invoice"("userId", "number");
DROP INDEX "Invoice_number_key";

ALTER TABLE "BusinessProfile" ADD CONSTRAINT "BusinessProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceSettings" ADD CONSTRAINT "InvoiceSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Client" ADD CONSTRAINT "Client_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
