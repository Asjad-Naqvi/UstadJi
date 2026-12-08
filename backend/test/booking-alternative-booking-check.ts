import "reflect-metadata";
import { strict as assert } from "assert";
import { plainToInstance } from "class-transformer";
import { validate } from "class-validator";
import { BookingMatchingService } from "../src/bookings/booking-matching.service";
import { CreateBookingDto } from "../src/bookings/dto/booking.dto";

type TestProvider = {
  id: string;
  preference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
  isWorkingDay?: boolean;
  hourlyRate?: number;
  workingHours?: {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    isWorkingDay: boolean;
  }[];
};

function clone<T>(value: T): T {
  if (value instanceof Date) return new Date(value.getTime()) as T;
  if (Array.isArray(value)) return value.map((item) => clone(item)) as T;
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) result[key] = clone(item);
    return result as T;
  }
  return value;
}

function matches(row: Record<string, any>, where: Record<string, any> = {}): boolean {
  for (const [key, expected] of Object.entries(where)) {
    if (key === "OR") {
      if (!expected.some((clause: Record<string, any>) => matches(row, clause))) return false;
      continue;
    }
    const actual = row[key];
    if (expected && typeof expected === "object" && !(expected instanceof Date)) {
      if (expected.in && !expected.in.includes(actual)) return false;
      if (expected.lte && !(actual instanceof Date && actual <= expected.lte)) return false;
      if (expected.gte && !(actual instanceof Date && actual >= expected.gte)) return false;
      if (!("in" in expected || "lte" in expected || "gte" in expected) && actual !== expected) {
        return false;
      }
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

function createFixture(
  testProviders: TestProvider[],
  rankedProviderIds = testProviders.map((provider) => provider.id),
  options: {
    conflictOnProviderQuery?: number;
    failSlotAcquisition?: boolean;
    holdFirstSlotAcquisition?: boolean;
  } = {}
) {
  const providerRows = new Map(testProviders.map((provider) => [provider.id, {
    id: provider.id,
    role: "PROVIDER",
    fullName: provider.id,
    phone: "+10000000000",
    providerProfile: {
      trade: "Plumbing",
      hourlyRate: provider.hourlyRate ?? 800,
      bookingPreference: provider.preference ?? "MANUAL_APPROVAL",
      bufferMinutes: 30,
      workingHours: provider.workingHours ?? [0, 1, 2, 3, 4, 5, 6].map(
        (dayOfWeek) => ({
          dayOfWeek,
          startTime: "08:00",
          endTime: "18:00",
          isWorkingDay: provider.isWorkingDay ?? true,
        })
      ),
    },
  }]));
  const originalBooking = {
    id: "original-booking",
    bookingCode: "BK-ORIGINAL",
    customerId: "customer-1",
    providerId: "failed-provider",
    serviceCategory: "Plumbing",
    issueDescription: "Original request details",
    appointmentDate: new Date("2030-01-02T00:00:00.000Z"),
    startTime: "10:00",
    endTime: "11:00",
    estimatedPrice: 800,
    requestedPrice: null,
    status: "REJECTED",
    matchingState: "CUSTOMER_ACTION_REQUIRED",
    acceptanceDeadline: null,
    lockKey: null,
    matchingClaimToken: null,
    matchingClaimedAt: null,
    createdAt: new Date("2029-12-01T00:00:00.000Z"),
    updatedAt: new Date("2029-12-01T00:00:00.000Z"),
    statusHistory: [],
  };
  const bookings = new Map<string, any>([[originalBooking.id, originalBooking]]);
  const attempts: any[] = [{
    id: "original-attempt",
    bookingId: originalBooking.id,
    providerId: "failed-provider",
    attemptNumber: 1,
    status: "REJECTED",
    responseReason: "Unavailable",
  }];
  const histories: any[] = [];
  const outbox: any[] = [];
  const locks = new Set<string>();
  const activeConflicts = new Set<string>();
  const reminders: any[] = [];
  let bookingNumber = 0;
  let attemptNumber = 0;
  let providerQueryCount = 0;
  let acquisitionCount = 0;
  let releaseFirstAcquisition: () => void = () => undefined;
  const secondAcquisitionStarted = new Promise<void>((resolve) => {
    releaseFirstAcquisition = resolve;
  });
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let timerNumber = 1;
  (globalThis as any).setTimeout = () => timerNumber++ as any;
  (globalThis as any).clearTimeout = () => undefined;

  const prisma: any = {
    booking: {
      create: async ({ data }: any) => {
        bookingNumber++;
        const row = {
          ...clone(data),
          id: `new-booking-${bookingNumber}`,
          matchingClaimToken: null,
          matchingClaimedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          statusHistory: data.statusHistory?.create ? [clone(data.statusHistory.create)] : [],
        };
        bookings.set(row.id, row);
        return clone(row);
      },
      findUnique: async ({ where, include }: any) => {
        const row = bookings.get(where.id);
        if (!row) return null;
        const result = clone(row);
        if (include?.attempts) {
          result.attempts = attempts
            .filter((attempt) => attempt.bookingId === where.id)
            .map((attempt) => ({
              ...clone(attempt),
              provider: clone(providerRows.get(attempt.providerId)),
            }));
        }
        if (include?.provider) result.provider = clone(providerRows.get(row.providerId));
        if (include?.customer) result.customer = { id: row.customerId, fullName: row.customerId };
        if (include?.statusHistory) {
          result.statusHistory = histories
            .filter((history) => history.bookingId === where.id)
            .concat(row.statusHistory ?? [])
            .map(clone);
        }
        return result;
      },
      findMany: async ({ where, select }: any) => {
        if (where?.providerId && activeConflicts.has(where.providerId)) {
          return [{ startTime: "11:30", endTime: "12:30" }];
        }
        const rows = Array.from(bookings.values()).filter((row) => matches(row, where));
        return rows.map((row) => select
          ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key]]))
          : clone(row));
      },
      updateMany: async ({ where, data }: any) => {
        const row = bookings.get(where.id);
        if (!row || !matches(row, where)) return { count: 0 };
        Object.assign(row, clone(data), { updatedAt: new Date() });
        return { count: 1 };
      },
    },
    bookingAttempt: {
      count: async ({ where }: any) =>
        attempts.filter((attempt) => matches(attempt, where)).length,
      create: async ({ data }: any) => {
        const attempt = {
          ...clone(data),
          id: `attempt-${++attemptNumber}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        attempts.push(attempt);
        return clone(attempt);
      },
    },
    bookingStatusHistory: {
      create: async ({ data }: any) => {
        histories.push(clone(data));
        return clone(data);
      },
    },
    notificationOutbox: {
      createMany: async ({ data }: any) => {
        outbox.push(...clone(data));
        return { count: data.length };
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === "customer-1" || where.id === "another-customer") {
          return { id: where.id, customerProfile: { sector: "F-7/2" } };
        }
        return clone(providerRows.get(where.id)) ?? null;
      },
    },
    $transaction: async (callback: (tx: any) => Promise<any>) => callback(prisma),
  };

  const slotLock = {
    isSlotLocked: async (providerId: string, date: string, startTime: string) =>
      locks.has(`${providerId}:${date}:${startTime}`),
    acquireSlotLock: async (providerId: string, date: string, startTime: string) => {
      const lockKey = `${providerId}:${date}:${startTime}`;
      acquisitionCount++;
      if (options.failSlotAcquisition || locks.has(lockKey)) {
        releaseFirstAcquisition();
        return { success: false, lockKey };
      }
      locks.add(lockKey);
      if (options.holdFirstSlotAcquisition && acquisitionCount === 1) {
        await secondAcquisitionStarted;
      } else {
        releaseFirstAcquisition();
      }
      return { success: true, lockKey };
    },
    releaseSlotLock: async (lockKey: string) => locks.delete(lockKey),
  };
  const providersService = {
    findAll: async () => {
      providerQueryCount++;
      if (options.conflictOnProviderQuery === providerQueryCount) {
        activeConflicts.add(rankedProviderIds[0]);
      }
      return rankedProviderIds.map((id) => ({
        ...clone(providerRows.get(id)),
        reviewSummary: { averageRating: 4.5, reviewCount: 3 },
        matching: { matchScore: 0.9, matchPercent: 90 },
      }));
    },
  };
  const queue = {
    scheduleAppointmentReminder: (...args: any[]) => reminders.push(args),
    cancelAppointmentReminder: () => undefined,
  };
  const service = new BookingMatchingService(
    prisma,
    providersService as any,
    slotLock as any,
    {} as any,
    queue as any
  );

  return {
    service,
    bookings,
    attempts,
    histories,
    outbox,
    locks,
    reminders,
    originalBooking,
    originalAttempts: attempts.filter((attempt) => attempt.bookingId === originalBooking.id),
    restore: () => {
      service.onModuleDestroy();
      (globalThis as any).setTimeout = originalSetTimeout;
      (globalThis as any).clearTimeout = originalClearTimeout;
    },
  };
}

const request = {
  customerId: "customer-1",
  originalBookingId: "original-booking",
  serviceCategory: "Plumbing",
  diagnosisInspection: true,
  issueDescription: "New request details",
  appointmentDate: "2030-01-03",
  startTime: "12:00",
  endTime: "13:00",
};

async function main() {
  const dtoBase = {
    serviceCategory: "Plumbing",
    appointmentDate: "2030-01-03",
    startTime: "12:00",
    endTime: "13:00",
  };
  const validServiceDetailCases = [
    { ...dtoBase, diagnosisInspection: true },
    { ...dtoBase, diagnosisInspection: true, issueDescription: "Inspect a leak" },
    { ...dtoBase, diagnosisInspection: false, issueDescription: "Repair a leak" },
  ];
  for (const payload of validServiceDetailCases) {
    assert.deepEqual(await validate(plainToInstance(CreateBookingDto, payload)), []);
  }
  assert.notEqual(
    (await validate(plainToInstance(CreateBookingDto, {
      ...dtoBase,
      diagnosisInspection: false,
    }))).length,
    0
  );
  assert.notEqual(
    (await validate(plainToInstance(CreateBookingDto, {
      ...dtoBase,
      diagnosisInspection: false,
      issueDescription: "   ",
    }))).length,
    0
  );

  const success = createFixture([{ id: "selected-provider" }]);
  try {
    const originalBefore = clone(success.originalBooking);
    const originalAttemptsBefore = clone(success.originalAttempts);
    const created = await success.service.createBooking({
      ...request,
      providerId: "selected-provider",
    });
    assert.notEqual(created.id, success.originalBooking.id);
    assert.equal(created.customerId, "customer-1");
    assert.equal(created.providerId, "selected-provider");
    assert.equal(created.status, "PENDING_ACCEPTANCE");
    assert.equal(created.matchingState, "ACTIVE");
    assert.equal(created.diagnosisInspection, true);
    assert.equal(created.issueDescription, request.issueDescription);
    assert.equal(success.attempts.find((attempt) => attempt.bookingId === created.id)?.status, "OFFERED");
    assert.equal(
      success.attempts.find((attempt) => attempt.bookingId === created.id)?.acceptanceDeadline.getTime() -
        success.attempts.find((attempt) => attempt.bookingId === created.id)?.offeredAt.getTime(),
      30 * 60 * 1000
    );
    assert.equal(
      success.outbox.some((event) =>
        event.recipientId === "selected-provider" && event.type === "NEW_BOOKING_REQUEST"
      ),
      true
    );
    assert.deepEqual(success.originalBooking, originalBefore);
    assert.deepEqual(success.originalAttempts, originalAttemptsBefore);
    assert.equal(success.bookings.size, 2);
  } finally {
    success.restore();
  }

  const secondShift = createFixture([{
    id: "second-shift-provider",
    workingHours: [
      { dayOfWeek: 4, startTime: "08:00", endTime: "12:00", isWorkingDay: true },
      { dayOfWeek: 4, startTime: "17:00", endTime: "20:00", isWorkingDay: true },
    ],
  }]);
  try {
    const created = await secondShift.service.createBooking({
      ...request,
      providerId: "second-shift-provider",
      startTime: "18:00",
      endTime: "19:00",
    });
    assert.equal(created.providerId, "second-shift-provider");
    assert.equal(created.status, "PENDING_ACCEPTANCE");
  } finally {
    secondShift.restore();
  }

  const outsideShifts = createFixture([{
    id: "outside-shift-provider",
    workingHours: [
      { dayOfWeek: 4, startTime: "08:00", endTime: "12:00", isWorkingDay: true },
      { dayOfWeek: 4, startTime: "17:00", endTime: "20:00", isWorkingDay: true },
    ],
  }]);
  try {
    await assert.rejects(
      outsideShifts.service.createBooking({
        ...request,
        providerId: "outside-shift-provider",
        startTime: "13:00",
        endTime: "14:00",
      }),
      /no longer available for this slot/
    );
    assert.equal(outsideShifts.bookings.size, 1);
  } finally {
    outsideShifts.restore();
  }

  const initialWithDescription = createFixture([{ id: "initial-provider" }]);
  try {
    const created = await initialWithDescription.service.createBooking({
      ...request,
      originalBookingId: undefined,
      diagnosisInspection: false,
      issueDescription: "Repair the leaking tap",
      providerId: "initial-provider",
    });
    assert.equal(created.diagnosisInspection, false);
    assert.equal(created.issueDescription, "Repair the leaking tap");
    assert.equal(created.providerId, "initial-provider");
  } finally {
    initialWithDescription.restore();
  }

  const diagnosisOnly = createFixture([{ id: "inspection-provider" }]);
  try {
    const created = await diagnosisOnly.service.createBooking({
      ...request,
      originalBookingId: undefined,
      issueDescription: undefined,
      diagnosisInspection: true,
      providerId: "inspection-provider",
    });
    assert.equal(created.diagnosisInspection, true);
    assert.equal(created.issueDescription, null);
    assert.equal(created.providerId, "inspection-provider");
  } finally {
    diagnosisOnly.restore();
  }

  const alternativeDiagnosisOnly = createFixture([{ id: "selected-provider" }]);
  try {
    const created = await alternativeDiagnosisOnly.service.createBooking({
      ...request,
      issueDescription: undefined,
      providerId: "selected-provider",
    });
    assert.equal(created.diagnosisInspection, true);
    assert.equal(created.issueDescription, null);
  } finally {
    alternativeDiagnosisOnly.restore();
  }

  const missingServiceDetails = createFixture([{ id: "selected-provider" }]);
  try {
    await assert.rejects(
      missingServiceDetails.service.createBooking({
        ...request,
        diagnosisInspection: false,
        issueDescription: undefined,
        providerId: "selected-provider",
      }),
      /Diagnosis \/ Inspection or describe/
    );
    assert.equal(missingServiceDetails.bookings.size, 1);
  } finally {
    missingServiceDetails.restore();
  }

  const attempted = createFixture([{ id: "failed-provider" }]);
  try {
    await assert.rejects(
      attempted.service.createBooking({ ...request, providerId: "failed-provider" }),
      /already been attempted/
    );
    assert.equal(attempted.bookings.size, 1);
    assert.equal(attempted.originalBooking.status, "REJECTED");
  } finally {
    attempted.restore();
  }

  const wrongOwner = createFixture([{ id: "selected-provider" }]);
  try {
    await assert.rejects(
      wrongOwner.service.createBooking({
        ...request,
        customerId: "another-customer",
        providerId: "selected-provider",
      }),
      /does not belong/
    );
    assert.equal(wrongOwner.bookings.size, 1);
  } finally {
    wrongOwner.restore();
  }

  const unavailableOriginal = createFixture([{ id: "selected-provider" }]);
  try {
    unavailableOriginal.originalBooking.matchingState = "ACTIVE";
    await assert.rejects(
      unavailableOriginal.service.createBooking({
        ...request,
        providerId: "selected-provider",
      }),
      /not awaiting customer action/
    );
    assert.equal(unavailableOriginal.bookings.size, 1);
  } finally {
    unavailableOriginal.restore();
  }

  const ineligible = createFixture([{ id: "selected-provider" }], []);
  try {
    await assert.rejects(
      ineligible.service.createBooking({ ...request, providerId: "selected-provider" }),
      /no longer eligible or available/
    );
    assert.equal(ineligible.bookings.size, 1);
  } finally {
    ineligible.restore();
  }

  const outsideHours = createFixture([{ id: "selected-provider", isWorkingDay: false }]);
  try {
    await assert.rejects(
      outsideHours.service.createBooking({ ...request, providerId: "selected-provider" }),
      /no longer available for this slot/
    );
    assert.equal(outsideHours.bookings.size, 1);
  } finally {
    outsideHours.restore();
  }

  const revalidated = createFixture(
    [{ id: "selected-provider" }, { id: "other-provider" }],
    ["selected-provider", "other-provider"],
    { conflictOnProviderQuery: 2 }
  );
  try {
    await assert.rejects(
      revalidated.service.createBooking({ ...request, providerId: "selected-provider" }),
      /no longer available/
    );
    const newBooking = Array.from(revalidated.bookings.values()).find(
      (booking) => booking.id !== revalidated.originalBooking.id
    );
    assert.equal(newBooking.status, "NO_PROVIDERS_AVAILABLE");
    assert.equal(newBooking.matchingState, "EXHAUSTED");
    assert.equal(newBooking.providerId, null);
    assert.equal(revalidated.attempts.some((attempt) => attempt.bookingId === newBooking.id), false);
    assert.equal(revalidated.attempts.some((attempt) => attempt.providerId === "other-provider"), false);
    assert.equal(
      revalidated.outbox.some((event) => event.type === "SELECTED_PROVIDER_UNAVAILABLE"),
      true
    );
    assert.equal(
      revalidated.outbox.some((event) => event.type === "NO_PROVIDERS_AVAILABLE"),
      false
    );
    assert.equal(revalidated.originalBooking.status, "REJECTED");
  } finally {
    revalidated.restore();
  }

  const lockRace = createFixture([{ id: "selected-provider" }], undefined, {
    failSlotAcquisition: true,
  });
  try {
    await assert.rejects(
      lockRace.service.createBooking({ ...request, providerId: "selected-provider" }),
      /no longer available/
    );
    assert.equal(lockRace.attempts.some((attempt) => attempt.bookingId !== "original-booking"), false);
    assert.equal(lockRace.originalBooking.status, "REJECTED");
  } finally {
    lockRace.restore();
  }

  const concurrent = createFixture([{ id: "selected-provider" }], undefined, {
    holdFirstSlotAcquisition: true,
  });
  try {
    const results = await Promise.allSettled([
      concurrent.service.createBooking({ ...request, providerId: "selected-provider" }),
      concurrent.service.createBooking({ ...request, providerId: "selected-provider" }),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(results.filter((result) => result.status === "rejected").length, 1);
    const newBookings = Array.from(concurrent.bookings.values()).filter(
      (booking) => booking.id !== concurrent.originalBooking.id
    );
    assert.equal(newBookings.length, 2);
    assert.equal(newBookings.filter((booking) => booking.providerId === "selected-provider").length, 1);
    assert.equal(concurrent.attempts.filter((attempt) =>
      attempt.bookingId !== "original-booking" && attempt.providerId === "selected-provider"
    ).length, 1);
  } finally {
    concurrent.restore();
  }

  const automatic = createFixture([{ id: "auto-provider", preference: "AUTO_CONFIRM" }]);
  try {
    const created = await automatic.service.createBooking({
      ...request,
      providerId: "auto-provider",
    });
    assert.equal(created.status, "SCHEDULED");
    assert.equal(created.providerId, "auto-provider");
    assert.equal(
      automatic.attempts.find((attempt) => attempt.bookingId === created.id)?.status,
      "AUTO_CONFIRMED"
    );
    assert.equal(automatic.reminders.length, 1);
  } finally {
    automatic.restore();
  }

  console.log(
    "PASS: selected alternative creates a separate provider-specific booking; original history is preserved; ownership, prior attempts, eligibility, working hours, submission-time availability, slot races, 30-minute offers, and AUTO_CONFIRM are enforced."
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
