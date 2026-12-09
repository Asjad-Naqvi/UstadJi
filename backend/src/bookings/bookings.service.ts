import {
  Injectable,
  Logger,
  NotFoundException,
  ConflictException,
  BadRequestException,
  ForbiddenException,
  OnModuleInit,
} from "@nestjs/common";
import { PrismaService } from "../prisma/prisma.service";
import { isTestOrDemoAccount } from "../common/account-filter";
import { SlotLockService } from "../redis/slot-lock.service";
import { NotificationService } from "../notifications/notification.service";
import { QueueService } from "../queue/queue.service";
import { BookingMatchingService } from "./booking-matching.service";
import {
  CreateBookingDto,
  RescheduleBookingDto,
  UpdateBookingStatusDto,
} from "./dto/booking.dto";
import { getCalendarDayOfWeek } from "../providers/providers.service";
import type { CreateBookingMessageDto } from "./dto/booking.dto";

export interface TimeSlot {
  startTime: string; // "09:00"
  endTime: string;   // "10:00"
  isAvailable: boolean;
  isLocked: boolean;
  reason?: string;
}

const DEFAULT_ISSUE_DESCRIPTION = "Scheduled home service request";
const RESCHEDULE_CUTOFF_MS = 10 * 60 * 1000;

type BookingParticipantRole = "CUSTOMER" | "PROVIDER";

