import "reflect-metadata";
import { strict as assert } from "assert";
import { BookingMatchingService } from "../src/bookings/booking-matching.service";

type FixtureProvider = {
  id: string;
  preference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
  hourlyRate?: number;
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
      if (expected.lt && !(actual instanceof Date && actual < expected.lt)) return false;
      if (expected.gte && !(actual instanceof Date && actual >= expected.gte)) return false;
      if (expected.gt && !(actual instanceof Date && actual > expected.gt)) return false;
      if (expected.not !== undefined && actual === expected.not) return false;
      if (!("in" in expected || "lte" in expected || "lt" in expected ||
            "gte" in expected || "gt" in expected || "not" in expected) &&
          actual !== expected) return false;
    } else if (actual !== expected) {
      return false;
    }
  }
  return true;
}

function createFixture(
  providers: FixtureProvider[],
  rankedProviderIds = providers.map((provider) => provider.id)
) {
  const providerRows = new Map(providers.map((provider) => [provider.id, {
    id: provider.id,
    role: "PROVIDER",
    fullName: provider.id,
    phone: `+100000${provider.id}`,
    providerProfile: {
      trade: "Plumbing",
      experienceYears: 5,
      hourlyRate: provider.hourlyRate ?? 800,
      rating: 4.7,
      reviewCount: 6,
      isAvailable: true,
      bookingPreference: provider.preference ?? "MANUAL_APPROVAL",
      bufferMinutes: 30,
      workingHours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
        dayOfWeek,
        startTime: "08:00",
        endTime: "18:00",
        isWorkingDay: true,
      })),
    },
  }]));
  const state: {
    booking: any;
    attempts: any[];
    outbox: any[];
    history: any[];
  } = { booking: null, attempts: [], outbox: [], history: [] };
  let nextId = 1;
  const timers = new Map<number, { callback: (...args: any[]) => void; delay: number }>();
  const notificationRecords = new Map<string, any>();
  const reminders: any[] = [];
  const locks = new Set<string>();
  const providerQueries: any[] = [];

  const prisma: any = {
    booking: {
      create: async ({ data }: any) => {
        state.booking = {
          ...clone(data),
          id: "request-1",
          matchingClaimToken: null,
          matchingClaimedAt: null,
          createdAt: new Date(),
          updatedAt: new Date(),
          statusHistory: data.statusHistory?.create ? [clone(data.statusHistory.create)] : [],
        };
        state.history = state.booking.statusHistory;
        return clone(state.booking);
      },
      findUnique: async ({ where, include }: any) => {
        if (!state.booking || state.booking.id !== where.id) return null;
        const result = clone(state.booking);
        if (include?.attempts) {
          let selected = state.attempts.filter((attempt) => attempt.bookingId === where.id);
          if (include.attempts.where) {
            selected = selected.filter((attempt) => matches(attempt, include.attempts.where));
          }
          result.attempts = selected.map((attempt) => ({
            ...clone(attempt),
            provider: clone(providerRows.get(attempt.providerId)),
          }));
        }
        return result;
      },
      findMany: async ({ where, include }: any) => {
        if (where?.providerId) {
          if (state.booking?.providerId !== where.providerId || !matches(state.booking, where)) return [];
        } else if (!state.booking || !matches(state.booking, where)) {
          return [];
        }
        const result = clone(state.booking);
        if (include?.attempts) {
          result.attempts = state.attempts
            .filter((attempt) => attempt.bookingId === result.id)
            .sort((a, b) => b.attemptNumber - a.attemptNumber)
            .slice(0, include.attempts.take ?? undefined)
            .map(clone);
        }
        return [result];
      },
      updateMany: async ({ where, data }: any) => {
        if (!state.booking || !matches(state.booking, where)) return { count: 0 };
        Object.assign(state.booking, clone(data), { updatedAt: new Date() });
        return { count: 1 };
      },
      update: async ({ where, data, include }: any) => {
        if (!state.booking || state.booking.id !== where.id) throw new Error("Missing booking");
        const updates = clone(data);
        if (updates.statusHistory?.create) {
          state.history.push(updates.statusHistory.create);
          delete updates.statusHistory;
        }
        Object.assign(state.booking, updates, { updatedAt: new Date() });
        const result = clone(state.booking);
        if (include?.statusHistory) result.statusHistory = clone(state.history);
        return result;
      },
    },
    bookingAttempt: {
      create: async ({ data }: any) => {
        if (state.attempts.some((item) =>
          item.bookingId === data.bookingId && item.providerId === data.providerId
        )) {
          const error: any = new Error("Unique constraint failed");
          error.code = "P2002";
          error.meta = { target: ["bookingId", "providerId"] };
          throw error;
        }
        const attempt = {
          ...clone(data),
          id: `attempt-${nextId++}`,
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        state.attempts.push(attempt);
        return clone(attempt);
      },
      count: async ({ where }: any) =>
        state.attempts.filter((attempt) => matches(attempt, where)).length,
      findUnique: async ({ where, include }: any) => {
        const attempt = where.id
          ? state.attempts.find((item) => item.id === where.id)
          : state.attempts.find((item) =>
              item.bookingId === where.bookingId_providerId?.bookingId &&
              item.providerId === where.bookingId_providerId?.providerId
            );
        if (!attempt) return null;
        return {
          ...clone(attempt),
          ...(include?.booking ? { booking: clone(state.booking) } : {}),
        };
      },
      findFirst: async ({ where, include }: any) => {
        const attempt = state.attempts.find((item) => matches(item, where));
        if (!attempt) return null;
        return {
          ...clone(attempt),
          ...(include?.booking ? { booking: clone(state.booking) } : {}),
        };
      },
      findMany: async ({ where, select }: any) =>
        state.attempts.filter((attempt) => matches(attempt, where)).map((attempt) =>
          select ? Object.fromEntries(Object.keys(select).map((key) => [key, attempt[key]])) : clone(attempt)
        ),
      updateMany: async ({ where, data }: any) => {
        const attempt = state.attempts.find((item) => matches(item, where));
        if (!attempt) return { count: 0 };
        Object.assign(attempt, clone(data), { updatedAt: new Date() });
        return { count: 1 };
      },
    },
    bookingStatusHistory: {
      create: async ({ data }: any) => {
        state.history.push(clone(data));
        return clone(data);
      },
    },
    notificationOutbox: {
      createMany: async ({ data }: any) => {
        for (const event of data) {
          if (!state.outbox.some((item) => item.eventKey === event.eventKey)) {
            state.outbox.push({
              ...clone(event),
              id: `outbox-${nextId++}`,
              status: "PENDING",
              attempts: 0,
              availableAt: new Date(),
              createdAt: new Date(),
            });
          }
        }
        return { count: data.length };
      },
      findMany: async ({ where, take }: any) =>
        state.outbox.filter((event) => matches(event, where)).slice(0, take).map(clone),
      updateMany: async ({ where, data }: any) => {
        const event = state.outbox.find((item) => matches(item, where));
        if (!event) return { count: 0 };
        const updates = clone(data);
        if (updates.attempts?.increment) {
          updates.attempts = event.attempts + updates.attempts.increment;
        }
        Object.assign(event, updates);
        return { count: 1 };
      },
    },
    user: {
      findUnique: async ({ where }: any) => {
        if (where.id === "customer-1") {
          return { id: "customer-1", customerProfile: { sector: "F-7/2" } };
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
      if (locks.has(lockKey)) return { success: false, lockKey };
      locks.add(lockKey);
      return { success: true, lockKey };
    },
    releaseSlotLock: async (lockKey: string) => locks.delete(lockKey),
  };
  const notification = {
    sendNotification: async (dto: any) => {
      if (dto.eventKey && !notificationRecords.has(dto.eventKey)) {
        notificationRecords.set(dto.eventKey, clone(dto));
      }
      return dto;
    },
  };
  const queue = {
    scheduleAppointmentReminder: (...args: any[]) => reminders.push(args),
    cancelAppointmentReminder: () => undefined,
  };
  const providersService = {
    findAll: async (query: any) => {
      providerQueries.push(clone(query));
      return rankedProviderIds.map((id, index) => ({
        ...clone(providerRows.get(id)),
        reviewSummary: { averageRating: 4.5 + index / 10, reviewCount: 10 + index },
        matching: { matchScore: 0.9 - index / 10, matchPercent: 90 - index * 10 },
      }));
    },
  };
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  let timerId = 1;
  (globalThis as any).setTimeout = (callback: (...args: any[]) => void, delay = 0) => {
    const id = timerId++;
    timers.set(id, { callback, delay });
    return id as any;
  };
  (globalThis as any).clearTimeout = (id: number) => timers.delete(Number(id));

  const service = new BookingMatchingService(
    prisma,
    providersService as any,
    slotLock as any,
    notification as any,
    queue as any
  );

  return {
    service,
    prisma,
    state,
    timers,
    reminders,
    locks,
    notificationRecords,
    providerQueries,
    restoreTimers: () => {
      service.onModuleDestroy();
      (globalThis as any).setTimeout = originalSetTimeout;
      (globalThis as any).clearTimeout = originalClearTimeout;
    },
  };
}

const request = {
  customerId: "customer-1",
  serviceCategory: "Plumbing",
  diagnosisInspection: false,
  issueDescription: "Leaking tap",
  appointmentDate: "2030-01-02",
  startTime: "10:00",
  endTime: "11:00",
  estimatedPrice: 1250,
};

async function main() {
  const first = createFixture([
    { id: "provider-1" },
    { id: "provider-2" },
    { id: "provider-3" },
  ]);
  try {
    const created = await first.service.createBooking(request);
    assert.equal(created.id, "request-1");
    assert.equal(created.status, "PENDING_ACCEPTANCE");
    assert.equal(created.providerId, "provider-1");
    assert.equal(created.serviceCategory, request.serviceCategory);
    assert.equal(created.issueDescription, request.issueDescription);
    assert.equal(created.diagnosisInspection, false);
    assert.equal(created.appointmentDate.toISOString().slice(0, 10), request.appointmentDate);
    assert.equal(created.startTime, request.startTime);
    assert.equal(created.endTime, request.endTime);
    assert.equal(created.requestedPrice, request.estimatedPrice);
    assert.equal(created.estimatedPrice, request.estimatedPrice);
    assert.equal(first.state.attempts[0].status, "OFFERED");
    assert.equal(
      first.state.attempts[0].acceptanceDeadline.getTime() -
        first.state.attempts[0].offeredAt.getTime(),
      30 * 60 * 1000
    );

    const originalBookingId = created.id;
    first.locks.add("provider-1:2030-01-02:10:00");
    first.state.booking.lockKey = "provider-1:2030-01-02:10:00";
    const rejected = await first.service.rejectBooking(
      originalBookingId,
      "provider-1",
      "Unavailable"
    );
    assert.equal(rejected.id, originalBookingId);
    assert.equal(rejected.status, "REJECTED");
    assert.equal(rejected.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.equal(rejected.providerId, "provider-1");
    assert.equal(rejected.serviceCategory, request.serviceCategory);
    assert.equal(rejected.issueDescription, request.issueDescription);
    assert.equal(rejected.appointmentDate.toISOString().slice(0, 10), request.appointmentDate);
    assert.equal(rejected.startTime, request.startTime);
    assert.equal(rejected.endTime, request.endTime);
    assert.equal(rejected.requestedPrice, request.estimatedPrice);
    assert.equal(rejected.estimatedPrice, request.estimatedPrice);
    assert.equal(first.state.attempts[0].status, "REJECTED");
    assert.equal(first.state.attempts[0].responseReason, "Unavailable");
    assert.equal(first.locks.size, 0);
    assert.deepEqual(first.state.attempts.map((attempt) => attempt.providerId), ["provider-1"]);
    assert.equal(
      first.state.outbox.some((event) =>
        event.type === "REQUEST_REJECTED" &&
        event.recipientId === "customer-1" &&
        event.body.includes("no other provider was contacted")
      ),
      true
    );
    await first.service.recoverPendingWork();
    assert.equal(first.state.attempts.length, 1);

    const acceptedFixture = createFixture([{ id: "accepted-provider" }]);
    const acceptedCreated = await acceptedFixture.service.createBooking(request);
    const acceptedAttempt = acceptedFixture.state.attempts[0];
    const accepted = await acceptedFixture.service.acceptBooking(acceptedCreated.id, "accepted-provider");
    assert.equal(accepted.status, "SCHEDULED");
    assert.equal(acceptedAttempt.status, "ACCEPTED");
    assert.equal(acceptedFixture.timers.size, 0);
    assert.equal(acceptedFixture.reminders.length, 1);
    acceptedFixture.restoreTimers();

    await first.service.processNotificationOutbox();
    const notificationCount = first.notificationRecords.size;
    await first.service.processNotificationOutbox();
    assert.equal(first.notificationRecords.size, notificationCount);
    assert.equal(
      new Set(first.state.outbox.map((event) => event.eventKey)).size,
      first.state.outbox.length
    );
  } finally {
    first.restoreTimers();
  }

  const timedOut = createFixture([{ id: "timeout-provider-1" }, { id: "timeout-provider-2" }]);
  try {
    const created = await timedOut.service.createBooking(request);
    const attempt = timedOut.state.attempts[0];
    timedOut.locks.add("timeout-provider-1:2030-01-02:10:00");
    timedOut.state.booking.lockKey = "timeout-provider-1:2030-01-02:10:00";
    attempt.acceptanceDeadline = new Date(Date.now() - 1);
    timedOut.state.booking.acceptanceDeadline = attempt.acceptanceDeadline;
    Array.from(timedOut.timers.values())[0].callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(timedOut.state.booking.id, created.id);
    assert.equal(timedOut.state.booking.status, "EXPIRED");
    assert.equal(timedOut.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.equal(timedOut.state.booking.providerId, "timeout-provider-1");
    assert.equal(attempt.status, "EXPIRED");
    assert.equal(timedOut.state.attempts.length, 1);
    assert.equal(timedOut.locks.size, 0);
    assert.equal(
      timedOut.state.outbox.some((event) =>
        event.type === "REQUEST_EXPIRED" &&
        event.recipientId === "customer-1" &&
        event.body.includes("no other provider was contacted")
      ),
      true
    );
    await timedOut.service.recoverPendingWork();
    assert.equal(timedOut.state.attempts.length, 1);
  } finally {
    timedOut.restoreTimers();
  }

  const locked = createFixture([{ id: "busy-provider" }, { id: "free-provider" }]);
  try {
    locked.locks.add("busy-provider:2030-01-02:10:00");
    const result = await locked.service.createBooking(request);
    assert.equal(result.providerId, "free-provider");
    assert.deepEqual(
      locked.state.attempts.map((attempt) => attempt.providerId),
      ["free-provider"]
    );
  } finally {
    locked.restoreTimers();
  }

  const ineligiblePreferred = createFixture(
    [{ id: "wrong-trade-provider" }, { id: "eligible-provider" }],
    ["eligible-provider"]
  );
  try {
    await assert.rejects(
      ineligiblePreferred.service.createBooking({
        ...request,
        providerId: "wrong-trade-provider",
      }),
      /not eligible for this booking request/
    );
    assert.equal(ineligiblePreferred.state.booking, null);
    assert.equal(ineligiblePreferred.state.attempts.length, 0);
  } finally {
    ineligiblePreferred.restoreTimers();
  }

  const automatic = createFixture([{ id: "auto-provider", preference: "AUTO_CONFIRM" }]);
  try {
    const confirmed = await automatic.service.createBooking(request);
    assert.equal(confirmed.status, "SCHEDULED");
    assert.equal(confirmed.providerId, "auto-provider");
    assert.equal(automatic.state.attempts[0].status, "AUTO_CONFIRMED");
    assert.equal(automatic.state.attempts[0].acceptanceDeadline, null);
    assert.equal(automatic.timers.size, 0);
    assert.equal(automatic.reminders.length, 1);
  } finally {
    automatic.restoreTimers();
  }

  const exhausted = createFixture([]);
  try {
    const result = await exhausted.service.createBooking(request);
    assert.equal(result.status, "NO_PROVIDERS_AVAILABLE");
    assert.equal(result.matchingState, "EXHAUSTED");
    assert.equal(result.providerId, null);
    assert.equal(exhausted.state.attempts.length, 0);
    assert.equal(
      exhausted.state.outbox.filter((event) => event.type === "NO_PROVIDERS_AVAILABLE").length,
      1
    );
  } finally {
    exhausted.restoreTimers();
  }

  const singleProviderRejection = createFixture([{ id: "only-provider" }]);
  try {
    await singleProviderRejection.service.createBooking(request);
    const result = await singleProviderRejection.service.rejectBooking(
      "request-1",
      "only-provider"
    );
    assert.equal(result.status, "REJECTED");
    assert.equal(result.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.deepEqual(
      singleProviderRejection.state.attempts.map((attempt) => attempt.status),
      ["REJECTED"]
    );
    assert.equal(singleProviderRejection.state.booking.providerId, "only-provider");
    assert.equal(singleProviderRejection.state.outbox.some(
      (event) => event.type === "NO_PROVIDERS_AVAILABLE"
    ), false);
  } finally {
    singleProviderRejection.restoreTimers();
  }

  const rejectedAlternatives = createFixture(
    [
      { id: "failed-provider" },
      { id: "previous-provider" },
      { id: "alternative-1" },
      { id: "alternative-2" },
    ],
    ["failed-provider", "alternative-1", "previous-provider", "alternative-2"]
  );
  try {
    await rejectedAlternatives.service.createBooking(request);
    await rejectedAlternatives.service.rejectBooking("request-1", "failed-provider", "Unavailable");
    rejectedAlternatives.state.attempts.push({
      id: "attempt-previous",
      bookingId: "request-1",
      providerId: "previous-provider",
      status: "EXPIRED",
      attemptNumber: 2,
    });
    const bookingBefore = clone(rejectedAlternatives.state.booking);
    const attemptsBefore = clone(rejectedAlternatives.state.attempts);
    const historyBefore = clone(rejectedAlternatives.state.history);
    const outboxBefore = clone(rejectedAlternatives.state.outbox);
    rejectedAlternatives.locks.add("unrelated-existing-lock");
    const locksBefore = Array.from(rejectedAlternatives.locks);

    const result = await rejectedAlternatives.service.getAlternativeProviders("request-1", "customer-1");
    assert.equal(result.bookingId, "request-1");
    assert.deepEqual(result.providers.map((provider) => provider.id), ["alternative-1", "alternative-2"]);
    assert.equal(result.providers[0].fullName, "alternative-1");
    assert.equal(result.providers[0].providerProfile.trade, "Plumbing");
    assert.equal(result.providers[0].providerProfile.experienceYears, 5);
    assert.equal(result.providers[0].providerProfile.hourlyRate, 800);
    assert.equal(result.providers[0].providerProfile.rating, 4.6);
    assert.equal(result.providers[0].providerProfile.reviewCount, 11);
    assert.equal(result.providers[0].providerProfile.isAvailable, true);
    assert.equal(result.providers[0].availableForRequestedSlot, true);
    assert.equal(result.providers[0].matching.matchScore, 0.8);
    assert.equal("avatarUrl" in result.providers[0], false);
    assert.deepEqual(rejectedAlternatives.providerQueries.at(-1), {
      trade: "Plumbing",
      sector: "F-7/2",
      date: request.appointmentDate,
      startTime: request.startTime,
      endTime: request.endTime,
    });
    assert.deepEqual(rejectedAlternatives.state.booking, bookingBefore);
    assert.deepEqual(rejectedAlternatives.state.attempts, attemptsBefore);
    assert.deepEqual(rejectedAlternatives.state.history, historyBefore);
    assert.deepEqual(rejectedAlternatives.state.outbox, outboxBefore);
    assert.deepEqual(Array.from(rejectedAlternatives.locks), locksBefore);

    await assert.rejects(
      rejectedAlternatives.service.getAlternativeProviders("request-1", "another-customer"),
      /does not belong/
    );
    for (const status of ["PENDING_ACCEPTANCE", "SCHEDULED", "CANCELLED", "MATCHING"]) {
      rejectedAlternatives.state.booking.status = status;
      rejectedAlternatives.state.booking.matchingState = "ACTIVE";
      await assert.rejects(
        rejectedAlternatives.service.getAlternativeProviders("request-1", "customer-1"),
        /only available after/
      );
    }
  } finally {
    rejectedAlternatives.restoreTimers();
  }

  const expiredAlternatives = createFixture(
    [{ id: "timed-out-provider" }, { id: "already-attempted" }],
    ["timed-out-provider", "already-attempted"]
  );
  try {
    await expiredAlternatives.service.createBooking(request);
    const attempt = expiredAlternatives.state.attempts[0];
    attempt.acceptanceDeadline = new Date(Date.now() - 1);
    expiredAlternatives.state.booking.acceptanceDeadline = attempt.acceptanceDeadline;
    Array.from(expiredAlternatives.timers.values())[0].callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expiredAlternatives.state.attempts.push({
      id: "attempt-already",
      bookingId: "request-1",
      providerId: "already-attempted",
      status: "REJECTED",
      attemptNumber: 2,
    });
    const result = await expiredAlternatives.service.getAlternativeProviders("request-1", "customer-1");
    assert.equal(expiredAlternatives.state.booking.status, "EXPIRED");
    assert.equal(expiredAlternatives.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.deepEqual(result.providers, []);
    assert.equal(expiredAlternatives.state.attempts.length, 2);
  } finally {
    expiredAlternatives.restoreTimers();
  }

  const racing = createFixture([{ id: "race-provider-1" }, { id: "race-provider-2" }]);
  try {
    await racing.service.createBooking(request);
    const attempt = racing.state.attempts[0];
    attempt.acceptanceDeadline = new Date(Date.now() - 1);
    racing.state.booking.acceptanceDeadline = attempt.acceptanceDeadline;

    const results = await Promise.allSettled([
      racing.service.expireAttempt(attempt.id),
      racing.service.rejectBooking("request-1", "race-provider-1"),
    ]);
    assert.ok(results.some((result) => result.status === "fulfilled"));
    assert.equal(attempt.status, "EXPIRED");
    assert.equal(racing.state.booking.status, "EXPIRED");
    assert.equal(racing.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.equal(racing.state.attempts.length, 1);
    assert.equal(
      racing.state.attempts.filter((item) => item.providerId === "race-provider-1").length,
      1
    );
  } finally {
    racing.restoreTimers();
  }

  const acceptanceRace = createFixture([
    { id: "accept-race-1" },
    { id: "accept-race-2" },
  ]);
  try {
    await acceptanceRace.service.createBooking(request);
    const attempt = acceptanceRace.state.attempts[0];
    attempt.acceptanceDeadline = new Date(Date.now() - 1);
    acceptanceRace.state.booking.acceptanceDeadline = attempt.acceptanceDeadline;
    const results = await Promise.allSettled([
      acceptanceRace.service.expireAttempt(attempt.id),
      acceptanceRace.service.acceptBooking("request-1", "accept-race-1"),
    ]);
    assert.ok(results.some((result) => result.status === "fulfilled"));
    assert.equal(attempt.status, "EXPIRED");
    assert.equal(acceptanceRace.state.attempts.length, 1);
    assert.equal(acceptanceRace.state.booking.status, "EXPIRED");
    assert.equal(acceptanceRace.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
  } finally {
    acceptanceRace.restoreTimers();
  }

  const recovered = createFixture([{ id: "recovery-1" }, { id: "recovery-2" }]);
  try {
    await recovered.service.createBooking(request);
    recovered.service.onModuleDestroy();
    assert.equal(recovered.timers.size, 0);
    await recovered.service.recoverPendingWork();
    assert.equal(recovered.timers.size, 1);

    recovered.state.attempts[0].acceptanceDeadline = new Date(Date.now() - 1);
    recovered.state.booking.acceptanceDeadline = recovered.state.attempts[0].acceptanceDeadline;
    await recovered.service.recoverPendingWork();
    assert.equal(recovered.state.attempts[0].status, "EXPIRED");
    assert.equal(recovered.state.attempts.length, 1);
    assert.equal(recovered.state.booking.status, "EXPIRED");
    assert.equal(recovered.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
    await recovered.service.recoverPendingWork();
    assert.equal(recovered.state.attempts.length, 1);
  } finally {
    recovered.restoreTimers();
  }

  const staleRecovery = createFixture([{ id: "legacy-provider-1" }, { id: "legacy-provider-2" }]);
  try {
    await staleRecovery.service.createBooking(request);
    const previousAttempt = staleRecovery.state.attempts[0];
    previousAttempt.status = "REJECTED";
    previousAttempt.responseReason = "Legacy rejection";
    staleRecovery.state.booking.status = "MATCHING";
    staleRecovery.state.booking.matchingState = "MATCHING";
    staleRecovery.state.booking.providerId = null;
    staleRecovery.state.booking.matchingClaimedAt = new Date(Date.now() - 3 * 60 * 1000);
    staleRecovery.service.onModuleDestroy();

    await staleRecovery.service.recoverPendingWork();
    assert.equal(staleRecovery.state.attempts.length, 1);
    assert.equal(staleRecovery.state.booking.status, "REJECTED");
    assert.equal(staleRecovery.state.booking.matchingState, "CUSTOMER_ACTION_REQUIRED");
    assert.equal(staleRecovery.state.booking.providerId, "legacy-provider-1");
    assert.equal(
      staleRecovery.state.outbox.filter((event) => event.type === "REQUEST_REJECTED").length,
      1
    );
    await staleRecovery.service.recoverPendingWork();
    assert.equal(staleRecovery.state.attempts.length, 1);
  } finally {
    staleRecovery.restoreTimers();
  }

  console.log(
    "PASS: initial ranked offers, customer-action-required rejection/timeout, preserved attempt history, deadline/recovery handling without rematching, acceptance, AUTO_CONFIRM, exhaustion, outbox deduplication, and expiry races."
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
