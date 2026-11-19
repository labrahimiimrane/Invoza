-- AlterEnum
ALTER TYPE "InvoiceStatus" ADD VALUE 'CANCELLED';

-- Paid and Overdue are now derived from payments and the due date, so no row
-- stores them. Invoices whose payments cover the total derive as Paid again.
UPDATE "Invoice" SET "status" = 'UNPAID' WHERE "status" IN ('PAID', 'OVERDUE');
