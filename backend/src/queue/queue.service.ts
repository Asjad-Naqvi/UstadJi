import { Injectable, Logger, OnModuleInit, OnModuleDestroy, forwardRef, Inject } from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { NotificationService } from "../notifications/notification.service";

const MAX_TIMEOUT_MS = 2_147_483_647;

@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private activeTimers = new Map<string, NodeJS.Timeout>();
  private reminderVersions = new Map<string, number>();
  private reminderVersion = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationService: NotificationService
  ) {}

  onModuleInit() {
    this.logger.log("⏱️ QueueService initialized for appointment reminders");
  }

  onModuleDestroy() {
    for (const timer of this.activeTimers.values()) {
      clearTimeout(timer);
    }
    this.activeTimers.clear();
    this.reminderVersions.clear();
  }

  cancelAppointmentReminder(bookingId: string) {
    const timerKey = `reminder:${bookingId}`;
    this.reminderVersion += 1;
    this.reminderVersions.delete(bookingId);
    if (this.activeTimers.has(timerKey)) {
      clearTimeout(this.activeTimers.get(timerKey)!);
      this.activeTimers.delete(timerKey);
      this.logger.log(`⏹️ Cancelled appointment reminder for Booking [${bookingId}]`);
    }
  }

  /**
   * Schedules automated push notification appointment reminder
   */
  scheduleAppointmentReminder(bookingId: string, appointmentDate: Date, startTime: string) {
    const appointmentDateKey = appointmentDate.toISOString().slice(0, 10);
    const appointmentTime = Date.parse(`${appointmentDateKey}T${startTime}:00+05:00`);
    if (!Number.isFinite(appointmentTime)) {
      this.logger.error(`Cannot schedule reminder for invalid appointment ${bookingId}.`);
      return;
    }
    const jobTime = new Date(appointmentTime - 2 * 60 * 60 * 1000);

    const timerKey = `reminder:${bookingId}`;
    const version = ++this.reminderVersion;
    this.reminderVersions.set(bookingId, version);
    if (this.activeTimers.has(timerKey)) {
      clearTimeout(this.activeTimers.get(timerKey)!);
      this.activeTimers.delete(timerKey);
    }

    const delayMs = jobTime.getTime() - Date.now();
    if (delayMs <= 0) {
      this.reminderVersions.delete(bookingId);
      return;
    }

    const timer = setTimeout(() => {
      if (
        this.activeTimers.get(timerKey) !== timer ||
        this.reminderVersions.get(bookingId) !== version
      ) {
        return;
      }
      this.activeTimers.delete(timerKey);

      if (jobTime.getTime() > Date.now()) {
        this.scheduleAppointmentReminder(bookingId, appointmentDate, startTime);
        return;
      }

      void (async () => {
        try {
          const booking = await this.prisma.booking.findUnique({
            where: { id: bookingId },
          });

          const sameAppointment =
            booking?.appointmentDate instanceof Date &&
            booking.appointmentDate.toISOString().slice(0, 10) ===
              appointmentDate.toISOString().slice(0, 10) &&
            booking.startTime === startTime;
          if (
            this.reminderVersions.get(bookingId) === version &&
            booking?.status === "SCHEDULED" &&
            sameAppointment
          ) {
            await this.notificationService.sendNotification({
              recipientId: booking.customerId,
              bookingId: booking.id,
              title: "Upcoming Appointment Reminder",
              body: `Aapka appointment aaj ${startTime} baje schedule hai!`,
              type: "REMINDER",
            });

            if (booking.providerId && this.reminderVersions.get(bookingId) === version) {
              await this.notificationService.sendNotification({
                recipientId: booking.providerId,
                bookingId: booking.id,
                title: "Job Appointment Reminder",
                body: `Job reminder: Appointment scheduled for ${startTime}. Tayyar rahein!`,
                type: "REMINDER",
              });
            }
          }
        } catch (error) {
          this.logger.error(
            `Could not send reminder for booking ${bookingId}: ${error instanceof Error ? error.message : String(error)}`
          );
        } finally {
          if (
            this.reminderVersions.get(bookingId) === version &&
            !this.activeTimers.has(timerKey)
          ) {
            this.reminderVersions.delete(bookingId);
          }
        }
      })();
    }, Math.min(delayMs, MAX_TIMEOUT_MS));

    this.activeTimers.set(timerKey, timer);
  }
}
