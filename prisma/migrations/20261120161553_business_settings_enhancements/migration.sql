-- AlterTable
ALTER TABLE "BusinessProfile" ADD COLUMN     "taxId" TEXT,
ADD COLUMN     "website" TEXT;

-- AlterTable
ALTER TABLE "InvoiceSettings" ADD COLUMN     "defaultPaymentInstructions" TEXT,
ADD COLUMN     "defaultPaymentTermsDays" INTEGER,
ADD COLUMN     "footerText" TEXT;
