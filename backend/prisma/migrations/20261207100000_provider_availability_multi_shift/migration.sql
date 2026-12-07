ALTER TABLE "ProviderProfile"
ADD COLUMN "isAvailable" BOOLEAN NOT NULL DEFAULT true;

DROP INDEX "WorkingHours_providerId_dayOfWeek_key";

CREATE INDEX "WorkingHours_providerId_dayOfWeek_idx"
ON "WorkingHours"("providerId", "dayOfWeek");
