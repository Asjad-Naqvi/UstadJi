-- Keep the existing Booking row as the request and persist each provider offer.
ALTER TABLE "Booking"
  ALTER COLUMN "providerId" DROP NOT NULL,
  ADD COLUMN "requestedPrice" DOUBLE PRECISION,
  ADD COLUMN "matchingState" TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN "matchingClaimToken" TEXT,
  ADD COLUMN "matchingClaimedAt" TIMESTAMP(3);

ALTER TABLE "NotificationLog"
  ADD COLUMN "eventKey" TEXT;

CREATE TABLE "BookingAttempt" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "attemptNumber" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "offeredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "acceptanceDeadline" TIMESTAMP(3),
  "respondedAt" TIMESTAMP(3),
  "responseReason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "BookingAttempt_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "NotificationOutbox" (
  "id" TEXT NOT NULL,
  "eventKey" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "bookingId" TEXT,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "type" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claimedAt" TIMESTAMP(3),
  "claimToken" TEXT,
  "deliveredAt" TIMESTAMP(3),
  "lastError" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "NotificationOutbox_pkey" PRIMARY KEY ("id")
);

-- Backfill the current provider as attempt one. Existing terminal requests remain
-- terminal; only newly rejected or timed-out attempts will initiate re-matching.
-- Unknown legacy booking statuses are preserved as LEGACY_UNKNOWN, not accepted.
INSERT INTO "BookingAttempt" (
  "id",
  "bookingId",
  "providerId",
  "attemptNumber",
  "status",
  "offeredAt",
  "acceptanceDeadline",
  "respondedAt",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid()::text,
  b."id",
  b."providerId",
  1,
  CASE
    WHEN b."status" = 'PENDING_ACCEPTANCE' THEN 'OFFERED'
    WHEN b."status" = 'REJECTED' THEN 'REJECTED'
    WHEN b."status" = 'EXPIRED' THEN 'EXPIRED'
    WHEN b."status" = 'CANCELLED' THEN 'CANCELLED'
    WHEN b."status" IN ('SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'DISPUTED')
      THEN 'ACCEPTED'
    ELSE 'LEGACY_UNKNOWN'
  END,
  b."createdAt",
  CASE
    WHEN b."status" = 'PENDING_ACCEPTANCE'
      THEN COALESCE(b."acceptanceDeadline", b."createdAt" + INTERVAL '30 minutes')
    ELSE NULL
  END,
  CASE
    WHEN b."status" = 'PENDING_ACCEPTANCE' THEN NULL
    ELSE b."updatedAt"
  END,
  b."createdAt",
  b."updatedAt"
FROM "Booking" b
WHERE b."providerId" IS NOT NULL;

UPDATE "Booking"
SET
  "acceptanceDeadline" = COALESCE("acceptanceDeadline", "createdAt" + INTERVAL '30 minutes'),
  "matchingState" = CASE
    WHEN "status" IN ('REJECTED', 'EXPIRED', 'CANCELLED') THEN 'EXHAUSTED'
    ELSE 'ACTIVE'
  END
WHERE "status" = 'PENDING_ACCEPTANCE'
   OR "status" IN ('REJECTED', 'EXPIRED', 'CANCELLED');

CREATE UNIQUE INDEX "BookingAttempt_bookingId_providerId_key"
  ON "BookingAttempt"("bookingId", "providerId");
CREATE UNIQUE INDEX "BookingAttempt_bookingId_attemptNumber_key"
  ON "BookingAttempt"("bookingId", "attemptNumber");
CREATE INDEX "BookingAttempt_status_acceptanceDeadline_idx"
  ON "BookingAttempt"("status", "acceptanceDeadline");
CREATE INDEX "Booking_matchingState_matchingClaimedAt_idx"
  ON "Booking"("matchingState", "matchingClaimedAt");
CREATE INDEX "Booking_providerId_appointmentDate_status_idx"
  ON "Booking"("providerId", "appointmentDate", "status");
CREATE UNIQUE INDEX "NotificationLog_eventKey_key"
  ON "NotificationLog"("eventKey");
CREATE UNIQUE INDEX "NotificationOutbox_eventKey_key"
  ON "NotificationOutbox"("eventKey");
CREATE INDEX "NotificationOutbox_status_availableAt_idx"
  ON "NotificationOutbox"("status", "availableAt");
CREATE INDEX "NotificationOutbox_bookingId_idx"
  ON "NotificationOutbox"("bookingId");

ALTER TABLE "BookingAttempt"
  ADD CONSTRAINT "BookingAttempt_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "BookingAttempt"
  ADD CONSTRAINT "BookingAttempt_providerId_fkey"
  FOREIGN KEY ("providerId") REFERENCES "User"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "NotificationOutbox"
  ADD CONSTRAINT "NotificationOutbox_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "User"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "NotificationOutbox"
  ADD CONSTRAINT "NotificationOutbox_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
