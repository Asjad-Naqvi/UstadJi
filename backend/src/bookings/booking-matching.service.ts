import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { Cron, CronExpression } from "@nestjs/schedule";
import { Prisma } from "@prisma/client";
import { randomUUID } from "crypto";
import { CreateBookingDto } from "./dto/booking.dto";
import { PrismaService } from "../prisma/prisma.service";
import { ProvidersService, getCalendarDayOfWeek } from "../providers/providers.service";
import { SlotLockService } from "../redis/slot-lock.service";
import { NotificationService } from "../notifications/notification.service";
import { QueueService } from "../queue/queue.service";

const OFFER_TTL_MS = 30 * 60 * 1000;
const MATCHING_LEASE_MS = 2 * 60 * 1000;
const OUTBOX_LEASE_MS = 2 * 60 * 1000;
const ACTIVE_BOOKING_STATUSES = ["PENDING_ACCEPTANCE", "SCHEDULED", "IN_PROGRESS"];

interface ProviderCandidate {
  id: string;
  providerProfile: {
    hourlyRate: number;
    bookingPreference: string;
    bufferMinutes: number;
    workingHours: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      isWorkingDay: boolean;
    }>;
  };
}

interface BookingRequest {
  id: string;
  bookingCode: string;
  customerId: string;
  serviceCategory: string;
  appointmentDate: Date;
  startTime: string;
  endTime: string;
  estimatedPrice: number;
  requestedPrice: number | null;
  status: string;
}

interface OutboxEvent {
  eventKey: string;
  recipientId: string;
  bookingId: string;
  title: string;
  body: string;
  type: string;
}

class CandidateSlotUnavailableError extends Error {}

