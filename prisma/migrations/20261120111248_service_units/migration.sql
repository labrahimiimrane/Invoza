-- CreateEnum
CREATE TYPE "UnitType" AS ENUM ('HOUR', 'DAY', 'PROJECT', 'ITEM');

-- AlterTable
ALTER TABLE "InvoiceItem" ADD COLUMN     "unitType" "UnitType";

-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "unitType" "UnitType" NOT NULL DEFAULT 'ITEM';
