-- CreateEnum
CREATE TYPE "ReviewDirection" AS ENUM ('CUSTOMER_TO_PROVIDER', 'PROVIDER_TO_CUSTOMER');

-- DropIndex
DROP INDEX "Review_bookingId_key";

-- DropIndex
DROP INDEX "Review_providerProfileId_createdAt_idx";

-- DropIndex
DROP INDEX "Review_customerId_createdAt_idx";

-- AlterTable
ALTER TABLE "CustomerProfile" ADD COLUMN     "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "ratingSum" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN     "reviewCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "direction" "ReviewDirection" NOT NULL DEFAULT 'CUSTOMER_TO_PROVIDER';

-- CreateIndex
CREATE INDEX "Review_providerProfileId_direction_createdAt_idx" ON "Review"("providerProfileId", "direction", "createdAt");

-- CreateIndex
CREATE INDEX "Review_customerId_direction_createdAt_idx" ON "Review"("customerId", "direction", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Review_bookingId_direction_key" ON "Review"("bookingId", "direction");