@Injectable()
export class BookingsService implements OnModuleInit {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly slotLockService: SlotLockService,
    private readonly notificationService: NotificationService,
    private readonly queueService: QueueService,
    private readonly bookingMatchingService: BookingMatchingService
  ) {}

  async onModuleInit(): Promise<void> {
    try {
      const repaired = await this.backfillNullIssueDescriptions();
      if (repaired > 0) {
        this.logger.warn(`Backfilled issueDescription for ${repaired} booking(s).`);
      }
    } catch (error) {
      this.logger.error(
        "Failed to backfill null booking issueDescription values.",
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  private backfillNullIssueDescriptions(): Promise<number> {
    return this.prisma.$executeRaw`
      UPDATE "Booking"
      SET "issueDescription" = 'Scheduled home service request'
      WHERE "issueDescription" IS NULL
    `;
  }

  private isIssueDescriptionNullConversionError(error: unknown): boolean {
    const message = error instanceof Error ? error.message : String(error);
    let fieldName = "";
    let foundValue = "";

    if (typeof error === "object" && error !== null && "meta" in error) {
      const meta = error.meta;
      if (typeof meta === "object" && meta !== null) {
        if ("field_name" in meta && typeof meta.field_name === "string") {
          fieldName = meta.field_name;
        }
        if ("found" in meta && typeof meta.found === "string") {
          foundValue = meta.found;
        }
      }
    }

    const details = `${message} ${fieldName} ${foundValue}`.toLowerCase();
    return details.includes("issuedescription") && details.includes("null");
  }

  /**
   * Synchronizes provider availability in real time based on configured
   * working hours, existing bookings, required buffer gaps, and temporary locks.
   */
  async getAvailableSlots(
    providerId: string,
    dateStr: string,
    excludeBookingId?: string,
    ignoredLockKey?: string
  ): Promise<TimeSlot[]> {
    const dayOfWeek = getCalendarDayOfWeek(dateStr); // 0 = Sunday, 1 = Monday, etc.

    // 1. Fetch provider profile & working hours
    const providerUser = await this.prisma.user.findUnique({
      where: { id: providerId },
      include: {
        providerProfile: {
          include: { workingHours: true },
        },
      },
    });

    if (
      !providerUser ||
      !providerUser.providerProfile ||
      isTestOrDemoAccount(providerUser)
    ) {
      throw new NotFoundException("Provider profile not found");
    }

    const profile = providerUser.providerProfile;
    if (profile.isAvailable === false) return [];

    let excludedBookingLockKey: string | null = null;
    if (excludeBookingId) {
      const excludedBooking = await this.prisma.booking.findUnique({
        where: { id: excludeBookingId },
        select: { providerId: true, status: true, lockKey: true },
      });
      if (
        !excludedBooking ||
        excludedBooking.providerId !== providerId ||
        !["PENDING_ACCEPTANCE", "SCHEDULED"].includes(excludedBooking.status)
      ) {
        throw new BadRequestException("The booking cannot be excluded from availability.");
      }
      excludedBookingLockKey = excludedBooking.lockKey;
    }

    const workingWindows = profile.workingHours
      .filter((window) => window.dayOfWeek === dayOfWeek && window.isWorkingDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    if (workingWindows.length === 0) {
      return []; // Provider does not work on this day
    }

    // 2. Fetch existing bookings on target date
    const startOfDay = new Date(dateStr);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(dateStr);
    endOfDay.setHours(23, 59, 59, 999);

    const existingBookings = await this.prisma.booking.findMany({
      where: {
        providerId,
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        appointmentDate: {
          gte: startOfDay,
          lte: endOfDay,
        },
        status: {
          in: ["PENDING_ACCEPTANCE", "SCHEDULED", "IN_PROGRESS"],
        },
      },
    });

    // 3. Generate hourly slots within working hours (accounting for buffers)
    const bufferMinutes = profile.bufferMinutes ?? 30;
    const slots: TimeSlot[] = [];

    for (const workingWindow of workingWindows) {
      const [startHour, startMin] = workingWindow.startTime.split(":").map(Number);
      const [endHour, endMin] = workingWindow.endTime.split(":").map(Number);
      let currentMinutes = startHour * 60 + startMin;
      const endMinutes = endHour * 60 + endMin;

      while (currentMinutes + 60 <= endMinutes) {
        const slotStartH = Math.floor(currentMinutes / 60);
        const slotStartM = currentMinutes % 60;
        const slotEndH = Math.floor((currentMinutes + 60) / 60);
        const slotEndM = (currentMinutes + 60) % 60;

        const slotStartTime = `${String(slotStartH).padStart(2, "0")}:${String(slotStartM).padStart(2, "0")}`;
        const slotEndTime = `${String(slotEndH).padStart(2, "0")}:${String(slotEndM).padStart(2, "0")}`;

        const slotLockKey = this.slotLockService.getLockKey(
          providerId,
          dateStr,
          slotStartTime
        );
        const isOwnLock =
          slotLockKey === excludedBookingLockKey || slotLockKey === ignoredLockKey;
        const isLocked = isOwnLock
          ? false
          : await this.slotLockService.isSlotLocked(providerId, dateStr, slotStartTime);

        let conflictReason: string | undefined;

        for (const b of existingBookings) {
          const [bStartH, bStartM] = b.startTime.split(":").map(Number);
          const [bEndH, bEndM] = b.endTime.split(":").map(Number);

          const bStartMinutes = bStartH * 60 + bStartM;
          const bEndMinutes = bEndH * 60 + bEndM;
          const effectiveBookingStart = bStartMinutes - bufferMinutes;
          const effectiveBookingEnd = bEndMinutes + bufferMinutes;

          if (
            currentMinutes < effectiveBookingEnd &&
            currentMinutes + 60 > effectiveBookingStart
          ) {
            conflictReason = `Existing booking ${b.bookingCode} with ${bufferMinutes}m buffer gap`;
            break;
          }
        }

        const isAvailable = !isLocked && !conflictReason;

        slots.push({
          startTime: slotStartTime,
          endTime: slotEndTime,
          isAvailable,
          isLocked,
          reason: conflictReason || (isLocked ? "Slot temporarily held by another customer" : undefined),
        });

        currentMinutes += 60;
      }
    }

    return slots;
  }

  /**
   * Creates a booking reservation:
   * 1. Atomically applies a temporary slot lock in Redis
   * 2. Checks provider's booking preference (AUTO_CONFIRM vs MANUAL_APPROVAL)
   * 3. Starts 30-min response window if manual approval
   */
  async createBooking(dto: CreateBookingDto) {
    return this.bookingMatchingService.createBooking({
      ...dto,
      issueDescription: dto.issueDescription?.trim() || DEFAULT_ISSUE_DESCRIPTION,
    });
  }

  /**
   * Provider accepts a pending booking within the 30-minute window
   */
  async acceptBooking(bookingId: string, providerId: string) {
    return this.bookingMatchingService.acceptBooking(bookingId, providerId);
  }

  /**
   * Provider rejects a pending booking
   */
  async rejectBooking(bookingId: string, providerId: string, reason?: string) {
    return this.bookingMatchingService.rejectBooking(bookingId, providerId, reason);
  }

  async getAlternativeProviders(bookingId: string, customerId: string) {
    return this.bookingMatchingService.getAlternativeProviders(bookingId, customerId);
  }

  private appointmentTimestamp(date: Date, time: string): number {
    const dateKey = date.toISOString().slice(0, 10);
    const timestamp = Date.parse(`${dateKey}T${time}:00+05:00`);
    if (!Number.isFinite(timestamp)) {
      throw new BadRequestException("Booking date or time is invalid.");
    }
    return timestamp;
  }

  private assertOutsideRescheduleCutoff(date: Date, time: string): void {
    if (this.appointmentTimestamp(date, time) - Date.now() <= RESCHEDULE_CUTOFF_MS) {
      throw new BadRequestException(
        "Rescheduling is unavailable within 10 minutes of the appointment start."
      );
    }
  }

  private assertParticipant(
    booking: { customerId: string; providerId: string | null },
    actorId: string,
    actorRole: string
  ): asserts actorRole is BookingParticipantRole {
    const isCustomer = actorRole === "CUSTOMER" && booking.customerId === actorId;
    const isProvider = actorRole === "PROVIDER" && booking.providerId === actorId;
    if (!isCustomer && !isProvider) {
      throw new ForbiddenException("Only the customer or assigned provider can change this proposal.");
    }
  }

  private assertReschedulable(booking: { status: string; providerId: string | null }): void {
    if (!booking.providerId || !["PENDING_ACCEPTANCE", "SCHEDULED"].includes(booking.status)) {
      throw new BadRequestException(`Cannot reschedule a ${booking.status} booking.`);
    }
  }

  private async assertProposedSlotAvailable(
    providerId: string,
    date: string,
    startTime: string,
    endTime: string,
    excludeBookingId?: string,
    ignoredLockKey?: string
  ): Promise<void> {
    const slots = await this.getAvailableSlots(
      providerId,
      date,
      excludeBookingId,
      ignoredLockKey
    );
    const targetSlot = slots.find(
      (slot) => slot.startTime === startTime && slot.endTime === endTime
    );
    if (!targetSlot || !targetSlot.isAvailable || targetSlot.isLocked) {
      throw new ConflictException(
        "Proposed replacement slot is not available. Please choose another time."
      );
    }
  }

  private async notifyRescheduleParties(
    booking: { id: string; customerId: string; providerId: string | null },
    title: string,
    body: string
  ): Promise<void> {
    if (!booking.providerId) throw new BadRequestException("Booking has no assigned provider.");
    await Promise.all(
      [booking.customerId, booking.providerId].map((recipientId) =>
        this.notificationService.sendNotification({
          recipientId,
          bookingId: booking.id,
          title,
          body,
          type: "RESCHEDULED",
        })
      )
    );
  }

  private async loadRescheduleBooking(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });
    if (!booking) throw new NotFoundException("Booking not found");
    return booking;
  }

  private async saveProposal(
    booking: any,
    actorId: string,
    actorRole: string,
    dto: RescheduleBookingDto,
    isCounter: boolean
  ) {
    this.assertParticipant(booking, actorId, actorRole);
    this.assertReschedulable(booking);
    this.assertOutsideRescheduleCutoff(booking.appointmentDate, booking.startTime);

    if (booking.status === "PENDING_ACCEPTANCE") {
      if (isCounter || actorRole !== "CUSTOMER") {
        throw new BadRequestException(
          "Only the customer can update a booking time before provider acceptance."
        );
      }
      await this.updatePendingBookingTime(booking, actorId, dto);
      return;
    }

    if (isCounter) {
      if (
        booking.rescheduleStatus !== "PENDING" ||
        booking.rescheduleProposedBy === actorRole
      ) {
        throw new ConflictException("There is no reschedule proposal you can counter.");
      }
    } else if (booking.rescheduleStatus === "PENDING") {
      throw new ConflictException("A reschedule proposal is already awaiting a response.");
    }

    this.assertOutsideRescheduleCutoff(new Date(dto.newDate), dto.newStartTime);
    await this.assertProposedSlotAvailable(
      booking.providerId,
      dto.newDate,
      dto.newStartTime,
      dto.newEndTime,
      booking.id
    );

    const result = await this.prisma.$transaction(async (transaction) => {
      const where = isCounter
        ? {
            id: booking.id,
            status: booking.status,
            appointmentDate: booking.appointmentDate,
            startTime: booking.startTime,
            rescheduleStatus: "PENDING" as const,
            rescheduleProposedBy: booking.rescheduleProposedBy,
          }
        : {
            id: booking.id,
            status: booking.status,
            appointmentDate: booking.appointmentDate,
            startTime: booking.startTime,
            rescheduleStatus: booking.rescheduleStatus,
          };
      const updated = await transaction.booking.updateMany({
        where,
        data: {
          proposedDate: new Date(dto.newDate),
          proposedStartTime: dto.newStartTime,
          proposedEndTime: dto.newEndTime,
          rescheduleProposedBy: actorRole,
          rescheduleStatus: "PENDING",
          rescheduleReason: dto.reason?.trim() || null,
        },
      });
      if (updated.count !== 1) {
        throw new ConflictException("Booking changed while saving the reschedule proposal.");
      }
      await transaction.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: booking.status,
          changedBy: actorRole,
          note: `${isCounter ? "Counter-proposed" : "Proposed"} appointment ${dto.newDate} at ${dto.newStartTime}.`,
        },
      });
      return updated;
    });

    const recipientId =
      actorRole === "CUSTOMER" ? booking.providerId : booking.customerId;
    await this.notificationService.sendNotification({
      recipientId,
      bookingId: booking.id,
      title: isCounter ? "New Reschedule Suggestion" : "Reschedule Approval Needed",
      body: `A new appointment time was proposed: ${dto.newDate} at ${dto.newStartTime}.`,
      type: "RESCHEDULED",
    });
    return result;
  }

  private async updatePendingBookingTime(
    booking: any,
    customerId: string,
    dto: RescheduleBookingDto
  ): Promise<void> {
    if (!booking.providerId) {
      throw new BadRequestException("Booking has no assigned provider.");
    }
    this.assertOutsideRescheduleCutoff(new Date(dto.newDate), dto.newStartTime);

    const replacementLockKey = this.slotLockService.getLockKey(
      booking.providerId,
      dto.newDate,
      dto.newStartTime
    );
    let acquiredLockKey: string | null = null;
    if (booking.lockKey !== replacementLockKey) {
      const lock = await this.slotLockService.acquireSlotLock(
        booking.providerId,
        dto.newDate,
        dto.newStartTime,
        300
      );
      if (!lock.success) {
        throw new ConflictException("The replacement slot was just reserved. Choose another time.");
      }
      acquiredLockKey = lock.lockKey;
    }

    let updated = false;
    try {
      await this.assertProposedSlotAvailable(
        booking.providerId,
        dto.newDate,
        dto.newStartTime,
        dto.newEndTime,
        booking.id,
        acquiredLockKey ?? replacementLockKey
      );

      await this.prisma.$transaction(async (transaction) => {
        const result = await transaction.booking.updateMany({
          where: {
            id: booking.id,
            customerId,
            providerId: booking.providerId,
            status: "PENDING_ACCEPTANCE",
            appointmentDate: booking.appointmentDate,
            startTime: booking.startTime,
            endTime: booking.endTime,
            rescheduleStatus: booking.rescheduleStatus,
            rescheduleProposedBy: booking.rescheduleProposedBy,
          },
          data: {
            appointmentDate: new Date(dto.newDate),
            startTime: dto.newStartTime,
            endTime: dto.newEndTime,
            lockKey: null,
            proposedDate: null,
            proposedStartTime: null,
            proposedEndTime: null,
            rescheduleProposedBy: null,
            rescheduleStatus: null,
            rescheduleReason: null,
          },
        });
        if (result.count !== 1) {
          throw new ConflictException("Booking changed while updating its requested time.");
        }
        await transaction.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: booking.status,
            toStatus: booking.status,
            changedBy: "CUSTOMER",
            note: `Customer updated requested appointment to ${dto.newDate} at ${dto.newStartTime} before provider acceptance.`,
          },
        });
      });
      updated = true;
    } finally {
      if (acquiredLockKey) {
        await this.slotLockService.releaseSlotLock(acquiredLockKey);
      }
      if (updated && booking.lockKey && booking.lockKey !== acquiredLockKey) {
        await this.slotLockService.releaseSlotLock(booking.lockKey);
      }
    }

    await this.notificationService.sendNotification({
      recipientId: booking.providerId,
      bookingId: booking.id,
      title: "Booking Time Updated",
      body: `The customer updated the requested appointment to ${dto.newDate}, ${dto.newStartTime}–${dto.newEndTime}. Please review the updated time before accepting.`,
      type: "RESCHEDULED",
    });
  }

  async proposeReschedule(
    bookingId: string,
    actorId: string,
    actorRole: string,
    dto: RescheduleBookingDto
  ) {
    const booking = await this.loadRescheduleBooking(bookingId);
    await this.saveProposal(booking, actorId, actorRole, dto, false);
    return this.findOne(bookingId);
  }

  async counterRescheduleProposal(
    bookingId: string,
    actorId: string,
    actorRole: string,
    dto: RescheduleBookingDto
  ) {
    const booking = await this.loadRescheduleBooking(bookingId);
    await this.saveProposal(booking, actorId, actorRole, dto, true);
    return this.findOne(bookingId);
  }

  async acceptRescheduleProposal(bookingId: string, actorId: string, actorRole: string) {
    const booking = await this.loadRescheduleBooking(bookingId);
    this.assertParticipant(booking, actorId, actorRole);
    this.assertReschedulable(booking);
    if (
      booking.rescheduleStatus !== "PENDING" ||
      booking.rescheduleProposedBy === actorRole ||
      !booking.proposedDate ||
      !booking.proposedStartTime ||
      !booking.proposedEndTime ||
      !booking.providerId
    ) {
      throw new ConflictException("There is no reschedule proposal awaiting your response.");
    }

    this.assertOutsideRescheduleCutoff(booking.appointmentDate, booking.startTime);
    this.assertOutsideRescheduleCutoff(booking.proposedDate, booking.proposedStartTime);
    const proposedDate = booking.proposedDate.toISOString().slice(0, 10);
    await this.assertProposedSlotAvailable(
      booking.providerId,
      proposedDate,
      booking.proposedStartTime,
      booking.proposedEndTime,
      booking.id
    );

    const { success, lockKey } = await this.slotLockService.acquireSlotLock(
      booking.providerId,
      proposedDate,
      booking.proposedStartTime,
      300
    );
    if (!success) {
      throw new ConflictException("The proposed slot was just reserved. Suggest another time.");
    }

    let updated = false;
    try {
      const accepted = await this.prisma.$transaction(async (transaction) => {
        const result = await transaction.booking.updateMany({
          where: {
            id: booking.id,
            status: booking.status,
            rescheduleStatus: "PENDING",
            rescheduleProposedBy: booking.rescheduleProposedBy,
            appointmentDate: booking.appointmentDate,
            startTime: booking.startTime,
          },
          data: {
            appointmentDate: booking.proposedDate,
            startTime: booking.proposedStartTime,
            endTime: booking.proposedEndTime,
            lockKey: null,
            proposedDate: null,
            proposedStartTime: null,
            proposedEndTime: null,
            rescheduleProposedBy: null,
            rescheduleStatus: "ACCEPTED",
          },
        });
        if (result.count !== 1) {
          throw new ConflictException("Booking changed before this proposal could be accepted.");
        }
        await transaction.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: booking.status,
            toStatus: booking.status,
            changedBy: actorRole,
            note: `Accepted proposed appointment ${proposedDate} at ${booking.proposedStartTime}.`,
          },
        });
        return result;
      });
      updated = true;

      await this.slotLockService.releaseSlotLock(lockKey);
      if (booking.lockKey) {
        await this.slotLockService.releaseSlotLock(booking.lockKey);
      }
      if (booking.status === "SCHEDULED") {
        this.queueService.cancelAppointmentReminder(booking.id);
        this.queueService.scheduleAppointmentReminder(
          booking.id,
          booking.proposedDate,
          booking.proposedStartTime
        );
      }
      await this.notifyRescheduleParties(
        booking,
        "Reschedule Accepted",
        `The appointment is now scheduled for ${proposedDate} at ${booking.proposedStartTime}.`
      );
      return this.findOne(bookingId);
    } finally {
      if (!updated) await this.slotLockService.releaseSlotLock(lockKey);
    }
  }

  async declineRescheduleProposal(bookingId: string, actorId: string, actorRole: string) {
    const booking = await this.loadRescheduleBooking(bookingId);
    this.assertParticipant(booking, actorId, actorRole);
    if (
      booking.rescheduleStatus !== "PENDING" ||
      booking.rescheduleProposedBy === actorRole
    ) {
      throw new ConflictException("There is no reschedule proposal awaiting your response.");
    }

    await this.prisma.$transaction(async (transaction) => {
      const result = await transaction.booking.updateMany({
        where: {
          id: booking.id,
          rescheduleStatus: "PENDING",
          rescheduleProposedBy: booking.rescheduleProposedBy,
        },
        data: {
          proposedDate: null,
          proposedStartTime: null,
          proposedEndTime: null,
          rescheduleProposedBy: null,
          rescheduleStatus: "DECLINED",
        },
      });
      if (result.count !== 1) {
        throw new ConflictException("Booking changed before this proposal could be declined.");
      }
      await transaction.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: booking.status,
          changedBy: actorRole,
          note: "Reschedule proposal declined; original appointment retained.",
        },
      });
    });

    await this.notifyRescheduleParties(
      booking,
      "Reschedule Declined",
      "The reschedule suggestion was declined. The original appointment remains unchanged."
    );
    return this.findOne(bookingId);
  }

  private async getBookingChatParticipant(bookingId: string, actorId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: { id: true, customerId: true, providerId: true },
    });
    if (!booking) throw new NotFoundException("Booking not found.");
    if (booking.customerId !== actorId && booking.providerId !== actorId) {
      throw new ForbiddenException("Only booking participants can access this chat.");
    }
    return booking;
  }

  async getBookingMessages(bookingId: string, actorId: string) {
    await this.getBookingChatParticipant(bookingId, actorId);
    return this.prisma.bookingMessage.findMany({
      where: { bookingId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      include: { sender: { select: { id: true, fullName: true, role: true } } },
    });
  }

  async createBookingMessage(
    bookingId: string,
    actorId: string,
    dto: CreateBookingMessageDto
  ) {
    await this.getBookingChatParticipant(bookingId, actorId);
    const body = dto.body.trim();
    if (!body) throw new BadRequestException("Message cannot be empty.");
    return this.prisma.bookingMessage.create({
      data: { bookingId, senderId: actorId, body },
      include: { sender: { select: { id: true, fullName: true, role: true } } },
    });
  }

  /**
   * Manages job lifecycle status transitions:
   * SCHEDULED -> IN_PROGRESS -> COMPLETED (or CANCELLED)
   */
  async updateStatus(bookingId: string, dto: UpdateBookingStatusDto) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) throw new NotFoundException("Booking not found");

    // Validate state transitions
    const validTransitions: Record<string, string[]> = {
      PENDING_ACCEPTANCE: ["CANCELLED", "SCHEDULED"],
      MATCHING: ["CANCELLED"],
      NO_PROVIDERS_AVAILABLE: ["CANCELLED"],
      REJECTED: ["CANCELLED"],
      EXPIRED: ["CANCELLED"],
      SCHEDULED: ["IN_PROGRESS", "CANCELLED", "DISPUTED"],
      IN_PROGRESS: ["COMPLETED", "CANCELLED", "DISPUTED"],
      COMPLETED: ["DISPUTED"],
      DISPUTED: ["COMPLETED", "CANCELLED", "IN_PROGRESS"],
      CANCELLED: [],
    };

    const allowed = validTransitions[booking.status] || [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid status transition: cannot move booking from ${booking.status} to ${dto.status}`
      );
    }

    if (dto.status === "CANCELLED") {
      return this.bookingMatchingService.cancelBooking(
        bookingId,
        dto.reason,
        dto.changedBy || "PROVIDER"
      );
    }

    const updated = await this.prisma.booking.update({
      where: { id: bookingId },
      data: {
        status: dto.status,
        issueDescription: booking.issueDescription?.trim() || DEFAULT_ISSUE_DESCRIPTION,
        ...(dto.status === "DISPUTED" && { cancellationReason: dto.reason }),
        statusHistory: {
          create: {
            fromStatus: booking.status,
            toStatus: dto.status,
            changedBy: dto.changedBy || "PROVIDER",
            note: dto.reason || `Status updated to ${dto.status}`,
          },
        },
      },
      include: {
        statusHistory: true,
      },
    });

    // Send notifications based on transition
    if (dto.status === "IN_PROGRESS") {
      await this.notificationService.sendNotification({
        recipientId: booking.customerId,
        bookingId: booking.id,
        title: "Ustad Arrived & Job Started 🔧",
        body: `Ustad ne kaam shuru kar diya hai. Status: IN PROGRESS`,
        type: "JOB_IN_PROGRESS",
      });
    } else if (dto.status === "COMPLETED") {
      await this.notificationService.sendNotification({
        recipientId: booking.customerId,
        bookingId: booking.id,
        title: "Job Completed Successfully! 🎉",
        body: `Kaam mukammal ho gaya hai. Invoice check karein aur review dein.`,
        type: "JOB_COMPLETED",
      });
      if (booking.providerId) await this.notificationService.sendNotification({
        recipientId: booking.providerId,
        bookingId: booking.id,
        title: "Job Marked Completed 🎉",
        body: `Booking ${booking.bookingCode} status has been updated to COMPLETED.`,
        type: "JOB_COMPLETED",
      });
    } else if (dto.status === "DISPUTED") {
      await this.notificationService.sendNotification({
        recipientId: booking.customerId,
        bookingId: booking.id,
        title: "Dispute Opened ⚠️",
        body: `Dispute filed for ${booking.bookingCode}. Admin support is reviewing the issue.`,
        type: "DISPUTE_RAISED",
      });
      if (booking.providerId) await this.notificationService.sendNotification({
        recipientId: booking.providerId,
        bookingId: booking.id,
        title: "Dispute Opened ⚠️",
        body: `Dispute filed for ${booking.bookingCode}. Admin support is reviewing the issue.`,
        type: "DISPUTE_RAISED",
      });
    }

    return updated;
  }

  /**
   * Find bookings with filters
   */
  async findAll(customerId?: string, providerId?: string, status?: string) {
    const where: any = {};
    if (customerId) where.customerId = customerId;
    if (providerId) where.providerId = providerId;
    if (status) where.status = status;

    const findBookings = () => this.prisma.booking.findMany({
      where,
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            phone: true,
            customerProfile: {
              select: { address: true, sector: true, city: true },
            },
          },
        },
        provider: { select: { id: true, fullName: true, phone: true } },
        statusHistory: { orderBy: { createdAt: "desc" } },
        attempts: {
          include: { provider: { select: { id: true, fullName: true, phone: true } } },
          orderBy: { attemptNumber: "asc" },
        },
        reviews: {
          select: {
            id: true,
            direction: true,
            rating: true,
            comment: true,
            tags: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });
    const bookings = await findBookings().catch(async (error: unknown) => {
      if (!this.isIssueDescriptionNullConversionError(error)) throw error;
      await this.backfillNullIssueDescriptions();
      return findBookings();
    });
    return bookings.map(({ reviews, ...booking }) => {
      const customerReview =
        reviews.find((review) => review.direction === "CUSTOMER_TO_PROVIDER") ?? null;
      const providerReview =
        reviews.find((review) => review.direction === "PROVIDER_TO_CUSTOMER") ?? null;
      return { ...booking, customerReview, providerReview, review: customerReview };
    });
  }

  /**
   * Find single booking with complete details
   */
  async findOne(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        customer: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            customerProfile: true,
          },
        },
        provider: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            providerProfile: true,
          },
        },
        statusHistory: { orderBy: { createdAt: "asc" } },
        attempts: {
          include: { provider: { select: { id: true, fullName: true, phone: true } } },
          orderBy: { attemptNumber: "asc" },
        },
        notifications: { orderBy: { createdAt: "desc" } },
        reviews: {
          select: {
            id: true,
            direction: true,
            rating: true,
            comment: true,
            tags: true,
            createdAt: true,
            updatedAt: true,
          },
        },
      },
    });

    if (!booking) throw new NotFoundException("Booking not found");
    const { reviews, ...bookingDetails } = booking;
    const customerReview =
      reviews.find((review) => review.direction === "CUSTOMER_TO_PROVIDER") ?? null;
    const providerReview =
      reviews.find((review) => review.direction === "PROVIDER_TO_CUSTOMER") ?? null;
    return {
      ...bookingDetails,
      customerReview,
      providerReview,
      review: customerReview,
    };
  }
}
