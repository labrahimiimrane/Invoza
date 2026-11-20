-- Feature 30: every record belongs to a business (a workspace), and a user may
-- own several businesses. Before this migration BusinessProfile.userId is
-- unique, so each user has at most one business and existing rows go to it.
-- If any account owns data but has no business profile, the guard aborts before
-- any change, and the transaction leaves the schema and data untouched.
BEGIN;

DO $$
DECLARE
  orphan_count integer;
BEGIN
  SELECT count(*) INTO orphan_count
  FROM (
    SELECT "userId" FROM "Client"
    UNION SELECT "userId" FROM "Service"
    UNION SELECT "userId" FROM "Invoice"
    UNION SELECT "userId" FROM "Estimate"
    UNION SELECT "userId" FROM "Payment"
    UNION SELECT "userId" FROM "InvoiceSettings"
  ) owners
  WHERE NOT EXISTS (SELECT 1 FROM "BusinessProfile" bp WHERE bp."userId" = owners."userId");

  IF orphan_count > 0 THEN
    RAISE EXCEPTION 'Cannot assign existing Invoza data to a business: % account(s) have data but no business profile. Save a business profile in Settings for every account with data, then rerun the migration.', orphan_count;
  END IF;
END $$;

-- Add the business columns, assign each row to its owner's business, then require them.
ALTER TABLE "Client" ADD COLUMN "businessId" TEXT;
ALTER TABLE "Service" ADD COLUMN "businessId" TEXT;
ALTER TABLE "Invoice" ADD COLUMN "businessId" TEXT;
ALTER TABLE "Estimate" ADD COLUMN "businessId" TEXT;
ALTER TABLE "Payment" ADD COLUMN "businessId" TEXT;
ALTER TABLE "InvoiceSettings" ADD COLUMN "businessId" TEXT;

UPDATE "Client" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";
UPDATE "Service" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";
UPDATE "Invoice" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";
UPDATE "Estimate" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";
UPDATE "Payment" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";
UPDATE "InvoiceSettings" t SET "businessId" = bp."id" FROM "BusinessProfile" bp WHERE bp."userId" = t."userId";

ALTER TABLE "Client" ALTER COLUMN "businessId" SET NOT NULL;
ALTER TABLE "Service" ALTER COLUMN "businessId" SET NOT NULL;
ALTER TABLE "Invoice" ALTER COLUMN "businessId" SET NOT NULL;
ALTER TABLE "Estimate" ALTER COLUMN "businessId" SET NOT NULL;
ALTER TABLE "Payment" ALTER COLUMN "businessId" SET NOT NULL;
ALTER TABLE "InvoiceSettings" ALTER COLUMN "businessId" SET NOT NULL;

-- A user may now own several businesses; numbers and settings are per business.
DROP INDEX "BusinessProfile_userId_key";
CREATE INDEX "BusinessProfile_userId_idx" ON "BusinessProfile"("userId");

DROP INDEX "Invoice_userId_number_key";
CREATE UNIQUE INDEX "Invoice_businessId_number_key" ON "Invoice"("businessId", "number");
DROP INDEX "Estimate_userId_number_key";
CREATE UNIQUE INDEX "Estimate_businessId_number_key" ON "Estimate"("businessId", "number");

DROP INDEX "InvoiceSettings_userId_key";
CREATE INDEX "InvoiceSettings_userId_idx" ON "InvoiceSettings"("userId");
CREATE UNIQUE INDEX "InvoiceSettings_businessId_key" ON "InvoiceSettings"("businessId");

CREATE INDEX "Client_businessId_idx" ON "Client"("businessId");
CREATE INDEX "Service_businessId_idx" ON "Service"("businessId");
CREATE INDEX "Invoice_businessId_idx" ON "Invoice"("businessId");
CREATE INDEX "Estimate_businessId_idx" ON "Estimate"("businessId");
CREATE INDEX "Payment_businessId_idx" ON "Payment"("businessId");

ALTER TABLE "Client" ADD CONSTRAINT "Client_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Service" ADD CONSTRAINT "Service_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Estimate" ADD CONSTRAINT "Estimate_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InvoiceSettings" ADD CONSTRAINT "InvoiceSettings_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "BusinessProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
