-- AlterTable
ALTER TABLE "Invoice" ADD COLUMN     "sourceEstimateId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Invoice_sourceEstimateId_key" ON "Invoice"("sourceEstimateId");

-- AddForeignKey
ALTER TABLE "Invoice" ADD CONSTRAINT "Invoice_sourceEstimateId_fkey" FOREIGN KEY ("sourceEstimateId") REFERENCES "Estimate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

