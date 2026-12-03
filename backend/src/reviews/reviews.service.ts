import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { isUUID } from "class-validator";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateReviewDto,
  CUSTOMER_TO_PROVIDER_TAGS,
  PROVIDER_TO_CUSTOMER_TAGS,
} from "./dto/create-review.dto";
import {
  getCustomerReviewSummaries,
  getReviewSummaries,
  safeReviewerName,
} from "./review-summary";

type ReviewActor = { id: string; role: string };

@Injectable()
export class ReviewsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(actor: ReviewActor, dto: CreateReviewDto) {
    if (actor.role !== "CUSTOMER" && actor.role !== "PROVIDER") {
      throw new ForbiddenException("Only customers and providers can submit reviews");
    }

    const direction =
      actor.role === "CUSTOMER" ? "CUSTOMER_TO_PROVIDER" : "PROVIDER_TO_CUSTOMER";
    const tags = (dto.tags ?? []).map((tag) => tag.trim().toLowerCase());

    try {
      return await this.prisma.$transaction(async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { id: dto.bookingId },
          select: {
            id: true,
            customerId: true,
            providerId: true,
            status: true,
            customer: {
              select: {
                fullName: true,
                customerProfile: { select: { id: true } },
              },
            },
            provider: {
              select: {
                fullName: true,
                providerProfile: { select: { id: true } },
              },
            },
          },
        });

        if (!booking) throw new NotFoundException("Booking not found");
        if (
          (direction === "CUSTOMER_TO_PROVIDER" && booking.customerId !== actor.id) ||
          (direction === "PROVIDER_TO_CUSTOMER" && booking.providerId !== actor.id)
        ) {
          throw new ForbiddenException("This booking does not belong to your account");
        }
        if (booking.status !== "COMPLETED") {
          throw new ConflictException("Only completed bookings can be reviewed");
        }
        const allowedTags: readonly string[] =
          direction === "CUSTOMER_TO_PROVIDER"
            ? CUSTOMER_TO_PROVIDER_TAGS
            : PROVIDER_TO_CUSTOMER_TAGS;
        const invalidTag = tags.find((tag) => !allowedTags.includes(tag));
        if (invalidTag) {
          throw new BadRequestException(
            `Tag "${invalidTag}" is not valid for ${direction} reviews`
          );
        }
        const providerProfile = booking.provider.providerProfile;
        if (!providerProfile) {
          throw new NotFoundException("Provider profile not found");
        }
        const customerProfile = booking.customer.customerProfile;
        if (direction === "PROVIDER_TO_CUSTOMER" && !customerProfile) {
          throw new NotFoundException("Customer profile not found");
        }
        if (
          await tx.review.findUnique({
            where: { bookingId_direction: { bookingId: booking.id, direction } },
            select: { id: true },
          })
        ) {
          throw new ConflictException("This booking has already been reviewed in this direction");
        }

        const review = await tx.review.create({
          data: {
            bookingId: booking.id,
            direction,
            customerId: booking.customerId,
            providerProfileId: providerProfile.id,
            rating: dto.rating,
            comment: dto.comment?.trim() || null,
            tags,
          },
          select: {
            id: true,
            bookingId: true,
            direction: true,
            customerId: true,
            providerProfileId: true,
            rating: true,
            comment: true,
            tags: true,
            createdAt: true,
            updatedAt: true,
          },
        });

        let updatedProfiles: number;
        if (direction === "CUSTOMER_TO_PROVIDER") {
          updatedProfiles = await tx.$executeRaw`
            UPDATE "ProviderProfile"
            SET "ratingSum" = "ratingSum" + ${dto.rating},
                "reviewCount" = "reviewCount" + 1,
                "rating" = ("ratingSum" + ${dto.rating}) / ("reviewCount" + 1),
                "updatedAt" = NOW()
            WHERE "id" = ${providerProfile.id}
          `;
        } else {
          if (!customerProfile) {
            throw new NotFoundException("Customer profile not found");
          }
          updatedProfiles = await tx.$executeRaw`
            UPDATE "CustomerProfile"
            SET "ratingSum" = "ratingSum" + ${dto.rating},
                "reviewCount" = "reviewCount" + 1,
                "rating" = ("ratingSum" + ${dto.rating}) / ("reviewCount" + 1),
                "updatedAt" = NOW()
            WHERE "id" = ${customerProfile.id}
          `;
        }
        if (updatedProfiles !== 1) {
          throw new NotFoundException(
            direction === "CUSTOMER_TO_PROVIDER"
              ? "Provider profile not found"
              : "Customer profile not found"
          );
        }

