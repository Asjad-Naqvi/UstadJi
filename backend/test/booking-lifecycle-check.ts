import "reflect-metadata";
import { strict as assert } from "assert";
import { BookingsService } from "../src/bookings/bookings.service";
import { RescheduleBookingDto, UpdateBookingStatusDto } from "../src/bookings/dto/booking.dto";

async function main() {
  const notifications: any[] = [];
  const released: string[] = [];
  let bookingRow: any = {
    id: "booking-1",
    bookingCode: "BK-1001",
    customerId: "customer-1",
    providerId: "provider-1",
    status: "SCHEDULED",
    appointmentDate: new Date("2030-01-02T00:00:00.000Z"),
    startTime: "10:00",
    endTime: "11:00",
    lockKey: "previous-lock",
  };
  let lockAvailable = true;

  const prisma: any = {
    booking: {
      findUnique: async () => ({ ...bookingRow }),
      update: async ({ data }: any) => {
        bookingRow = { ...bookingRow, ...data };
        return { ...bookingRow };
      },
    },
  };
  const slotLock = {
    acquireSlotLock: async () => ({
      success: lockAvailable,
      lockKey: lockAvailable ? "replacement-lock" : "occupied-lock",
    }),
    releaseSlotLock: async (key: string) => {
      released.push(key);
      return true;
    },
  };
  const notification = {
    sendNotification: async (dto: any) => {
      notifications.push(dto);
      return dto;
    },
  };
  const queue = {
    scheduleAppointmentReminder: () => undefined,
    cancelAppointmentReminder: () => undefined,
  };
  const matching = { cancelBooking: async () => undefined };
  const service = new BookingsService(
    prisma,
    slotLock as any,
    notification as any,
    queue as any,
    matching as any
  );
  service.getAvailableSlots = async () => [{
    startTime: "12:00",
    endTime: "13:00",
    isAvailable: true,
    isLocked: false,
  }];

  const rescheduled = await service.rescheduleBooking("booking-1", {
    newDate: "2030-01-03",
    newStartTime: "12:00",
    newEndTime: "13:00",
    reason: "Customer requested",
    requestedBy: "CUSTOMER",
  } as RescheduleBookingDto);
  assert.equal(rescheduled.startTime, "12:00");
  assert.equal(rescheduled.endTime, "13:00");
  assert.deepEqual(released, ["previous-lock"]);
  assert.equal(notifications.length, 2);
  assert.ok(notifications.every((item) => item.type === "RESCHEDULED"));

  lockAvailable = false;
  await assert.rejects(
    () => service.rescheduleBooking("booking-1", {
      newDate: "2030-01-03",
      newStartTime: "12:00",
      newEndTime: "13:00",
    }),
    /currently locked/
  );

  for (const status of [
    "COMPLETED",
    "CANCELLED",
    "EXPIRED",
    "REJECTED",
    "MATCHING",
    "NO_PROVIDERS_AVAILABLE",
  ]) {
    bookingRow = { ...bookingRow, status };
    await assert.rejects(
      () => service.rescheduleBooking("booking-1", {
        newDate: "2030-01-03",
        newStartTime: "12:00",
        newEndTime: "13:00",
      }),
      new RegExp(`Cannot reschedule a ${status} booking`)
    );
  }

  bookingRow = { ...bookingRow, status: "COMPLETED" };
  await assert.rejects(
    () => service.updateStatus("booking-1", {
      status: "IN_PROGRESS",
      changedBy: "PROVIDER",
    } as UpdateBookingStatusDto),
    /Invalid status transition/
  );

  bookingRow = { ...bookingRow, status: "CANCELLED" };
  await assert.rejects(
    () => service.updateStatus("booking-1", {
      status: "COMPLETED",
      changedBy: "CUSTOMER",
    } as UpdateBookingStatusDto),
    /Invalid status transition/
  );

  bookingRow = { ...bookingRow, status: "IN_PROGRESS" };
  const completed = await service.updateStatus("booking-1", {
    status: "COMPLETED",
    changedBy: "PROVIDER",
  } as UpdateBookingStatusDto);
  assert.equal(completed.status, "COMPLETED");
  assert.ok(notifications.some((item) => item.type === "JOB_COMPLETED"));

  console.log("PASS: rescheduling, unavailable-slot handling, terminal booking states, and valid/invalid status transitions.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
