-- AlterTable
ALTER TABLE "CustomerProfile" ADD COLUMN     "matchingPreferences" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "preferredTime" TEXT;

-- AlterTable
ALTER TABLE "ProviderProfile" ADD COLUMN     "avatarUrl" TEXT;

-- CreateTable
CREATE TABLE "FavoriteProvider" (
    "id" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FavoriteProvider_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FavoriteProvider_providerId_idx" ON "FavoriteProvider"("providerId");

-- CreateIndex
CREATE UNIQUE INDEX "FavoriteProvider_customerId_providerId_key" ON "FavoriteProvider"("customerId", "providerId");

-- AddForeignKey
ALTER TABLE "FavoriteProvider" ADD CONSTRAINT "FavoriteProvider_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "CustomerProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FavoriteProvider" ADD CONSTRAINT "FavoriteProvider_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "ProviderProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

