-- CreateEnum
CREATE TYPE "DiscountType" AS ENUM ('FIXED', 'PERCENT');

-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "discountTotal" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "discountType" "DiscountType",
ADD COLUMN     "discountValue" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "InvoiceItem" ADD COLUMN     "discountAllocation" DECIMAL(12,2) NOT NULL DEFAULT 0;

