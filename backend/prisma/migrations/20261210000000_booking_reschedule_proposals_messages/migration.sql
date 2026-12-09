-- CreateEnum
CREATE TYPE "BookingRescheduleStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED');

-- CreateEnum
CREATE TYPE "RescheduleProposedBy" AS ENUM ('CUSTOMER', 'PROVIDER');

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "proposedDate" TIMESTAMP(3),
ADD COLUMN     "proposedEndTime" TEXT,
ADD COLUMN     "proposedStartTime" TEXT,
ADD COLUMN     "rescheduleProposedBy" "RescheduleProposedBy",
ADD COLUMN     "rescheduleStatus" "BookingRescheduleStatus";

-- CreateTable
CREATE TABLE "BookingMessage" (
    "id" TEXT NOT NULL,
    "bookingId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" VARCHAR(2000) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BookingMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BookingMessage_bookingId_createdAt_idx" ON "BookingMessage"("bookingId", "createdAt");

-- AddForeignKey
ALTER TABLE "BookingMessage" ADD CONSTRAINT "BookingMessage_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BookingMessage" ADD CONSTRAINT "BookingMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

