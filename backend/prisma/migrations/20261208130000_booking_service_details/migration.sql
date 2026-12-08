ALTER TABLE "Booking"
  ALTER COLUMN "issueDescription" DROP NOT NULL,
  ADD COLUMN "diagnosisInspection" BOOLEAN NOT NULL DEFAULT false;
