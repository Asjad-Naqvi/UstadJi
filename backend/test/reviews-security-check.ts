import "reflect-metadata";
import { strict as assert } from "assert";
import { randomUUID } from "crypto";
import { Global, Module, ValidationPipe } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { NestFactory } from "@nestjs/core";
import { AuthModule } from "../src/auth/auth.module";
import { ReviewsModule } from "../src/reviews/reviews.module";
import { PrismaService } from "../src/prisma/prisma.service";

process.env.JWT_SECRET = randomUUID();
const jwt = new JwtService({ secret: process.env.JWT_SECRET });

const customer = {
  id: randomUUID(),
  email: "customer@example.test",
  password: "fixture-password",
  fullName: "Ayesha Malik",
  role: "CUSTOMER",
};
const otherCustomer = {
  id: randomUUID(),
  email: "other@example.test",
  password: "fixture-password",
  fullName: "Other Customer",
  role: "CUSTOMER",
};
const admin = {
  id: randomUUID(),
  email: "admin@example.test",
  password: "fixture-password",
  fullName: "Fixture Admin",
  role: "ADMIN",
};
const provider = {
  id: randomUUID(),
  email: "provider@example.test",
  password: "fixture-password",
  fullName: "Ustad Provider",
  role: "PROVIDER",
};
const otherProvider = {
  id: randomUUID(),
  email: "other-provider@example.test",
  password: "fixture-password",
  fullName: "Other Provider",
  role: "PROVIDER",
};
const customerProfile = {
  id: randomUUID(),
  userId: customer.id,
  rating: 0,
  ratingSum: 0,
  reviewCount: 0,
};
const otherCustomerProfile = {
  id: randomUUID(),
  userId: otherCustomer.id,
  rating: 0,
  ratingSum: 0,
  reviewCount: 0,
};
const providerProfile = {
  id: randomUUID(),
  userId: provider.id,
  rating: 0,
  ratingSum: 0,
  reviewCount: 0,
};
const otherProviderProfile = {
  id: randomUUID(),
  userId: otherProvider.id,
  rating: 0,
  ratingSum: 0,
  reviewCount: 0,
};
const completedBooking = {
  id: randomUUID(),
  customerId: customer.id,
  providerId: provider.id,
  status: "COMPLETED",
  customer: { fullName: customer.fullName, customerProfile },
  provider: { fullName: provider.fullName, providerProfile },
};
const otherBooking = {
  ...completedBooking,
  id: randomUUID(),
  customerId: otherCustomer.id,
  customer: { fullName: otherCustomer.fullName, customerProfile: otherCustomerProfile },
};
const scheduledBooking = {
  ...completedBooking,
  id: randomUUID(),
  status: "SCHEDULED",
};
const otherProviderBooking = {
  ...completedBooking,
  id: randomUUID(),
  providerId: otherProvider.id,
  provider: { fullName: otherProvider.fullName, providerProfile: otherProviderProfile },
};
const bookings = [completedBooking, otherBooking, scheduledBooking, otherProviderBooking];
const reviews: Array<Record<string, any>> = [];
const users = [customer, otherCustomer, admin, provider, otherProvider];