@Injectable()
export class BookingMatchingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BookingMatchingService.name);
  private readonly deadlineTimers = new Map<string, NodeJS.Timeout>();
  private recoveryInProgress = false;
  private outboxInProgress = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly providersService: ProvidersService,
    private readonly slotLockService: SlotLockService,
    private readonly notificationService: NotificationService,
    private readonly queueService: QueueService
  ) {}

  async onModuleInit() {
    await this.recoverPendingWork();
    await this.processNotificationOutbox();
  }

  onModuleDestroy() {
    for (const timer of this.deadlineTimers.values()) {
      clearTimeout(timer);
    }
    this.deadlineTimers.clear();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async recoverPendingWork() {
    if (this.recoveryInProgress) return;
    this.recoveryInProgress = true;

    try {
      const offeredAttempts = await this.prisma.bookingAttempt.findMany({
        where: { status: "OFFERED" },
        select: { id: true, acceptanceDeadline: true },
      });

      for (const attempt of offeredAttempts) {
        if (!attempt.acceptanceDeadline) {
          this.logger.error(`Offered attempt ${attempt.id} has no acceptance deadline`);
          continue;
        }

        if (attempt.acceptanceDeadline.getTime() <= Date.now()) {
          await this.expireAttempt(attempt.id);
        } else {
          this.scheduleDeadline(attempt.id, attempt.acceptanceDeadline);
        }
      }

      const matchingBookings = await this.prisma.booking.findMany({
        where: { matchingState: "MATCHING" },
        include: {
          attempts: {
            orderBy: { attemptNumber: "desc" },
            take: 1,
            select: { providerId: true, status: true, responseReason: true },
          },
        },
      });

      const reclaimBefore = Date.now() - MATCHING_LEASE_MS;
      for (const booking of matchingBookings) {
        if (!booking.matchingClaimedAt || booking.matchingClaimedAt.getTime() <= reclaimBefore) {
          const lastAttempt = booking.attempts[0];
          if (lastAttempt && ["REJECTED", "EXPIRED"].includes(lastAttempt.status)) {
            await this.requireCustomerAction(booking, lastAttempt);
          } else {
            await this.rematchBooking(booking.id);
          }
        }
      }
    } finally {
      this.recoveryInProgress = false;
    }
  }

  @Cron(CronExpression.EVERY_5_SECONDS)
  async processNotificationOutbox() {
    if (this.outboxInProgress) return;
    this.outboxInProgress = true;

    try {
      const now = new Date();
      const staleClaimBefore = new Date(now.getTime() - OUTBOX_LEASE_MS);
      const pending = await this.prisma.notificationOutbox.findMany({
        where: {
          OR: [
            { status: "PENDING", availableAt: { lte: now } },
            { status: "PROCESSING", claimedAt: { lte: staleClaimBefore } },
          ],
        },
        orderBy: { createdAt: "asc" },
        take: 50,
      });

      for (const event of pending) {
        const claimToken = randomUUID();
        const claimed = await this.prisma.notificationOutbox.updateMany({
          where: {
            id: event.id,
            OR: [
              { status: "PENDING", availableAt: { lte: now } },
              { status: "PROCESSING", claimedAt: { lte: staleClaimBefore } },
            ],
          },
          data: {
            status: "PROCESSING",
            claimToken,
            claimedAt: now,
            attempts: { increment: 1 },
          },
        });
        if (claimed.count !== 1) continue;

        try {
          await this.notificationService.sendNotification({
            recipientId: event.recipientId,
            bookingId: event.bookingId || undefined,
            title: event.title,
            body: event.body,
            type: event.type,
            eventKey: event.eventKey,
          });
          await this.prisma.notificationOutbox.updateMany({
            where: { id: event.id, status: "PROCESSING", claimToken },
            data: {
              status: "SENT",
              deliveredAt: new Date(),
              claimedAt: null,
              claimToken: null,
              lastError: null,
            },
          });
        } catch (error) {
          const attempts = event.attempts + 1;
          const retryDelayMs = Math.min(60_000 * 2 ** Math.min(attempts, 6), 60 * 60 * 1000);
          const message = error instanceof Error ? error.message : String(error);
          await this.prisma.notificationOutbox.updateMany({
            where: { id: event.id, status: "PROCESSING", claimToken },
            data: {
              status: "PENDING",
              availableAt: new Date(Date.now() + retryDelayMs),
              claimedAt: null,
              claimToken: null,
              lastError: message,
            },
          });
          this.logger.error(`Notification outbox event ${event.eventKey} failed: ${message}`);
        }
      }
    } finally {
      this.outboxInProgress = false;
    }
  }

  async createBooking(dto: CreateBookingDto) {
    if (!dto.customerId) {
      throw new BadRequestException("Customer identity is required");
    }
    const diagnosisInspection = dto.diagnosisInspection === true;
    const issueDescription = dto.issueDescription?.trim() || null;
    if (!diagnosisInspection && !issueDescription) {
      throw new BadRequestException(
        "Select Diagnosis / Inspection or describe the service you need."
      );
    }
    if (dto.originalBookingId && !dto.providerId) {
      throw new BadRequestException("A provider must be selected for an alternative booking.");
    }

    if (dto.originalBookingId) {
      const originalBooking = await this.prisma.booking.findUnique({
        where: { id: dto.originalBookingId },
        include: { attempts: { select: { providerId: true } } },
      });
      if (!originalBooking) throw new NotFoundException("Original booking not found");
      if (originalBooking.customerId !== dto.customerId) {
        throw new ForbiddenException("This booking does not belong to your account.");
      }
      if (
        !["REJECTED", "EXPIRED"].includes(originalBooking.status) ||
        originalBooking.matchingState !== "CUSTOMER_ACTION_REQUIRED"
      ) {
        throw new BadRequestException("The original booking is not awaiting customer action.");
      }
      if (originalBooking.attempts.some((attempt) => attempt.providerId === dto.providerId)) {
        throw new ConflictException("This provider has already been attempted for the original booking.");
      }
    }

    const appointmentDate = new Date(dto.appointmentDate);
    const dateKey = appointmentDate.toISOString().slice(0, 10);
    let preferredCandidate: ProviderCandidate | undefined;

    if (dto.providerId) {
      preferredCandidate = await this.loadProvider(dto.providerId);
      if (!preferredCandidate) throw new NotFoundException("Provider not found");
      const rankedCandidates = await this.getRankedCandidateIds({
        customerId: dto.customerId,
        serviceCategory: dto.serviceCategory,
        appointmentDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
      });
      if (!rankedCandidates.includes(dto.providerId)) {
        throw new ConflictException(dto.originalBookingId
          ? "Selected provider is no longer eligible or available. Choose another provider."
          : "Selected provider is not eligible for this booking request.");
      }
      if (!(await this.isCandidateAvailable(preferredCandidate, dateKey, dto.startTime, dto.endTime))) {
        throw new ConflictException(dto.originalBookingId
          ? "Selected provider is no longer available for this slot. Choose another provider."
          : "This provider slot is not available. Refresh availability.");
      }
    }

    if (preferredCandidate && await this.slotLockService.isSlotLocked(
      preferredCandidate.id,
      dateKey,
      dto.startTime
    )) {
      throw new ConflictException(dto.originalBookingId
        ? "Selected provider's slot is being booked. Choose another provider."
        : "This slot is being booked. Refresh availability.");
    }

    const bookingCode = `BK-${Math.floor(1000 + Math.random() * 9000)}`;
    const booking = await this.prisma.booking.create({
      data: {
        bookingCode,
        customerId: dto.customerId,
        providerId: null,
        serviceCategory: dto.serviceCategory,
        issueDescription,
        diagnosisInspection,
        appointmentDate,
        startTime: dto.startTime,
        endTime: dto.endTime,
        estimatedPrice: dto.estimatedPrice ?? 800,
        requestedPrice: dto.estimatedPrice ?? null,
        status: "MATCHING",
        matchingState: "MATCHING",
        acceptanceDeadline: null,
        statusHistory: {
          create: {
            fromStatus: null,
            toStatus: "MATCHING",
            changedBy: "CUSTOMER",
            note: "Booking request created and provider matching started.",
          },
        },
      },
    });

    await this.rematchBooking(
      booking.id,
      preferredCandidate?.id,
      Boolean(dto.originalBookingId)
    );
    return this.getBooking(booking.id);
  }

  async acceptBooking(bookingId: string, providerId: string) {
    const attempt = await this.getCurrentOffer(bookingId, providerId);
    if (!attempt) throw new BadRequestException("No active offer exists for this provider");

    const now = new Date();
    if (!attempt.acceptanceDeadline || attempt.acceptanceDeadline.getTime() <= now.getTime()) {
      await this.expireAttempt(attempt.id);
      throw new BadRequestException("Booking acceptance deadline has passed");
    }

    const accepted = await this.prisma.$transaction(async (tx) => {
      const attemptResult = await tx.bookingAttempt.updateMany({
        where: {
          id: attempt.id,
          status: "OFFERED",
          acceptanceDeadline: { gt: now },
        },
        data: { status: "ACCEPTED", respondedAt: now },
      });
      if (attemptResult.count !== 1) {
        throw new ConflictException("Booking offer is no longer active");
      }

      const bookingResult = await tx.booking.updateMany({
        where: {
          id: bookingId,
          providerId,
          status: "PENDING_ACCEPTANCE",
          matchingState: "ACTIVE",
          acceptanceDeadline: { gt: now },
        },
        data: { status: "SCHEDULED" },
      });
      if (bookingResult.count !== 1) {
        throw new ConflictException("Booking offer is no longer active");
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: "PENDING_ACCEPTANCE",
          toStatus: "SCHEDULED",
          changedBy: "PROVIDER",
          note: "Booking accepted by provider within the 30-minute response window.",
        },
      });
      await this.enqueue(tx, [{
        eventKey: `${attempt.id}:accepted:${attempt.booking.customerId}`,
        recipientId: attempt.booking.customerId,
        bookingId,
        title: "Booking Accepted! 🛠️",
        body: `Ustad ne aapka booking request accept kar liya hai! Appointment: ${attempt.booking.startTime}`,
        type: "BOOKING_CONFIRMED",
      }]);

      return tx.booking.update({
        where: { id: bookingId },
        data: { matchingState: "ACTIVE", matchingClaimToken: null, matchingClaimedAt: null },
        include: { customer: true, provider: true, statusHistory: true },
      });
    });

    this.cancelDeadline(attempt.id);
    this.queueService.scheduleAppointmentReminder(
      bookingId,
      attempt.booking.appointmentDate,
      attempt.booking.startTime
    );
    return accepted;
  }

  async rejectBooking(bookingId: string, providerId: string, reason?: string) {
    const attempt = await this.getCurrentOffer(bookingId, providerId);
    if (!attempt) throw new BadRequestException("No active offer exists for this provider");

    const now = new Date();
    if (!attempt.acceptanceDeadline || attempt.acceptanceDeadline.getTime() <= now.getTime()) {
      await this.expireAttempt(attempt.id);
      throw new BadRequestException("Booking acceptance deadline has passed");
    }

    const rejected = await this.prisma.$transaction(async (tx) => {
      const attemptResult = await tx.bookingAttempt.updateMany({
        where: {
          id: attempt.id,
          status: "OFFERED",
          acceptanceDeadline: { gt: now },
        },
        data: {
          status: "REJECTED",
          respondedAt: now,
          responseReason: reason || "Provider was unavailable at this time slot",
        },
      });
      if (attemptResult.count !== 1) {
        throw new ConflictException("Booking offer is no longer active");
      }

      const bookingResult = await tx.booking.updateMany({
        where: {
          id: bookingId,
          providerId,
          status: "PENDING_ACCEPTANCE",
          matchingState: "ACTIVE",
          acceptanceDeadline: { gt: now },
        },
        data: {
          status: "REJECTED",
          matchingState: "CUSTOMER_ACTION_REQUIRED",
          acceptanceDeadline: null,
          lockKey: null,
          matchingClaimToken: null,
          matchingClaimedAt: null,
        },
      });
      if (bookingResult.count !== 1) {
        throw new ConflictException("Booking offer is no longer active");
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: "PENDING_ACCEPTANCE",
          toStatus: "REJECTED",
          changedBy: "PROVIDER",
          note: reason || "Provider declined; customer action is required.",
        },
      });
      await this.enqueue(tx, [{
        eventKey: `${attempt.id}:rejected:${attempt.booking.customerId}`,
        recipientId: attempt.booking.customerId,
        bookingId,
        title: "Provider Declined",
        body: "The provider declined this request. Choose what to do next; no other provider was contacted.",
        type: "REQUEST_REJECTED",
      }]);
      return true;
    });

    if (rejected) {
      this.cancelDeadline(attempt.id);
      if (attempt.booking.lockKey) {
        await this.slotLockService.releaseSlotLock(attempt.booking.lockKey);
      }
    }
    return this.getBooking(bookingId);
  }

  async expireAttempt(attemptId: string) {
    const now = new Date();
    const attempt = await this.prisma.bookingAttempt.findUnique({
      where: { id: attemptId },
      include: { booking: true },
    });
    if (!attempt || attempt.status !== "OFFERED") return false;
    if (!attempt.acceptanceDeadline) {
      this.logger.error(`Offered attempt ${attempt.id} has no acceptance deadline`);
      return false;
    }
    if (attempt.acceptanceDeadline.getTime() > now.getTime()) {
      this.scheduleDeadline(attempt.id, attempt.acceptanceDeadline);
      return false;
    }

    const expired = await this.prisma.$transaction(async (tx) => {
      const attemptResult = await tx.bookingAttempt.updateMany({
        where: {
          id: attemptId,
          status: "OFFERED",
          acceptanceDeadline: { lte: now },
        },
        data: { status: "EXPIRED", respondedAt: now },
      });
      if (attemptResult.count !== 1) return false;

      const bookingResult = await tx.booking.updateMany({
        where: {
          id: attempt.bookingId,
          providerId: attempt.providerId,
          status: "PENDING_ACCEPTANCE",
          matchingState: "ACTIVE",
          acceptanceDeadline: { lte: now },
        },
        data: {
          status: "EXPIRED",
          matchingState: "CUSTOMER_ACTION_REQUIRED",
          acceptanceDeadline: null,
          lockKey: null,
          matchingClaimToken: null,
          matchingClaimedAt: null,
        },
      });
      if (bookingResult.count !== 1) {
        throw new ConflictException("Expired attempt is no longer the current offer");
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: attempt.bookingId,
          fromStatus: "PENDING_ACCEPTANCE",
          toStatus: "EXPIRED",
          changedBy: "SYSTEM",
          note: "Provider did not respond within 30 minutes; customer action is required.",
        },
      });
      await this.enqueue(tx, [
        {
          eventKey: `${attempt.id}:expired:customer`,
          recipientId: attempt.booking.customerId,
          bookingId: attempt.bookingId,
          title: "Booking Request Expired",
          body: "The provider did not respond within 30 minutes. Choose what to do next; no other provider was contacted.",
          type: "REQUEST_EXPIRED",
        },
        {
          eventKey: `${attempt.id}:expired:provider`,
          recipientId: attempt.providerId,
          bookingId: attempt.bookingId,
          title: "Missed Booking Request",
          body: `Booking ${attempt.booking.bookingCode} expired because it was not accepted within 30 minutes.`,
          type: "REQUEST_EXPIRED",
        },
      ]);
      return true;
    });

    this.cancelDeadline(attemptId);
    if (!expired) return false;

    if (attempt.booking.lockKey) {
      await this.slotLockService.releaseSlotLock(attempt.booking.lockKey);
    }
    return true;
  }

  private async requireCustomerAction(
    booking: {
      id: string;
      customerId: string;
      matchingClaimToken: string | null;
      lockKey: string | null;
    },
    attempt: {
      providerId: string;
      status: string;
      responseReason: string | null;
    }
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.booking.updateMany({
        where: {
          id: booking.id,
          status: "MATCHING",
          matchingState: "MATCHING",
          matchingClaimToken: booking.matchingClaimToken ?? null,
        },
        data: {
          status: attempt.status,
          matchingState: "CUSTOMER_ACTION_REQUIRED",
          providerId: attempt.providerId,
          acceptanceDeadline: null,
          lockKey: null,
          matchingClaimToken: null,
          matchingClaimedAt: null,
        },
      });
      if (result.count !== 1) return false;

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: "MATCHING",
          toStatus: attempt.status,
          changedBy: attempt.status === "REJECTED" ? "PROVIDER" : "SYSTEM",
          note: attempt.responseReason ||
            (attempt.status === "REJECTED"
              ? "Provider declined; customer action is required."
              : "Provider did not respond within 30 minutes; customer action is required."),
        },
      });
      await tx.notificationOutbox.createMany({
        data: [{
          eventKey: `${attempt.status.toLowerCase()}:${booking.id}:${attempt.providerId}:customer-action`,
          recipientId: booking.customerId,
          bookingId: booking.id,
          title: attempt.status === "REJECTED" ? "Provider Declined" : "Booking Request Expired",
          body: attempt.status === "REJECTED"
            ? "The provider declined this request. Choose what to do next; no other provider was contacted."
            : "The provider did not respond within 30 minutes. Choose what to do next; no other provider was contacted.",
          type: attempt.status === "REJECTED" ? "REQUEST_REJECTED" : "REQUEST_EXPIRED",
        }],
        skipDuplicates: true,
      });
      return true;
    });

    if (updated && booking.lockKey) {
      await this.slotLockService.releaseSlotLock(booking.lockKey);
    }
    return updated;
  }

  async cancelBooking(bookingId: string, reason?: string, changedBy = "CUSTOMER") {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { attempts: { where: { status: "OFFERED" }, take: 1 } },
    });
    if (!booking) throw new NotFoundException("Booking not found");
    const cancellableStatuses: Record<string, string[]> = {
      MATCHING: ["CANCELLED"],
      PENDING_ACCEPTANCE: ["CANCELLED"],
      SCHEDULED: ["CANCELLED"],
      IN_PROGRESS: ["CANCELLED"],
      DISPUTED: ["CANCELLED"],
      NO_PROVIDERS_AVAILABLE: ["CANCELLED"],
      REJECTED: ["CANCELLED"],
      EXPIRED: ["CANCELLED"],
    };
    if (!cancellableStatuses[booking.status]?.includes("CANCELLED")) {
      throw new BadRequestException(`Cannot cancel a ${booking.status} booking`);
    }

    const attempt = booking.attempts[0];
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.booking.updateMany({
        where: {
          id: bookingId,
          status: booking.status,
          matchingState: booking.matchingState,
        },
        data: {
          status: "CANCELLED",
          matchingState: "EXHAUSTED",
          matchingClaimToken: null,
          matchingClaimedAt: null,
          cancellationReason: reason,
        },
      });
      if (result.count !== 1) throw new ConflictException("Booking changed while cancelling");

      if (attempt) {
        const attemptResult = await tx.bookingAttempt.updateMany({
          where: { id: attempt.id, status: "OFFERED" },
          data: { status: "CANCELLED", respondedAt: new Date(), responseReason: reason },
        });
        if (attemptResult.count !== 1) throw new ConflictException("Booking offer is no longer active");
      }

      await tx.bookingStatusHistory.create({
        data: {
          bookingId,
          fromStatus: booking.status,
          toStatus: "CANCELLED",
          changedBy,
          note: reason || "Booking cancelled.",
        },
      });
    });

    if (attempt) this.cancelDeadline(attempt.id);
    if (booking.lockKey) await this.slotLockService.releaseSlotLock(booking.lockKey);
    this.queueService.cancelAppointmentReminder(bookingId);
    return this.getBooking(bookingId);
  }

  async rematchBooking(
    bookingId: string,
    preferredProviderId?: string,
    requirePreferredProvider = false
  ) {
    const now = new Date();
    const claimToken = randomUUID();
    const claim = await this.prisma.booking.updateMany({
      where: {
        id: bookingId,
        matchingState: "MATCHING",
        OR: [
          { matchingClaimToken: null },
          { matchingClaimedAt: { lte: new Date(now.getTime() - MATCHING_LEASE_MS) } },
        ],
      },
      data: { matchingClaimToken: claimToken, matchingClaimedAt: now },
    });
    if (claim.count !== 1) {
      const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
      if (!booking) throw new NotFoundException("Booking not found");
      return booking;
    }

    try {
      const booking = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        include: { attempts: { select: { providerId: true } } },
      });
      if (!booking || booking.matchingState !== "MATCHING" || booking.matchingClaimToken !== claimToken) {
        return booking;
      }

      const attemptedProviders = new Set(booking.attempts.map((attempt) => attempt.providerId));
      const candidates = await this.getRankedCandidates(booking);
      const candidateIds = candidates.map((candidate) => candidate.id);
      const orderedIds = requirePreferredProvider
        ? preferredProviderId && candidateIds.includes(preferredProviderId)
          ? [preferredProviderId]
          : []
        : preferredProviderId && candidateIds.includes(preferredProviderId)
          ? [preferredProviderId, ...candidateIds.filter((id) => id !== preferredProviderId)]
          : candidateIds;

      for (const providerId of orderedIds) {
        if (attemptedProviders.has(providerId)) continue;
        const candidate = await this.loadProvider(providerId);
        if (!candidate) continue;
        const offered = await this.offerToProvider(booking, candidate, claimToken);
        if (offered) return this.getBooking(bookingId);

        const latest = await this.prisma.booking.findUnique({ where: { id: bookingId } });
        if (!latest || latest.matchingState !== "MATCHING" || latest.matchingClaimToken !== claimToken) {
          return latest;
        }
      }

      await this.markExhausted(booking, claimToken, requirePreferredProvider);
      if (requirePreferredProvider) {
        throw new ConflictException("Selected provider is no longer available. Choose another provider.");
      }
      return this.getBooking(bookingId);
    } catch (error) {
      await this.prisma.booking.updateMany({
        where: { id: bookingId, matchingState: "MATCHING", matchingClaimToken: claimToken },
        data: { matchingClaimToken: null, matchingClaimedAt: null },
      });
      throw error;
    }
  }

  private async offerToProvider(
    booking: BookingRequest,
    candidate: ProviderCandidate,
    claimToken: string
  ): Promise<boolean> {
    const dateKey = booking.appointmentDate.toISOString().slice(0, 10);
    if (!(await this.isCandidateAvailable(candidate, dateKey, booking.startTime, booking.endTime))) {
      return false;
    }

    const lock = await this.slotLockService.acquireSlotLock(
      candidate.id,
      dateKey,
      booking.startTime,
      300
    );
    if (!lock.success) return false;
    let lockReleased = false;
    const releaseLock = async () => {
      if (lockReleased) return;
      lockReleased = true;
      await this.slotLockService.releaseSlotLock(lock.lockKey);
    };

    try {
      if (await this.hasActiveBookingConflict(booking, candidate)) {
        await releaseLock();
        return false;
      }

      const isAutoConfirm = candidate.providerProfile.bookingPreference === "AUTO_CONFIRM";
      const offeredAt = new Date();
      const deadline = isAutoConfirm ? null : new Date(offeredAt.getTime() + OFFER_TTL_MS);
      const targetStatus = isAutoConfirm ? "SCHEDULED" : "PENDING_ACCEPTANCE";

      const attemptId = await this.prisma.$transaction(async (tx) => {
        if (await this.hasActiveBookingConflict(booking, candidate, tx)) {
          throw new CandidateSlotUnavailableError();
        }

        const current = await tx.booking.findUnique({ where: { id: booking.id } });
        if (
          !current ||
          current.matchingState !== "MATCHING" ||
          current.matchingClaimToken !== claimToken
        ) {
          throw new ConflictException("Matching claim is no longer active");
        }

        const attemptNumber = await tx.bookingAttempt.count({ where: { bookingId: booking.id } }) + 1;
        const attempt = await tx.bookingAttempt.create({
          data: {
            bookingId: booking.id,
            providerId: candidate.id,
            attemptNumber,
            status: isAutoConfirm ? "AUTO_CONFIRMED" : "OFFERED",
            offeredAt,
            acceptanceDeadline: deadline,
            respondedAt: isAutoConfirm ? offeredAt : null,
          },
        });

        const update = await tx.booking.updateMany({
          where: {
            id: booking.id,
            matchingState: "MATCHING",
            matchingClaimToken: claimToken,
          },
          data: {
            providerId: candidate.id,
            status: targetStatus,
            matchingState: "ACTIVE",
            matchingClaimToken: null,
            matchingClaimedAt: null,
            estimatedPrice:
              booking.requestedPrice && booking.requestedPrice > 0
                ? booking.requestedPrice
                : candidate.providerProfile.hourlyRate,
            acceptanceDeadline: deadline,
            lockKey: null,
          },
        });
        if (update.count !== 1) throw new ConflictException("Matching claim is no longer active");

        await tx.bookingStatusHistory.create({
          data: {
            bookingId: booking.id,
            fromStatus: current.status,
            toStatus: targetStatus,
            changedBy: isAutoConfirm ? "SYSTEM" : "CUSTOMER",
            note: isAutoConfirm
              ? `Provider ${candidate.id} auto-confirmed booking attempt ${attemptNumber}.`
              : `Provider ${candidate.id} was offered booking attempt ${attemptNumber}; 30-minute acceptance window started.`,
          },
        });

        const events: OutboxEvent[] = isAutoConfirm
          ? [
              {
                eventKey: `${attempt.id}:confirmed:customer`,
                recipientId: booking.customerId,
                bookingId: booking.id,
                title: "Booking Confirmed! 🎉",
                body: `Aapka booking ${booking.bookingCode} for ${booking.serviceCategory} confirm ho gaya hai!`,
                type: "BOOKING_CONFIRMED",
              },
              {
                eventKey: `${attempt.id}:confirmed:provider`,
                recipientId: candidate.id,
                bookingId: booking.id,
                title: "New Confirmed Job Scheduled",
                body: `New booking ${booking.bookingCode} scheduled for ${booking.appointmentDate.toISOString().slice(0, 10)} at ${booking.startTime}.`,
                type: "BOOKING_CONFIRMED",
              },
            ]
          : [
              {
                eventKey: `${attempt.id}:offered:provider`,
                recipientId: candidate.id,
                bookingId: booking.id,
                title: "New Booking Request! ⚡",
                body: `Naya booking request aaya hai (${booking.serviceCategory}). Aapke paas accept karne ke liye 30 minutes hain!`,
                type: "NEW_BOOKING_REQUEST",
              },
              {
                eventKey: `${attempt.id}:offered:customer`,
                recipientId: booking.customerId,
                bookingId: booking.id,
                title: "Booking Request Sent",
                body: "A provider has received your request and has 30 minutes to respond.",
                type: "NEW_BOOKING_REQUEST",
              },
            ];
        await this.enqueue(tx, events);
        return attempt.id;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      if (deadline) this.scheduleDeadline(attemptId, deadline);
      else {
        this.queueService.scheduleAppointmentReminder(
          booking.id,
          booking.appointmentDate,
          booking.startTime
        );
      }
      await releaseLock();
      return true;
    } catch (error) {
      await releaseLock();
      if (
        error instanceof CandidateSlotUnavailableError ||
        this.isAttemptUniqueViolation(error) ||
        this.isSerializationConflict(error)
      ) {
        return false;
      }
      throw error;
    }
  }

  private async markExhausted(
    booking: BookingRequest,
    claimToken: string,
    selectedProviderUnavailable = false
  ) {
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.booking.updateMany({
        where: {
          id: booking.id,
          matchingState: "MATCHING",
          matchingClaimToken: claimToken,
        },
        data: {
          status: "NO_PROVIDERS_AVAILABLE",
          matchingState: "EXHAUSTED",
          providerId: null,
          acceptanceDeadline: null,
          matchingClaimToken: null,
          matchingClaimedAt: null,
        },
      });
      if (result.count !== 1) return;

      await tx.bookingStatusHistory.create({
        data: {
          bookingId: booking.id,
          fromStatus: booking.status,
          toStatus: "NO_PROVIDERS_AVAILABLE",
          changedBy: "SYSTEM",
          note: selectedProviderUnavailable
            ? "The customer-selected provider became unavailable before an offer could be made."
            : "No eligible providers remain for this booking request.",
        },
      });
      await this.enqueue(tx, [{
        eventKey: selectedProviderUnavailable
          ? `${booking.id}:selected-provider-unavailable`
          : `${booking.id}:providers-exhausted`,
        recipientId: booking.customerId,
        bookingId: booking.id,
        title: selectedProviderUnavailable ? "Selected Provider Unavailable" : "No Providers Available",
        body: selectedProviderUnavailable
          ? "The selected provider is no longer available for this slot. Please choose another provider."
          : "No eligible providers are currently available for this request. Please try another time or service.",
        type: selectedProviderUnavailable ? "SELECTED_PROVIDER_UNAVAILABLE" : "NO_PROVIDERS_AVAILABLE",
      }]);
    });
  }

  private async getRankedCandidateIds(
    booking: Pick<
      BookingRequest,
      "customerId" | "serviceCategory" | "appointmentDate" | "startTime" | "endTime"
    >
  ): Promise<string[]> {
    const candidates = await this.getRankedCandidates(booking);
    return candidates.map((candidate) => candidate.id);
  }

  async getAlternativeProviders(bookingId: string, customerId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { attempts: { select: { providerId: true } } },
    });
    if (!booking) throw new NotFoundException("Booking not found");
    if (booking.customerId !== customerId) {
      throw new ForbiddenException("This booking does not belong to your account.");
    }
    if (
      !["REJECTED", "EXPIRED"].includes(booking.status) ||
      booking.matchingState !== "CUSTOMER_ACTION_REQUIRED"
    ) {
      throw new BadRequestException("Alternative providers are only available after a rejected or expired booking.");
    }

    const attemptedProviderIds = new Set(booking.attempts.map((attempt) => attempt.providerId));
    const candidates = await this.getRankedCandidates(booking);
    const providers = candidates
      .filter((candidate) => !attemptedProviderIds.has(candidate.id) && candidate.providerProfile)
      .map((candidate) => {
        const profile = candidate.providerProfile!;
        return {
          id: candidate.id,
          fullName: candidate.fullName,
          providerProfile: {
            trade: profile.trade,
            experienceYears: profile.experienceYears,
            hourlyRate: profile.hourlyRate,
            rating: candidate.reviewSummary?.averageRating ?? profile.rating,
            reviewCount: candidate.reviewSummary?.reviewCount ?? profile.reviewCount,
            isAvailable: profile.isAvailable,
          },
          availableForRequestedSlot: true,
          matching: candidate.matching,
        };
      });

    return { bookingId: booking.id, providers };
  }

  private async getRankedCandidates(
    booking: Pick<
      BookingRequest,
      "customerId" | "serviceCategory" | "appointmentDate" | "startTime" | "endTime"
    >
  ) {
    const customer = await this.prisma.user.findUnique({
      where: { id: booking.customerId },
      select: { customerProfile: { select: { sector: true } } },
    });
    const candidates = await this.providersService.findAll({
      trade: booking.serviceCategory,
      sector: customer?.customerProfile?.sector || undefined,
      date: booking.appointmentDate.toISOString().slice(0, 10),
      startTime: booking.startTime,
      endTime: booking.endTime,
    });
    return candidates;
  }

  private async loadProvider(providerId: string): Promise<ProviderCandidate | undefined> {
    const provider = await this.prisma.user.findUnique({
      where: { id: providerId },
      include: { providerProfile: { include: { workingHours: true } } },
    });
    if (!provider || provider.role !== "PROVIDER" || !provider.providerProfile) return undefined;
    return {
      id: provider.id,
      providerProfile: {
        hourlyRate: provider.providerProfile.hourlyRate,
        bookingPreference: provider.providerProfile.bookingPreference,
        bufferMinutes: provider.providerProfile.bufferMinutes,
        workingHours: provider.providerProfile.workingHours,
      },
    };
  }

  private async isCandidateAvailable(
    candidate: ProviderCandidate,
    date: string,
    startTime: string,
    endTime: string
  ) {
    const dayOfWeek = getCalendarDayOfWeek(date);
    const workingDay = candidate.providerProfile.workingHours.find(
      (hours) => hours.dayOfWeek === dayOfWeek
    );
    if (!workingDay || !workingDay.isWorkingDay) return false;

    const start = this.toMinutes(startTime);
    const end = this.toMinutes(endTime);
    if (start >= end || start < this.toMinutes(workingDay.startTime) || end > this.toMinutes(workingDay.endTime)) {
      return false;
    }

    return !(await this.hasActiveBookingConflict(
      { appointmentDate: new Date(`${date}T00:00:00.000Z`), startTime, endTime },
      candidate
    ));
  }

  private async hasActiveBookingConflict(
    booking: { appointmentDate: Date; startTime: string; endTime: string },
    candidate: ProviderCandidate,
    client: Pick<Prisma.TransactionClient, "booking"> = this.prisma
  ) {
    const dayStart = new Date(booking.appointmentDate);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(booking.appointmentDate);
    dayEnd.setHours(23, 59, 59, 999);
    const activeBookings = await client.booking.findMany({
      where: {
        providerId: candidate.id,
        appointmentDate: { gte: dayStart, lte: dayEnd },
        status: { in: ACTIVE_BOOKING_STATUSES },
      },
      select: { startTime: true, endTime: true },
    });

    const requestStart = this.toMinutes(booking.startTime);
    const requestEnd = this.toMinutes(booking.endTime);
    const buffer = candidate.providerProfile.bufferMinutes ?? 30;
    return activeBookings.some((existing) => {
      const existingStart = this.toMinutes(existing.startTime) - buffer;
      const existingEnd = this.toMinutes(existing.endTime) + buffer;
      return requestStart < existingEnd && requestEnd > existingStart;
    });
  }

  private toMinutes(time: string) {
    const [hours, minutes] = time.split(":").map(Number);
    return hours * 60 + minutes;
  }

  private async getCurrentOffer(bookingId: string, providerId: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId } });
    if (!booking) throw new NotFoundException("Booking not found");
    if (booking.providerId !== providerId) throw new BadRequestException("Unauthorized provider");
    if (booking.status !== "PENDING_ACCEPTANCE" || booking.matchingState !== "ACTIVE") {
      throw new BadRequestException(`Cannot respond to booking with current status: ${booking.status}`);
    }

    const attempt = await this.prisma.bookingAttempt.findFirst({
      where: {
        bookingId,
        providerId,
        status: "OFFERED",
      },
    });
    if (!attempt) throw new BadRequestException("No active offer exists for this provider");
    return { ...attempt, booking };
  }

  private scheduleDeadline(attemptId: string, deadline: Date) {
    this.cancelDeadline(attemptId);
    const delayMs = Math.max(0, deadline.getTime() - Date.now());
    const timer = setTimeout(() => {
      this.deadlineTimers.delete(attemptId);
      void this.expireAttempt(attemptId).catch((error) => {
        this.logger.error(
          `Could not expire booking attempt ${attemptId}: ${error instanceof Error ? error.message : String(error)}`
        );
      });
    }, delayMs);
    this.deadlineTimers.set(attemptId, timer);
  }

  private cancelDeadline(attemptId: string) {
    const timer = this.deadlineTimers.get(attemptId);
    if (timer) clearTimeout(timer);
    this.deadlineTimers.delete(attemptId);
  }

  private async getBooking(bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        provider: { select: { id: true, fullName: true, phone: true } },
        statusHistory: { orderBy: { createdAt: "asc" } },
        attempts: {
          include: { provider: { select: { id: true, fullName: true, phone: true } } },
          orderBy: { attemptNumber: "asc" },
        },
      },
    });
    if (!booking) throw new NotFoundException("Booking not found");
    return booking;
  }

  private async enqueue(tx: Prisma.TransactionClient, events: OutboxEvent[]) {
    if (events.length === 0) return;
    await tx.notificationOutbox.createMany({ data: events });
  }

  private isAttemptUniqueViolation(error: unknown) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") {
      return false;
    }
    const target = error.meta?.target;
    return (
      target === "BookingAttempt_bookingId_providerId_key" ||
      (Array.isArray(target) && target.includes("bookingId") && target.includes("providerId"))
    );
  }

  private isSerializationConflict(error: unknown) {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034";
  }
}
