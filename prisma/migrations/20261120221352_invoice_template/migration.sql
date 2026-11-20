-- CreateEnum
CREATE TYPE "InvoiceTemplate" AS ENUM ('CLASSIC', 'MODERN', 'COMPACT');

-- AlterTable
ALTER TABLE "InvoiceSettings" ADD COLUMN     "invoiceTemplate" "InvoiceTemplate" NOT NULL DEFAULT 'CLASSIC';