const prisma = {
  user: {
    findUnique: async ({ where }: any) => users.find((user) => user.id === where.id) ?? null,
  },
  booking: {
    findUnique: async ({ where }: any) => bookings.find((booking) => booking.id === where.id) ?? null,
  },
  providerProfile: {
    findUnique: async ({ where }: any) =>
      where.userId === provider.id
        ? { id: providerProfile.id }
        : where.userId === otherProvider.id
          ? { id: otherProviderProfile.id }
          : null,
  },
  customerProfile: {
    findUnique: async ({ where }: any) =>
      where.userId === customer.id
        ? { id: customerProfile.id }
        : where.userId === otherCustomer.id
          ? { id: otherCustomerProfile.id }
          : null,
  },
  review: {
    findUnique: async ({ where }: any) => {
      const composite = where.bookingId_direction;
      return composite
        ? reviews.find(
            (review) =>
              review.bookingId === composite.bookingId &&
              review.direction === composite.direction
          ) ?? null
        : null;
    },
    findFirst: async ({ where }: any) =>
      reviews.find(
        (review) =>
          review.id === where.id &&
          (!where.providerProfileId || review.providerProfileId === where.providerProfileId) &&
          (!where.customerId || review.customerId === where.customerId) &&
          review.direction === where.direction
      ) ?? null,
    create: async ({ data }: any) => {
      const review = {
        ...data,
        id: randomUUID(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      reviews.push(review);
      return review;
    },
    findMany: async ({ where, cursor, skip, take }: any) => {
      let results = reviews
        .filter(
          (review) =>
            (!where.providerProfileId || review.providerProfileId === where.providerProfileId) &&
            (!where.customerId || review.customerId === where.customerId) &&
            review.direction === where.direction
        )
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      if (cursor) {
        const index = results.findIndex((review) => review.id === cursor.id);
        results = results.slice(index + (skip ?? 0));
      }
      return results.slice(0, take).map((review) =>
        review.direction === "CUSTOMER_TO_PROVIDER"
          ? { ...review, customer: { fullName: customer.fullName } }
          : { ...review, providerProfile: { user: { fullName: provider.fullName } } }
      );
    },
    groupBy: async ({ where }: any) => {
      const subjectField = where.providerProfileId ? "providerProfileId" : "customerId";
      const subjectFilter = where[subjectField];
      const matching = reviews.filter(
        (review) =>
          subjectFilter.in.includes(review[subjectField]) &&
          review.direction === where.direction
      );
      const groups = new Map<string, { [key: string]: any; rating: number; count: number }>();
      for (const review of matching) {
        const key = `${review[subjectField]}:${review.rating}`;
        const group = groups.get(key) ?? {
          [subjectField]: review[subjectField],
          rating: review.rating,
          count: 0,
        };
        group.count++;
        groups.set(key, group);
      }
      return Array.from(groups.values()).map(({ count, ...group }) => ({
        ...group,
        _count: { _all: count },
      }));
    },
  },
  $transaction: async (work: (tx: any) => Promise<unknown>) => work(prisma),
  $executeRaw: async (query: TemplateStringsArray, ...values: unknown[]) => {
    const rating = Number(values[0]);
    const targetProfile =
      query.join("").includes('"CustomerProfile"') ? customerProfile : providerProfile;
    targetProfile.ratingSum += rating;
    targetProfile.reviewCount++;
    targetProfile.rating = targetProfile.ratingSum / targetProfile.reviewCount;
    return 1;
  },
};

@Global()
@Module({
  providers: [{ provide: PrismaService, useValue: prisma }],
  exports: [PrismaService],
})
class FixturePrismaModule {}

@Module({ imports: [FixturePrismaModule, AuthModule, ReviewsModule] })
class ReviewsFixtureModule {}

async function main() {
  const app = await NestFactory.create(ReviewsFixtureModule, { logger: false });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.listen(0, "127.0.0.1");
  const base = await app.getUrl();

  async function request(method: string, path: string, actor?: { id: string }, body?: unknown) {
    const response = await fetch(base + path, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(actor
          ? {
              Authorization: "Bearer " + jwt.sign({ sub: actor.id }),
            }
          : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: (await response.json()) as any };
  }

  try {
    const reviewBody = {
      bookingId: completedBooking.id,
      rating: 5,
      comment: "  Excellent work  ",
      tags: ["Professional", "On-Time"],
    };
    assert.equal((await request("POST", "/reviews", undefined, reviewBody)).status, 401);
    assert.equal((await request("POST", "/reviews", admin, reviewBody)).status, 403);
    assert.equal((await request("POST", "/reviews", otherProvider, reviewBody)).status, 403);
    assert.equal(
      (await request("POST", "/reviews", customer, { ...reviewBody, rating: 6 })).status,
      400
    );
    assert.equal(
      (
        await request("POST", "/reviews", customer, {
          ...reviewBody,
          tags: ["punctual"],
        })
      ).status,
      400
    );
    assert.equal(
      (
        await request("POST", "/reviews", customer, {
          ...reviewBody,
          bookingId: otherBooking.id,
        })
      ).status,
      403
    );
    assert.equal(
      (
        await request("POST", "/reviews", customer, {
          ...reviewBody,
          bookingId: scheduledBooking.id,
        })
      ).status,
      409
    );

    const created = await request("POST", "/reviews", customer, reviewBody);
    assert.equal(created.status, 201);
    assert.equal(created.data.comment, "Excellent work");
    assert.deepEqual(created.data.tags, ["professional", "on-time"]);
    assert.deepEqual(created.data.reviewer, { displayName: "Ayesha M." });
    assert.equal(providerProfile.ratingSum, 5);
    assert.equal(providerProfile.reviewCount, 1);
    assert.equal(providerProfile.rating, 5);

    assert.equal((await request("POST", "/reviews", customer, reviewBody)).status, 409);
    assert.equal(reviews.length, 1);

    assert.equal(
      (
        await request("POST", "/reviews", provider, {
          ...reviewBody,
          tags: ["good-communication"],
        })
      ).status,
      400
    );
    assert.equal(
      (
        await request("POST", "/reviews", provider, {
          ...reviewBody,
          tags: ["not-a-review-tag"],
        })
      ).status,
      400
    );

    const providerReview = await request("POST", "/reviews", provider, {
      ...reviewBody,
      rating: 4,
      comment: "  Customer was respectful  ",
      tags: ["Punctual", "Respectful"],
    });
    assert.equal(providerReview.status, 201);
    assert.equal(providerReview.data.direction, "PROVIDER_TO_CUSTOMER");
    assert.deepEqual(providerReview.data.tags, ["punctual", "respectful"]);
    assert.deepEqual(providerReview.data.reviewer, { displayName: "Ustad P." });
    assert.equal(customerProfile.ratingSum, 4);
    assert.equal(customerProfile.reviewCount, 1);
    assert.equal(customerProfile.rating, 4);
    assert.equal(
      (
        await request("POST", "/reviews", provider, {
          ...reviewBody,
          tags: ["punctual"],
        })
      ).status,
      409
    );
    assert.equal(reviews.length, 2);

    const publicReviews = await request("GET", `/providers/${provider.id}/reviews`);
    assert.equal(publicReviews.status, 200);
    assert.equal(publicReviews.data.summary.reviewCount, 1);
    assert.equal(publicReviews.data.summary.averageRating, 5);
    assert.equal(publicReviews.data.summary.histogram[4].count, 1);
    assert.equal(publicReviews.data.reviews[0].reviewer.displayName, "Ayesha M.");
    assert.equal(JSON.stringify(publicReviews.data).includes("Ayesha Malik"), false);
    assert.equal((await request("GET", `/providers/${provider.id}/reviews?limit=51`)).status, 400);

    const customerReviews = await request("GET", `/customers/${customer.id}/reviews`);
    assert.equal(customerReviews.status, 200);
    assert.equal(customerReviews.data.summary.reviewCount, 1);
    assert.equal(customerReviews.data.summary.averageRating, 4);
    assert.equal(customerReviews.data.summary.histogram[3].count, 1);
    assert.equal(customerReviews.data.reviews[0].direction, "PROVIDER_TO_CUSTOMER");
    assert.equal(customerReviews.data.reviews[0].reviewer.displayName, "Ustad P.");
    console.log("PASS: two-sided review roles, ownership, completion, direction-scoped duplicates, both profile aggregates and public summaries.");
  } finally {
    await app.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
