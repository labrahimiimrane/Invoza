-- CreateEnum
CREATE TYPE "DocumentFont" AS ENUM ('SANS', 'SERIF', 'MONO');

-- CreateEnum
CREATE TYPE "LogoPosition" AS ENUM ('LEFT', 'CENTER', 'RIGHT');

-- CreateEnum
CREATE TYPE "LogoSize" AS ENUM ('SMALL', 'MEDIUM', 'LARGE');

-- AlterTable
ALTER TABLE "InvoiceSettings" ADD COLUMN     "accentColor" TEXT,
ADD COLUMN     "documentFont" "DocumentFont" NOT NULL DEFAULT 'SANS',
ADD COLUMN     "estimateTitle" TEXT,
ADD COLUMN     "invoiceTitle" TEXT,
ADD COLUMN     "logoPosition" "LogoPosition",
ADD COLUMN     "logoSize" "LogoSize" NOT NULL DEFAULT 'MEDIUM';