        const reviewerName =
          direction === "CUSTOMER_TO_PROVIDER"
            ? booking.customer.fullName
            : booking.provider.fullName;
        return {
          ...review,
          reviewer: { displayName: safeReviewerName(reviewerName) },
        };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("This booking has already been reviewed in this direction");
      }
      throw error;
    }
  }

  async findProviderReviews(providerUserId: string, limitQuery?: string, cursor?: string) {
    const providerProfile = await this.prisma.providerProfile.findUnique({
      where: { userId: providerUserId },
      select: { id: true },
    });
    if (!providerProfile) throw new NotFoundException("Provider not found");

    const limit = limitQuery === undefined ? 10 : Number(limitQuery);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException("limit must be an integer between 1 and 50");
    }
    if (cursor && !isUUID(cursor)) {
      throw new BadRequestException("cursor must be a review UUID");
    }
    if (
      cursor &&
      !(await this.prisma.review.findFirst({
        where: {
          id: cursor,
          providerProfileId: providerProfile.id,
          direction: "CUSTOMER_TO_PROVIDER",
        },
        select: { id: true },
      }))
    ) {
      throw new BadRequestException("cursor does not identify a review for this provider");
    }

    const [page, summaries] = await Promise.all([
      this.prisma.review.findMany({
        where: {
          providerProfileId: providerProfile.id,
          direction: "CUSTOMER_TO_PROVIDER",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: limit + 1,
        select: {
          id: true,
          direction: true,
          rating: true,
          comment: true,
          tags: true,
          createdAt: true,
          customer: { select: { fullName: true } },
        },
      }),
      getReviewSummaries(this.prisma, [providerProfile.id]),
    ]);

    const hasMore = page.length > limit;
    const reviews = page.slice(0, limit).map(({ customer, ...review }) => ({
      ...review,
      reviewer: { displayName: safeReviewerName(customer.fullName) },
    }));
    return {
      reviews,
      nextCursor: hasMore ? page[limit - 1]?.id ?? null : null,
      summary: summaries.get(providerProfile.id),
    };
  }

  async findCustomerReviews(customerUserId: string, limitQuery?: string, cursor?: string) {
    const customerProfile = await this.prisma.customerProfile.findUnique({
      where: { userId: customerUserId },
      select: { id: true },
    });
    if (!customerProfile) throw new NotFoundException("Customer not found");

    const limit = limitQuery === undefined ? 10 : Number(limitQuery);
    if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
      throw new BadRequestException("limit must be an integer between 1 and 50");
    }
    if (cursor && !isUUID(cursor)) {
      throw new BadRequestException("cursor must be a review UUID");
    }
    if (
      cursor &&
      !(await this.prisma.review.findFirst({
        where: {
          id: cursor,
          customerId: customerUserId,
          direction: "PROVIDER_TO_CUSTOMER",
        },
        select: { id: true },
      }))
    ) {
      throw new BadRequestException("cursor does not identify a review for this customer");
    }

    const [page, summaries] = await Promise.all([
      this.prisma.review.findMany({
        where: {
          customerId: customerUserId,
          direction: "PROVIDER_TO_CUSTOMER",
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        take: limit + 1,
        select: {
          id: true,
          direction: true,
          rating: true,
          comment: true,
          tags: true,
          createdAt: true,
          providerProfile: {
            select: { user: { select: { fullName: true } } },
          },
        },
      }),
      getCustomerReviewSummaries(this.prisma, [customerUserId]),
    ]);

    const hasMore = page.length > limit;
    const reviews = page.slice(0, limit).map(({ providerProfile, ...review }) => ({
      ...review,
      reviewer: { displayName: safeReviewerName(providerProfile.user.fullName) },
    }));
    return {
      reviews,
      nextCursor: hasMore ? page[limit - 1]?.id ?? null : null,
      summary: summaries.get(customerUserId),
    };
  }
}
