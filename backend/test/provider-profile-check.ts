import "reflect-metadata";
import { strict as assert } from "assert";
import { BadRequestException, ForbiddenException } from "@nestjs/common";
import { ProvidersService } from "../src/providers/providers.service";

const provider: any = {
  id: "provider-user",
  email: "provider@example.invalid",
  phone: "+923001112233",
  fullName: "Original Provider",
  role: "PROVIDER",
  password: "private-hash",
  providerProfile: {
    id: "provider-profile",
    userId: "provider-user",
    trade: "Plumber",
    experienceYears: 6,
    hourlyRate: 800,
    rating: 4.7,
    ratingSum: 56.4,
    reviewCount: 12,
    sectorsCovered: "F-7,F-8",
    isVerified: true,
    isAvailable: true,
    bookingPreference: "MANUAL_APPROVAL",
    bufferMinutes: 30,
    workingHours: [
      { id: "morning", dayOfWeek: 1, startTime: "09:00", endTime: "12:00", isWorkingDay: true },
      { id: "evening", dayOfWeek: 1, startTime: "18:00", endTime: "21:00", isWorkingDay: true },
      { id: "closed", dayOfWeek: 2, startTime: "09:00", endTime: "18:00", isWorkingDay: false },
    ],
    reviews: [
      {
        id: "review-1",
        rating: 5,
        comment: "Excellent work",
        tags: ["professional", "on-time"],
        createdAt: new Date("2026-12-01T10:00:00.000Z"),
        customer: { fullName: "Ayesha Khan" },
      },
    ],
  },
  providerBookings: [{ id: "completed-1" }, { id: "completed-2" }],
};

let profileInclude: any;
let userUpdateCount = 0;
const prisma: any = {};
prisma.user = {
  findUnique: async ({ where, include }: any) => {
    if (where.id !== provider.id) return null;
    profileInclude = include;
    return provider;
  },
  update: async ({ where, data }: any) => {
    assert.equal(where.id, provider.id);
    userUpdateCount += 1;
    Object.assign(provider, data);
    return provider;
  },
};
prisma.workingHours = {
  deleteMany: async ({ where }: any) => {
    assert.equal(where.providerId, "provider-profile");
    provider.providerProfile.workingHours = [];
    return { count: 1 };
  },
  createMany: async ({ data }: any) => {
    provider.providerProfile.workingHours = data.map((entry: any, index: number) => ({
      id: `wh-${index + 1}`,
      ...entry,
    }));
    return { count: data.length };
  },
};
prisma.providerProfile = {
  findUnique: async ({ where }: any) =>
    where.userId === provider.id
      ? { id: "provider-profile", userId: provider.id }
      : null,
  update: async ({ where, data }: any) => {
    assert.equal(where.userId, provider.id);
    Object.assign(provider.providerProfile, data);
    return provider.providerProfile;
  },
};
prisma.review = {
  groupBy: async () => [
    { providerProfileId: "provider-profile", rating: 5, _count: { _all: 1 } },
    { providerProfileId: "provider-profile", rating: 4, _count: { _all: 1 } },
  ],
};
prisma.$transaction = async (callback: (transaction: any) => Promise<unknown>) =>
  callback(prisma);

async function main() {
  const service = new ProvidersService(prisma);
  const details = await service.findOne(provider.id);

  assert.equal(details.fullName, "Original Provider");
  assert.equal(details.email, "provider@example.invalid");
  assert.equal(details.phone, "+923001112233");
  assert.equal("password" in details, false);
  assert.equal(details.completedJobs, 2);
  assert.equal(details.reviewSummary.averageRating, 4.5);
  assert.equal(details.providerProfile.trade, "Plumber");
  assert.equal(details.providerProfile.experienceYears, 6);
  assert.equal(details.providerProfile.hourlyRate, 800);
  assert.equal(details.providerProfile.sectorsCovered, "F-7,F-8");
  assert.equal(details.providerProfile.isAvailable, true);
  assert.equal(details.providerProfile.isVerified, true);
  assert.equal(details.providerProfile.rating, 4.5);
  assert.equal(details.providerProfile.reviewCount, 2);
  assert.deepEqual(
    details.providerProfile.workingHours.map((window: any) => [window.startTime, window.endTime]),
    [["09:00", "12:00"], ["18:00", "21:00"]]
  );
  assert.equal(details.providerProfile.reviews[0].customerName, "Ayesha K.");
  assert.equal(details.providerProfile.reviews[0].rating, 5);
  assert.equal(details.providerProfile.reviews[0].comment, "Excellent work");
  assert.deepEqual(details.providerProfile.reviews[0].tags, ["professional", "on-time"]);
  assert.equal(details.providerProfile.reviews[0].createdAt.toISOString(), "2026-12-01T10:00:00.000Z");
  assert.equal(
    profileInclude.providerProfile.include.reviews.where.direction,
    "CUSTOMER_TO_PROVIDER"
  );
  assert.equal(profileInclude.providerBookings.where.status, "COMPLETED");

  await assert.rejects(
    () => service.updateProfile(provider.id, "another-user", { fullName: "Unauthorized" }),
    ForbiddenException
  );
  assert.equal(userUpdateCount, 0);

  const updated = await service.updateProfile(provider.id, provider.id, {
    fullName: "Updated Provider",
    phone: "00923009998877",
    trade: "HVAC Technician",
    experienceYears: 8,
    hourlyRate: 1200,
    sectorsCovered: "F-7, G-11",
  });
  assert.equal(updated.fullName, "Updated Provider");
  assert.equal(updated.phone, "+923009998877");
  assert.equal(updated.providerProfile.trade, "HVAC Technician");
  assert.equal(updated.providerProfile.experienceYears, 8);
  assert.equal(updated.providerProfile.hourlyRate, 1200);
  assert.equal(updated.providerProfile.sectorsCovered, "F-7, G-11");
  assert.equal(userUpdateCount, 1);

  await assert.rejects(
    () =>
      service.updatePreferences(provider.id, {
        workingHours: [
          { dayOfWeek: 1, startTime: "09:00", endTime: "13:00", isWorkingDay: true },
          { dayOfWeek: 1, startTime: "12:00", endTime: "17:00", isWorkingDay: true },
        ],
      }),
    BadRequestException
  );

  const updatedPrefs = await service.updatePreferences(provider.id, {
    bookingPreference: "AUTO_CONFIRM",
    bufferMinutes: 15,
    workingHours: [
      { dayOfWeek: 1, startTime: "09:00", endTime: "12:00", isWorkingDay: true },
      { dayOfWeek: 1, startTime: "14:00", endTime: "18:00", isWorkingDay: true },
      { dayOfWeek: 5, startTime: "10:00", endTime: "16:00", isWorkingDay: true },
    ],
  });
  assert.equal(updatedPrefs.providerProfile.bookingPreference, "AUTO_CONFIRM");
  assert.equal(updatedPrefs.providerProfile.bufferMinutes, 15);
  assert.deepEqual(
    updatedPrefs.providerProfile.workingHours.map((window: any) => [
      window.dayOfWeek,
      window.startTime,
      window.endTime,
    ]),
    [
      [1, "09:00", "12:00"],
      [1, "14:00", "18:00"],
      [5, "10:00", "16:00"],
    ]
  );

  console.log("PASS: public provider details, active shifts, customer reviews, completed jobs, owner-only profile updates, preferences/overlap validation, and phone normalization. No database writes.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
