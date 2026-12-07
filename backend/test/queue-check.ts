import "reflect-metadata";
import { strict as assert } from "assert";
import { QueueService } from "../src/queue/queue.service";

async function main() {
  const originalSetTimeout = globalThis.setTimeout;
  const originalClearTimeout = globalThis.clearTimeout;
  const originalDateNow = Date.now;
  const timers = new Map<number, { callback: (...args: any[]) => void; delay: number }>();
  const notifications: any[] = [];
  let booking: any = null;
  let nextTimerId = 1;

  (globalThis as any).setTimeout = (callback: (...args: any[]) => void, delay = 0) => {
    const id = nextTimerId++;
    timers.set(id, {
      callback: (...args: any[]) => {
        timers.delete(id);
        callback(...args);
      },
      delay,
    });
    return id as any;
  };
  (globalThis as any).clearTimeout = (id: number) => timers.delete(Number(id));

  const queue = new QueueService(
    { booking: { findUnique: async () => booking && { ...booking } } } as any,
    {
      sendNotification: async (dto: any) => {
        notifications.push(dto);
        return dto;
      },
    } as any
  );

  try {
    queue.onModuleInit();
    assert.equal(typeof queue.scheduleAppointmentReminder, "function");

    const date = new Date("2035-01-01T00:00:00.000Z");
    queue.scheduleAppointmentReminder("booking-1", date, "10:00");
    const firstTimerId = Array.from(timers.keys()).at(-1)!;
    queue.scheduleAppointmentReminder("booking-1", date, "10:00");
    assert.equal(timers.has(firstTimerId), false);

    const timer = Array.from(timers.values()).at(-1)!;
    const expectedTime = new Date(date);
    expectedTime.setHours(8, 0, 0, 0);
    assert.equal(
      timer.delay,
      Math.min(expectedTime.getTime() - Date.now(), 2_147_483_647)
    );

    booking = {
      id: "booking-1",
      customerId: "customer-1",
      providerId: "provider-1",
      status: "SCHEDULED",
      appointmentDate: date,
      startTime: "10:00",
    };
    Date.now = () => expectedTime.getTime();
    timer.callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(notifications.length, 2);
    assert.ok(notifications.every((item) => item.type === "REMINDER"));

    notifications.length = 0;
    Date.now = () => expectedTime.getTime() - 1000;
    booking = { ...booking, status: "COMPLETED" };
    queue.scheduleAppointmentReminder("booking-2", date, "10:00");
    Date.now = () => expectedTime.getTime();
    Array.from(timers.values()).at(-1)!.callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(notifications.length, 0);

    const replacementDate = new Date("2035-01-02T00:00:00.000Z");
    Date.now = () => expectedTime.getTime() - 1000;
    queue.scheduleAppointmentReminder("stale-booking", date, "10:00");
    const staleTimer = Array.from(timers.values()).at(-1)!;
    queue.scheduleAppointmentReminder("stale-booking", replacementDate, "11:00");
    const replacementTimer = Array.from(timers.values()).at(-1)!;
    staleTimer.callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(notifications.length, 0);
    assert.equal((queue as any).activeTimers.size, 1);

    booking = {
      ...booking,
      id: "stale-booking",
      appointmentDate: replacementDate,
      startTime: "11:00",
      status: "SCHEDULED",
    };
    const replacementReminderTime = new Date(replacementDate);
    replacementReminderTime.setHours(9, 0, 0, 0);
    Date.now = () => replacementReminderTime.getTime();
    replacementTimer.callback();
    await new Promise<void>((resolve) => setImmediate(resolve));
    assert.equal(notifications.length, 2);
    assert.ok(notifications.every((item) => item.body.includes("11:00")));

    notifications.length = 0;
    const farDate = new Date("2100-01-01T00:00:00.000Z");
    Date.now = () => replacementReminderTime.getTime() - 1000;
    queue.scheduleAppointmentReminder("long-delay", farDate, "10:00");
    const longTimer = Array.from(timers.values()).at(-1)!;
    assert.equal(longTimer.delay, 2_147_483_647);
    longTimer.callback();
    assert.equal(notifications.length, 0);
    assert.equal((queue as any).activeTimers.size, 1);
    assert.equal(Array.from(timers.values()).at(-1)!.delay, 2_147_483_647);

    Date.now = originalDateNow;
    const beforePast = timers.size;
    queue.scheduleAppointmentReminder("past-booking", new Date("2000-01-01"), "10:00");
    assert.equal(timers.size, beforePast);
    assert.equal((queue as any).reminderVersions.has("past-booking"), false);

    queue.scheduleAppointmentReminder("cleanup-1", date, "10:00");
    queue.scheduleAppointmentReminder("cleanup-2", date, "11:00");
    queue.onModuleDestroy();
    assert.equal((queue as any).activeTimers.size, 0);
    assert.equal(timers.size, 0);

    console.log("PASS: reminder replacement, two-hour lead time, scheduled-only delivery, past reminders, and timer cleanup.");
  } finally {
    queue.onModuleDestroy();
    (globalThis as any).setTimeout = originalSetTimeout;
    (globalThis as any).clearTimeout = originalClearTimeout;
    Date.now = originalDateNow;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
