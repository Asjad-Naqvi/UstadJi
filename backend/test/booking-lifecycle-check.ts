import "reflect-metadata";
import { strict as assert } from "assert";
import { BookingsService } from "../src/bookings/bookings.service";
import { RescheduleBookingDto, UpdateBookingStatusDto } from "../src/bookings/dto/booking.dto";

function karachiDateTime(date: Date): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

async function main() {
  const notifications: any[] = [];
  const released: string[] = [];
  const history: any[] = [];
  const messages: any[] = [];
  const reminders: any[] = [];
  const cancelledReminders: string[] = [];
  const availabilityExclusions: Array<string | undefined> = [];
  const originalSlot = karachiDateTime(new Date(Date.now() + 24 * 60 * 60 * 1000));
  const replacementSlot = karachiDateTime(new Date(Date.now() + 48 * 60 * 60 * 1000));
  let bookingRow: any = {
    id: "booking-1",
    bookingCode: "BK-1001",
    customerId: "customer-1",
    providerId: "provider-1",
    status: "SCHEDULED",
    appointmentDate: new Date(`${originalSlot.date}T00:00:00.000Z`),
    startTime: originalSlot.time,
    endTime: "23:00",
    lockKey: "previous-lock",
    rescheduleStatus: null,
    rescheduleProposedBy: null,
    proposedDate: null,
    proposedStartTime: null,
    proposedEndTime: null,
    reviews: [],
  };
  let lockAvailable = true;
  const matchesWhere = (row: any, where: Record<string, unknown>) =>
    Object.entries(where).every(([key, value]) => {
      if (value instanceof Date) {
        return row[key] instanceof Date && row[key].getTime() === value.getTime();
      }
      return row[key] === value;
    });
  const prisma: any = {
    booking: {
      findUnique: async () => ({ ...bookingRow, reviews: [] }),
    },
    bookingMessage: {
      findMany: async ({ where }: any) => messages.filter((message) => message.bookingId === where.bookingId),
      create: async ({ data }: any) => {
        const created = {
          id: `message-${messages.length + 1}`,
          ...data,
          createdAt: new Date(),
          sender: {
            id: data.senderId,
            fullName: data.senderId === "customer-1" ? "Customer" : "Provider",
            role: data.senderId === "customer-1" ? "CUSTOMER" : "PROVIDER",
          },
        };
        messages.push(created);
        return created;
      },
    },
    $transaction: async (callback: (transaction: any) => Promise<unknown>) =>
      callback({
        booking: {
          updateMany: async ({ where, data }: any) => {
            if (!matchesWhere(bookingRow, where)) return { count: 0 };
            bookingRow = { ...bookingRow, ...data };
            return { count: 1 };
          },
        },
        bookingStatusHistory: {
          create: async ({ data }: any) => {
            history.push(data);
            return data;
          },
        },
      }),
  };
  const slotLock = {
    getLockKey: (providerId: string, date: string, time: string) =>
      `lock:slot:${providerId}:${date}:${time}`,
    acquireSlotLock: async (providerId: string, date: string, time: string) => ({
      success: lockAvailable,
      lockKey: lockAvailable
        ? `lock:slot:${providerId}:${date}:${time}`
        : "occupied-lock",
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
    scheduleAppointmentReminder: (id: string, date: Date, time: string) =>
      reminders.push({ id, date, time }),
    cancelAppointmentReminder: (id: string) => cancelledReminders.push(id),
  };
  const service = new BookingsService(
    prisma,
    slotLock as any,
    notification as any,
    queue as any,
    { cancelBooking: async () => undefined } as any
  );
  service.getAvailableSlots = async (_providerId, date, excludeBookingId) => {
    availabilityExclusions.push(excludeBookingId);
    return date === replacementSlot.date
      ? [{ startTime: replacementSlot.time, endTime: "23:00", isAvailable: true, isLocked: false }]
      : [{ startTime: "10:00", endTime: "11:00", isAvailable: true, isLocked: false }];
  };

  await assert.rejects(
    () => service.proposeReschedule("booking-1", "other-customer", "CUSTOMER", {
      newDate: replacementSlot.date,
      newStartTime: replacementSlot.time,
      newEndTime: "23:00",
    } as RescheduleBookingDto),
    /Only the customer or assigned provider/
  );

  const originalStart = bookingRow.startTime;
  const proposal = await service.proposeReschedule("booking-1", "customer-1", "CUSTOMER", {
    newDate: replacementSlot.date,
    newStartTime: replacementSlot.time,
    newEndTime: "23:00",
    reason: "Customer requested",
  } as RescheduleBookingDto);
  assert.equal(bookingRow.startTime, originalStart);
  assert.equal(bookingRow.rescheduleStatus, "PENDING");
  assert.equal(bookingRow.rescheduleProposedBy, "CUSTOMER");
  assert.equal(proposal.proposedStartTime, replacementSlot.time);
  assert.equal(notifications.length, 1);
  assert.equal(notifications[0].recipientId, "provider-1");
  await assert.rejects(
    () => service.proposeReschedule("booking-1", "customer-1", "CUSTOMER", {
      newDate: replacementSlot.date,
      newStartTime: replacementSlot.time,
      newEndTime: "23:00",
    } as RescheduleBookingDto),
    /already awaiting a response/
  );

  await assert.rejects(
    () => service.acceptRescheduleProposal("booking-1", "customer-1", "CUSTOMER"),
    /no reschedule proposal awaiting your response/
  );
  const accepted = await service.acceptRescheduleProposal("booking-1", "provider-1", "PROVIDER");
  assert.equal(bookingRow.startTime, replacementSlot.time);
  assert.equal(bookingRow.appointmentDate.toISOString().slice(0, 10), replacementSlot.date);
  assert.equal(bookingRow.proposedDate, null);
  assert.equal(bookingRow.proposedStartTime, null);
  assert.equal(bookingRow.rescheduleStatus, "ACCEPTED");
  assert.equal(bookingRow.lockKey, null);
  assert.equal(accepted.startTime, replacementSlot.time);
  assert.deepEqual(released, [
    `lock:slot:provider-1:${replacementSlot.date}:${replacementSlot.time}`,
    "previous-lock",
  ]);
  assert.equal(availabilityExclusions[0], "booking-1");
  assert.equal(reminders.length, 1);
  assert.equal(reminders[0].time, replacementSlot.time);
  assert.deepEqual(cancelledReminders, ["booking-1"]);
  assert.equal(notifications.length, 3);
  assert.deepEqual(
    notifications.slice(1).map((notification) => notification.recipientId).sort(),
    ["customer-1", "provider-1"]
  );

  bookingRow = {
    ...bookingRow,
    appointmentDate: new Date(`${originalSlot.date}T00:00:00.000Z`),
    startTime: originalSlot.time,
    endTime: "23:00",
    rescheduleStatus: null,
    rescheduleProposedBy: null,
    proposedDate: null,
    proposedStartTime: null,
    proposedEndTime: null,
    lockKey: null,
  };
  await service.proposeReschedule("booking-1", "provider-1", "PROVIDER", {
    newDate: replacementSlot.date,
    newStartTime: replacementSlot.time,
    newEndTime: "23:00",
  } as RescheduleBookingDto);
  await service.counterRescheduleProposal("booking-1", "customer-1", "CUSTOMER", {
    newDate: replacementSlot.date,
    newStartTime: replacementSlot.time,
    newEndTime: "23:00",
    reason: "Customer suggests another time",
  } as RescheduleBookingDto);
  assert.equal(bookingRow.rescheduleProposedBy, "CUSTOMER");
  await service.declineRescheduleProposal("booking-1", "provider-1", "PROVIDER");
  assert.equal(bookingRow.startTime, originalSlot.time);
  assert.equal(bookingRow.rescheduleStatus, "DECLINED");
  assert.equal(bookingRow.proposedDate, null);

  bookingRow = {
    ...bookingRow,
    status: "PENDING_ACCEPTANCE",
    appointmentDate: new Date(`${originalSlot.date}T00:00:00.000Z`),
    startTime: originalSlot.time,
    endTime: "23:00",
    lockKey: "old-pending-lock",
    rescheduleStatus: null,
    rescheduleProposedBy: null,
    proposedDate: null,
    proposedStartTime: null,
    proposedEndTime: null,
  };
  await assert.rejects(
    () => service.proposeReschedule("booking-1", "provider-1", "PROVIDER", {
      newDate: replacementSlot.date,
      newStartTime: replacementSlot.time,
      newEndTime: "23:00",
    } as RescheduleBookingDto),
    /Only the customer can update a booking time/
  );
  const notificationCountBeforePendingUpdate = notifications.length;
  const pendingUpdate = await service.proposeReschedule("booking-1", "customer-1", "CUSTOMER", {
    newDate: replacementSlot.date,
    newStartTime: replacementSlot.time,
    newEndTime: "23:00",
  } as RescheduleBookingDto);
  assert.equal(bookingRow.status, "PENDING_ACCEPTANCE");
  assert.equal(bookingRow.appointmentDate.toISOString().slice(0, 10), replacementSlot.date);
  assert.equal(bookingRow.startTime, replacementSlot.time);
  assert.equal(bookingRow.rescheduleStatus, null);
  assert.equal(bookingRow.proposedDate, null);
  assert.equal(bookingRow.lockKey, null);
  assert.equal(pendingUpdate.startTime, replacementSlot.time);
  assert.equal(notifications.length, notificationCountBeforePendingUpdate + 1);
  assert.equal(notifications[notifications.length - 1].recipientId, "provider-1");
  assert.deepEqual(released.slice(-2), [
    `lock:slot:provider-1:${replacementSlot.date}:${replacementSlot.time}`,
    "old-pending-lock",
  ]);

  const soon = karachiDateTime(new Date(Date.now() + 5 * 60 * 1000));
  bookingRow = {
    ...bookingRow,
    status: "SCHEDULED",
    appointmentDate: new Date(`${soon.date}T00:00:00.000Z`),
    startTime: soon.time,
    endTime: "23:00",
    rescheduleStatus: null,
    rescheduleProposedBy: null,
  };
  await assert.rejects(
    () => service.proposeReschedule("booking-1", "customer-1", "CUSTOMER", {
      newDate: replacementSlot.date,
      newStartTime: replacementSlot.time,
      newEndTime: "23:00",
    } as RescheduleBookingDto),
    /within 10 minutes/
  );

  bookingRow = { ...bookingRow, appointmentDate: new Date(`${originalSlot.date}T00:00:00.000Z`), startTime: originalSlot.time };
  await assert.rejects(
    () => service.proposeReschedule("booking-1", "customer-1", "CUSTOMER", {
      newDate: replacementSlot.date,
      newStartTime: replacementSlot.time,
      newEndTime: "22:00",
    } as RescheduleBookingDto),
    /not available/
  );

  assert.equal((await service.getBookingMessages("booking-1", "customer-1")).length, 0);
  const message = await service.createBookingMessage("booking-1", "provider-1", {
    body: "  I can arrive at the suggested time.  ",
  });
  assert.equal(message.body, "I can arrive at the suggested time.");
  assert.equal((await service.getBookingMessages("booking-1", "customer-1")).length, 1);
  await assert.rejects(
    () => service.getBookingMessages("booking-1", "unrelated-user"),
    /Only booking participants/
  );

  const invalidLockService = new BookingsService(
    prisma,
    {
      getLockKey: () => "unused",
      acquireSlotLock: async () => ({ success: false, lockKey: "occupied-lock" }),
      releaseSlotLock: async () => true,
    } as any,
    notification as any,
    queue as any,
    { cancelBooking: async () => undefined } as any
  );
  invalidLockService.getAvailableSlots = service.getAvailableSlots;
  bookingRow = {
    ...bookingRow,
    appointmentDate: new Date(`${originalSlot.date}T00:00:00.000Z`),
    startTime: originalSlot.time,
    rescheduleStatus: "PENDING",
    rescheduleProposedBy: "CUSTOMER",
    proposedDate: new Date(`${replacementSlot.date}T00:00:00.000Z`),
    proposedStartTime: replacementSlot.time,
    proposedEndTime: "23:00",
  };
  await assert.rejects(
    () => invalidLockService.acceptRescheduleProposal("booking-1", "provider-1", "PROVIDER"),
    /just reserved/
  );

  let availabilityLockChecks = 0;
  const availabilityStartTime = "10:00";
  const availabilityLockKey =
    `lock:slot:provider-1:${replacementSlot.date}:${availabilityStartTime}`;
  const availabilityService = new BookingsService(
    {
      user: {
        findUnique: async () => ({
          providerProfile: {
            isAvailable: true,
            bufferMinutes: 30,
            workingHours: [{
              dayOfWeek: new Date(`${replacementSlot.date}T00:00:00.000Z`).getUTCDay(),
              startTime: availabilityStartTime,
              endTime: "11:00",
              isWorkingDay: true,
            }],
          },
        }),
      },
      booking: {
        findUnique: async () => ({
          providerId: "provider-1",
          status: "SCHEDULED",
          lockKey: availabilityLockKey,
        }),
        findMany: async ({ where }: any) => {
          assert.deepEqual(where.id, { not: "booking-1" });
          return [];
        },
      },
    } as any,
    {
      getLockKey: (providerId: string, date: string, time: string) =>
        `lock:slot:${providerId}:${date}:${time}`,
      isSlotLocked: async () => {
        availabilityLockChecks += 1;
        return true;
      },
    } as any,
    notification as any,
    queue as any,
    { cancelBooking: async () => undefined } as any
  );
  const slotsWithoutOwnConflict = await availabilityService.getAvailableSlots(
    "provider-1",
    replacementSlot.date,
    "booking-1"
  );
  assert.equal(slotsWithoutOwnConflict.length, 1);
  assert.equal(slotsWithoutOwnConflict[0].isAvailable, true);
  assert.equal(availabilityLockChecks, 0);

  console.log("PASS: reschedule availability excludes its booking and lock; pending updates, mutual approvals, cutoffs, reminders, and persisted chat work.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
