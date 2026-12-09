import "reflect-metadata";
import { strict as assert } from "assert";
import { ProvidersService, getCalendarDayOfWeek } from "../src/providers/providers.service";
import { BookingsService } from "../src/bookings/bookings.service";

type WorkingHourInput = {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isWorkingDay: boolean;
};

type BookingInput = {
  status: string;
  appointmentDate: Date | string;
  startTime: string;
  endTime: string;
};

type ProviderOverrides = {
  id: string;
  fullName: string;
  email?: string;
  trade?: string;
  hourlyRate?: number;
  rating?: number;
  reviewCount?: number;
  sectorsCovered?: string;
  isVerified?: boolean;
  isAvailable?: boolean;
  bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
  bufferMinutes?: number;
  omitBufferMinutes?: boolean;
  workingHours?: WorkingHourInput[];
  bookings?: BookingInput[];
  hasProfile?: boolean;
};

function defaultWorkingHours(
  startTime = "09:00",
  endTime = "18:00",
  workingDays = [1, 2, 3, 4, 5, 6]
): WorkingHourInput[] {
  return [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime,
    endTime,
    isWorkingDay: workingDays.includes(dayOfWeek),
  }));
}

function makeProvider(overrides: ProviderOverrides) {
  return {
    id: overrides.id,
    email: overrides.email || `${overrides.id}@ustadji.pk`,
    phone: "+923001112233",
    password: "hashed-password-secret",
    fullName: overrides.fullName,
    role: "PROVIDER",
    providerProfile:
      overrides.hasProfile === false
        ? null
        : {
            id: `profile-${overrides.id}`,
            userId: overrides.id,
            trade: overrides.trade ?? "Plumber",
            experienceYears: 6,
            hourlyRate: overrides.hourlyRate ?? 800,
            rating: overrides.rating ?? 4.8,
            reviewCount: overrides.reviewCount ?? 40,
            sectorsCovered: overrides.sectorsCovered ?? "F-7,F-8",
            isVerified: overrides.isVerified ?? true,
            isAvailable: overrides.isAvailable ?? true,
            bookingPreference: overrides.bookingPreference ?? "MANUAL_APPROVAL",
            bufferMinutes: overrides.omitBufferMinutes ? undefined : (overrides.bufferMinutes ?? 30),
            workingHours: overrides.workingHours ?? defaultWorkingHours(),
            reviews: [],
          },
    providerBookings: overrides.bookings ?? [],
  };
}

function makeBookings(completed: number, cancelled: number, active = 0): BookingInput[] {
  const list: BookingInput[] = [];
  for (let i = 0; i < completed; i++) {
    list.push({ status: "COMPLETED", appointmentDate: "2026-11-01", startTime: "10:00", endTime: "11:00" });
  }
  for (let i = 0; i < cancelled; i++) {
    list.push({ status: "CANCELLED", appointmentDate: "2026-11-02", startTime: "10:00", endTime: "11:00" });
  }
  for (let i = 0; i < active; i++) {
    list.push({ status: "SCHEDULED", appointmentDate: "2026-12-20", startTime: "14:00", endTime: "15:00" });
  }
  return list;
}

function createServiceWithProviders(providers: any[]) {
  const prismaMock = {
    user: {
      findMany: async () => providers,
    },
    review: {
      groupBy: async () => [],
    },
  };
  return new ProvidersService(prismaMock as any);
}

async function testTradeSynonymAndProfileFiltering() {
  const service = createServiceWithProviders([
    makeProvider({ id: "hvac", fullName: "Ustad Rashid Ali", trade: "HVAC & AC Expert" }),
    makeProvider({ id: "cooling", fullName: "Ustad Kamran", trade: "Cooling Technician" }),
    makeProvider({ id: "plumber", fullName: "Ustad Tariq", trade: "Master Plumber" }),
    makeProvider({ id: "pipe", fullName: "Ustad Pipe Fitter", trade: "Pipe Fitter" }),
    makeProvider({ id: "painter", fullName: "Ustad Imran", trade: "Painter" }),
    makeProvider({ id: "carpenter", fullName: "Ustad Usman", trade: "Carpenter" }),
    makeProvider({ id: "electrician", fullName: "Ustad Bilal", trade: "Electrical Wiring Technician" }),
    makeProvider({ id: "no-profile", fullName: "Incomplete User", hasProfile: false }),
    makeProvider({ id: "unverified", fullName: "Unverified Plumber", trade: "Plumber", isVerified: false }),
    makeProvider({ id: "test-provider", fullName: "UstaadG Test Provider", trade: "AC Expert" }),
    makeProvider({ id: "demo-provider", fullName: "Ustad Demo", email: "demo@example.com", trade: "Carpenter" }),
    makeProvider({ id: "rashid", fullName: "Ustad Rashid Ali", email: "rashid@example.com", trade: "Carpenter" }),
  ]);

  const acMatches = await service.findAll({ trade: "ac" });
  assert.deepEqual(
    acMatches.map((p) => p.id),
    ["hvac", "cooling"]
  );

  const plumbingMatches = await service.findAll({ trade: "sanitary" });
  assert.deepEqual(
    plumbingMatches.map((p) => p.id),
    ["plumber", "pipe", "unverified"]
  );

  const acRepairMatches = await service.findAll({ trade: "AC Repair" });
  assert.deepEqual(acRepairMatches.map((p) => p.id), ["hvac", "cooling"]);

  const acPhraseMatches = await service.findAll({ trade: "Air Conditioning Repair" });
  assert.deepEqual(acPhraseMatches.map((p) => p.id), ["hvac", "cooling"]);

  const pipeMatches = await service.findAll({ trade: "pipe" });
  assert.equal(pipeMatches.some((p) => p.id === "pipe"), true);

  const wiringMatches = await service.findAll({ trade: "wiring" });
  assert.equal(wiringMatches.some((p) => p.id === "electrician"), true);

  const paintMatches = await service.findAll({ trade: "paint" });
  assert.equal(paintMatches.some((p) => p.id === "painter"), true);

  const carpenterMatches = await service.findAll({ trade: "carpentry" });
  assert.equal(carpenterMatches.some((p) => p.id === "carpenter"), true);

  const shortQueryMatches = await service.findAll({ trade: "a" });
  assert.equal(shortQueryMatches.length, 0);

  const discoverableProviders = await service.findAll({});
  assert.equal(discoverableProviders.some((provider) => provider.id === "test-provider"), false);
  assert.equal(discoverableProviders.some((provider) => provider.id === "demo-provider"), true);
  assert.equal(discoverableProviders.some((provider) => provider.id === "rashid"), true);

  for (const item of plumbingMatches) {
    assert.equal("password" in item, false);
    assert.equal("providerBookings" in item, false);
  }
}

async function testKeywordSearchFiltering() {
  const service = createServiceWithProviders([
    makeProvider({
      id: "name-match",
      fullName: "Wiring Ustad",
      trade: "Electrical Technician",
      sectorsCovered: "G-11",
    }),
    makeProvider({
      id: "trade-match",
      fullName: "Ali Khan",
      trade: "Electrical Wiring Technician",
      sectorsCovered: "F-7",
    }),
    makeProvider({
      id: "sector-match",
      fullName: "Sector Specialist",
      trade: "Painter",
      sectorsCovered: "F-10",
    }),
    makeProvider({
      id: "unavailable-match",
      fullName: "Wiring Offline",
      trade: "Electrician",
      isAvailable: false,
    }),
    makeProvider({
      id: "bilal-low-rated",
      fullName: "Bilal Ahmed",
      trade: "Plumber",
      rating: 2,
      reviewCount: 10,
      sectorsCovered: "G-11",
      bookings: makeBookings(0, 5),
    }),
  ]);

  assert.deepEqual(
    (await service.findAll({ search: "WIRING" })).map((provider) => provider.id).sort(),
    ["name-match", "trade-match"]
  );
  assert.deepEqual(
    (await service.findAll({ search: "f-10" })).map((provider) => provider.id),
    ["sector-match"]
  );
  assert.deepEqual(
    (await service.findAll({ search: "ali khan" })).map((provider) => provider.id),
    ["trade-match"]
  );
  assert.deepEqual(
    (await service.findAll({ search: "wiring", trade: "Electrician" }))
      .map((provider) => provider.id)
      .sort(),
    ["name-match", "trade-match"]
  );
  assert.deepEqual(
    (await service.findAll({ search: "Bilal", sector: "F-7" })).map((provider) => provider.id),
    ["bilal-low-rated"]
  );
  assert.deepEqual(
    (
      await service.findAll({
        search: "Bilal",
        sector: "F-7",
        minRating: 4,
      })
    ).map((provider) => provider.id),
    []
  );
}

async function testReliabilityFloorAndColdStart() {
  const service = createServiceWithProviders([
    makeProvider({
      id: "cold-start-low-rate",
      fullName: "New Provider",
      bookings: makeBookings(1, 3, 2),
      rating: 4.5,
      reviewCount: 20,
    }),
    makeProvider({
      id: "below-floor",
      fullName: "Unreliable Provider",
      bookings: makeBookings(2, 3),
      rating: 4.5,
      reviewCount: 20,
    }),
    makeProvider({
      id: "at-floor",
      fullName: "Boundary Provider",
      bookings: makeBookings(3, 2),
      rating: 4.5,
      reviewCount: 20,
    }),
    makeProvider({
      id: "established",
      fullName: "Established Provider",
      bookings: makeBookings(8, 2),
      rating: 4.5,
      reviewCount: 20,
    }),
  ]);

  const results = await service.findAll({ trade: "Plumber" });
  const byId = new Map(results.map((r) => [r.id, r]));

  assert.equal(byId.has("below-floor"), false);
  assert.equal(byId.get("cold-start-low-rate")?.matching.breakdown.reliability, 0.75);
  assert.equal(byId.get("at-floor")?.matching.breakdown.reliability, 0.438);
  assert.equal(byId.get("established")?.matching.breakdown.reliability, 0.608);
}

async function testSectorProximityAndFallback() {
  const service = createServiceWithProviders([
    makeProvider({ id: "exact", fullName: "Exact Sector", sectorsCovered: "F-7/2, F-6" }),
    makeProvider({ id: "base", fullName: "Base Sector", sectorsCovered: "F-7, E-7" }),
    makeProvider({ id: "zone", fullName: "Same Zone", sectorsCovered: "F-10, F-11" }),
    makeProvider({ id: "city", fullName: "City Wide", sectorsCovered: "Islamabad" }),
    makeProvider({ id: "other", fullName: "Different Zone", sectorsCovered: "G-11, I-8" }),
  ]);

  const matched = await service.findAll({ trade: "Plumber", sector: "F-7/2" });
  assert.deepEqual(
    matched.map((p) => p.id),
    ["exact", "base", "zone", "city"]
  );
  assert.equal(matched[0].matching.sectorFallback, false);
  assert.equal(matched[0].matching.breakdown.proximity, 1.0);
  assert.equal(matched[1].matching.breakdown.proximity, 0.85);
  assert.equal(matched[2].matching.breakdown.proximity, 0.55);
  assert.equal(matched[3].matching.breakdown.proximity, 0.55);

  const fallbackService = createServiceWithProviders([
    makeProvider({ id: "g11-a", fullName: "G11 Provider A", sectorsCovered: "G-11", hourlyRate: 700 }),
    makeProvider({ id: "g11-b", fullName: "G11 Provider B", sectorsCovered: "G-10", hourlyRate: 900 }),
  ]);

  const fallbackResults = await fallbackService.findAll({ trade: "Plumber", sector: "F-7/2" });
  assert.equal(fallbackResults.length, 2);
  assert.equal(fallbackResults[0].matching.sectorFallback, true);
  assert.equal(fallbackResults[0].matching.breakdown.proximity, 0.2);
  assert.equal(fallbackResults[0].matching.badges.includes("Nearest Sector"), false);

  const legacyPositional = await fallbackService.findAll("Plumber", undefined);
  assert.equal(legacyPositional[0].matching.breakdown.proximity, 0.5);
  assert.equal(legacyPositional[0].matching.sectorFallback, false);

  const sectorBoundaryService = createServiceWithProviders([
    makeProvider({ id: "f1", fullName: "F-1 Provider", sectorsCovered: "F-1" }),
    makeProvider({ id: "f10", fullName: "F-10 Provider", sectorsCovered: "F-10" }),
  ]);
  const f1Matches = await sectorBoundaryService.findAll({ trade: "Plumber", sector: "F-1" });
  assert.equal(f1Matches.find((p) => p.id === "f1")?.matching.breakdown.proximity, 1.0);
  assert.equal(f1Matches.find((p) => p.id === "f10")?.matching.breakdown.proximity, 0.55);
}

async function testSectorRankingBadges() {
  const dateParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(new Date());
  const part = (type: string) => dateParts.find((value) => value.type === type)?.value;
  const today = getCalendarDayOfWeek(`${part("year")}-${part("month")}-${part("day")}`);
  const service = createServiceWithProviders([
    makeProvider({
      id: "exact-sector",
      fullName: "Exact Sector Provider",
      sectorsCovered: "F-7/2",
      rating: 4.9,
      reviewCount: 30,
      workingHours: defaultWorkingHours("09:00", "18:00", [today]),
    }),
    makeProvider({
      id: "nearby-sector",
      fullName: "Nearby Sector Provider",
      sectorsCovered: "F-7",
      rating: 4.2,
      workingHours: defaultWorkingHours("09:00", "18:00", [today]),
    }),
  ]);

  const results = await service.findAll({ sector: "F-7/2" });
  const exact = results.find((provider) => provider.id === "exact-sector")!;
  const nearby = results.find((provider) => provider.id === "nearby-sector")!;

  assert.deepEqual(exact.matching.badges, ["Nearest Sector", "Top Rated", "Available Today"]);
  assert.deepEqual(nearby.matching.badges, ["Nearest Sector", "Available Today"]);
}

async function testProviderSummaryCountsAndFeaturedRanking() {
  const providers = [
    makeProvider({
      id: "top-plumber",
      fullName: "Top Plumber",
      trade: "Master Plumber",
    }),
    makeProvider({
      id: "second-plumber",
      fullName: "Second Plumber",
      trade: "Plumbing Technician",
    }),
    makeProvider({
      id: "electrician",
      fullName: "Featured Electrician",
      trade: "Master Electrician",
    }),
    makeProvider({
      id: "low-rated-plumber",
      fullName: "Low Rated Plumber",
      trade: "Plumbing Technician",
      rating: 2,
      reviewCount: 4,
    }),
    makeProvider({
      id: "offline-hvac",
      fullName: "Offline HVAC",
      trade: "HVAC & AC Expert",
      isAvailable: false,
    }),
  ];
  const prismaMock = {
    user: {
      findMany: async () => providers,
    },
    review: {
      groupBy: async () => [
        { providerProfileId: "profile-top-plumber", rating: 5, _count: { _all: 4 } },
        { providerProfileId: "profile-second-plumber", rating: 4, _count: { _all: 1 } },
        { providerProfileId: "profile-electrician", rating: 4, _count: { _all: 2 } },
        { providerProfileId: "profile-low-rated-plumber", rating: 2, _count: { _all: 4 } },
      ],
    },
  };
  const service = new ProvidersService(prismaMock as any);

  const summary = await service.getSummary();
  const countById = new Map(summary.categories.map((category) => [category.id, category.count]));

  assert.equal(countById.get("plumber"), 3);
  assert.equal(countById.get("electrician"), 1);
  assert.equal(countById.get("hvac"), 0);
  assert.deepEqual(
    summary.featuredProviders.map((provider) => provider.id),
    ["top-plumber", "electrician", "second-plumber"]
  );
  assert.equal(summary.featuredProviders.some((provider) => provider.id === "offline-hvac"), false);
  assert.equal(summary.featuredProviders.some((provider) => provider.id === "low-rated-plumber"), false);
}

async function testWeightsAndWsmScoringComponents() {
  const service = createServiceWithProviders([
    makeProvider({
      id: "veteran",
      fullName: "Veteran",
      rating: 4.8,
      reviewCount: 90,
      hourlyRate: 600,
      sectorsCovered: "F-7/2",
      bookingPreference: "AUTO_CONFIRM",
      workingHours: defaultWorkingHours("09:00", "18:00"),
      bookings: makeBookings(10, 0),
    }),
    makeProvider({
      id: "newcomer",
      fullName: "Newcomer",
      rating: 5.0,
      reviewCount: 1,
      hourlyRate: 1000,
      sectorsCovered: "F-7",
      bookingPreference: "MANUAL_APPROVAL",
      workingHours: defaultWorkingHours("08:00", "17:00"),
      bookings: makeBookings(1, 0),
    }),
    makeProvider({
      id: "mid",
      fullName: "Mid Tier",
      rating: 4.2,
      reviewCount: 10,
      hourlyRate: 800,
      sectorsCovered: "F-8",
      bookingPreference: "AUTO_CONFIRM",
      workingHours: defaultWorkingHours("08:00", "17:00"),
      bookings: makeBookings(0, 0),
    }),
  ]);

  const defaultRun = await service.findAll({
    trade: "Plumber",
    sector: "F-7/2",
    preferredTime: "evening",
  });

  assert.deepEqual(defaultRun[0].matching.weightsApplied, {
    rating: 0.3,
    proximity: 0.25,
    reliability: 0.2,
    price: 0.15,
    availability: 0.1,
  });

  const veteran = defaultRun.find((p) => p.id === "veteran")!;
  const newcomer = defaultRun.find((p) => p.id === "newcomer")!;
  const mid = defaultRun.find((p) => p.id === "mid")!;

  assert.equal(veteran.matching.breakdown.rating, 0.935);
  assert.equal(newcomer.matching.breakdown.rating, 0.8182);
  assert.equal(mid.matching.breakdown.rating, 0.8);

  assert.equal(veteran.matching.breakdown.price, 1.0);
  assert.equal(mid.matching.breakdown.price, 0.5);
  assert.equal(newcomer.matching.breakdown.price, 0.0);

  assert.equal(veteran.matching.breakdown.availability, 1.0);
  assert.equal(newcomer.matching.breakdown.availability, 0.4);
  assert.equal(mid.matching.breakdown.availability, 0.6);

  assert.equal(veteran.matching.breakdown.reliability, 0.76);
  assert.equal(newcomer.matching.breakdown.reliability, 0.75);

  assert.equal(veteran.matching.matchScore, 0.9325);
  assert.equal(veteran.matching.matchPercent, 93);

  const twoPrefsPlusExtra = await service.findAll({
    trade: "Plumber",
    sector: "F-7/2",
    prefs: "best-value, best-rated, closest",
  });
  assert.deepEqual(twoPrefsPlusExtra[0].matching.weightsApplied, {
    rating: 0.3571,
    proximity: 0.1786,
    reliability: 0.1429,
    price: 0.25,
    availability: 0.0714,
  });

  const dedupAndUnknownPrefs = await service.findAll({
    trade: "Plumber",
    prefs: "closest, closest, unknown-option",
  });
  assert.deepEqual(dedupAndUnknownPrefs[0].matching.weightsApplied, {
    rating: 0.25,
    proximity: 0.375,
    reliability: 0.1667,
    price: 0.125,
    availability: 0.0833,
  });
}

async function testEqualRatesAndNonWorkingOverlap() {
  const service = createServiceWithProviders([
    makeProvider({
      id: "off-all-week",
      fullName: "Inactive Schedule",
      hourlyRate: 850,
      workingHours: defaultWorkingHours("09:00", "18:00", []),
      bookingPreference: "MANUAL_APPROVAL",
    }),
    makeProvider({
      id: "active-morning",
      fullName: "Morning Schedule",
      hourlyRate: 850,
      workingHours: defaultWorkingHours("08:00", "12:00", [1]),
      bookingPreference: "AUTO_CONFIRM",
    }),
  ]);

  const results = await service.findAll({
    trade: "Plumber",
    preferredTime: "morning",
  });

  assert.equal(results.length, 2);
  assert.equal(results[0].matching.breakdown.price, 1.0);
  assert.equal(results[1].matching.breakdown.price, 1.0);
  assert.equal(results[0].id, "active-morning");
  assert.equal(results[0].matching.breakdown.availability, 1.0);
  assert.equal(results[1].matching.breakdown.availability, 0.4);
}

async function testRankingAndTieBreaking() {
  const reviewTieService = createServiceWithProviders([
    makeProvider({ id: "fewer-reviews", fullName: "Fewer Reviews", rating: 4.2, reviewCount: 10, hourlyRate: 800 }),
    makeProvider({ id: "more-reviews", fullName: "More Reviews", rating: 4.2, reviewCount: 50, hourlyRate: 800 }),
  ]);

  const reviewTie = await reviewTieService.findAll({ trade: "Plumber" });
  assert.equal(reviewTie[0].matching.matchScore, reviewTie[1].matching.matchScore);
  assert.deepEqual(
    reviewTie.map((p) => p.id),
    ["more-reviews", "fewer-reviews"]
  );

  // Equal matchScore (0.625) and equal reviewCount (10) so hourlyRate breaks the tie.
  const rateTieService = createServiceWithProviders([
    makeProvider({ id: "higher-rate", fullName: "Higher Rate", rating: 5.0, reviewCount: 10, hourlyRate: 900 }),
    makeProvider({ id: "lower-rate", fullName: "Lower Rate", rating: 1.0, reviewCount: 10, hourlyRate: 800 }),
  ]);

  const rateTie = await rateTieService.findAll({ trade: "Plumber" });
  assert.equal(rateTie[0].matching.matchScore, 0.625);
  assert.equal(rateTie[1].matching.matchScore, 0.625);
  assert.deepEqual(
    rateTie.map((p) => p.id),
    ["lower-rate", "higher-rate"]
  );
}

async function testTimezoneIndependentWeekdays() {
  const originalTimezone = process.env.TZ;

  try {
    process.env.TZ = "UTC";
    assert.equal(getCalendarDayOfWeek("2026-12-06"), 0);
    assert.equal(getCalendarDayOfWeek("2026-12-07"), 1);
    assert.equal(getCalendarDayOfWeek("2026-11-30"), 1);
    assert.equal(getCalendarDayOfWeek("2026-12-31"), 4);
    assert.equal(getCalendarDayOfWeek("2027-01-01"), 5);

    process.env.TZ = "America/Los_Angeles";
    assert.equal(getCalendarDayOfWeek("2026-12-06"), 0);
    assert.equal(getCalendarDayOfWeek("2026-12-07"), 1);
    assert.equal(getCalendarDayOfWeek("2026-11-30"), 1);
    assert.equal(getCalendarDayOfWeek("2026-12-31"), 4);
    assert.equal(getCalendarDayOfWeek("2027-01-01"), 5);
  } finally {
    if (originalTimezone === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = originalTimezone;
    }
  }
}

async function testBufferSemanticsAndAvailabilityConsistency() {
  const monday = "2026-12-07";
  const booking = {
    status: "SCHEDULED",
    appointmentDate: monday,
    startTime: "10:00",
    endTime: "11:00",
  };

  const providerService = createServiceWithProviders([
    makeProvider({
      id: "zero-buffer",
      fullName: "Zero Buffer",
      bufferMinutes: 0,
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
      bookings: [booking],
    }),
    makeProvider({
      id: "default-buffer",
      fullName: "Default Buffer",
      omitBufferMinutes: true,
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
      bookings: [booking],
    }),
    makeProvider({
      id: "thirty-buffer",
      fullName: "Thirty Buffer",
      bufferMinutes: 30,
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
      bookings: [booking],
    }),
  ]);

  const matches = await providerService.findAll({
    trade: "Plumber",
    date: monday,
    startTime: "11:00",
    endTime: "12:00",
  });
  assert.equal(matches.some((p) => p.id === "zero-buffer"), true);
  assert.equal(matches.some((p) => p.id === "default-buffer"), false);
  assert.equal(matches.some((p) => p.id === "thirty-buffer"), false);

  async function getSlots(bufferMinutes: number | undefined) {
    const profile = {
      trade: "Plumber",
      bufferMinutes,
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
    };
    const prismaMock = {
      user: {
        findUnique: async () => ({
          providerProfile: profile,
        }),
      },
      booking: {
        findMany: async () => [{
          bookingCode: "BK-1001",
          status: "SCHEDULED",
          appointmentDate: new Date("2026-12-07T00:00:00Z"),
          startTime: "10:00",
          endTime: "11:00",
        }],
      },
    };
    const bookingsService = new BookingsService(
      prismaMock as any,
      {
        getLockKey: (providerId: string, date: string, time: string) =>
          `lock:slot:${providerId}:${date}:${time}`,
        isSlotLocked: async () => false,
      } as any,
      {} as any,
      {} as any,
      {} as any
    );
    return bookingsService.getAvailableSlots("provider", monday);
  }

  const zeroSlots = await getSlots(0);
  assert.equal(zeroSlots.find((slot) => slot.startTime === "11:00")?.isAvailable, true);

  const defaultSlots = await getSlots(undefined);
  assert.equal(defaultSlots.find((slot) => slot.startTime === "11:00")?.isAvailable, false);

  const thirtySlots = await getSlots(30);
  assert.equal(thirtySlots.find((slot) => slot.startTime === "11:00")?.isAvailable, false);
}

async function testDateWorkingHoursAndBookingConflicts() {
  const monday = "2026-12-07";
  const tuesday = "2026-12-08";

  const service = createServiceWithProviders([
    makeProvider({
      id: "free",
      fullName: "Free Provider",
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
      bufferMinutes: 30,
      bookings: [
        { status: "CANCELLED", appointmentDate: monday, startTime: "10:00", endTime: "11:00" },
        { status: "SCHEDULED", appointmentDate: tuesday, startTime: "10:00", endTime: "11:00" },
      ],
    }),
    makeProvider({
      id: "busy",
      fullName: "Busy Provider",
      workingHours: defaultWorkingHours("09:00", "18:00", [1]),
      bufferMinutes: 30,
      bookings: [
        { status: "PENDING_ACCEPTANCE", appointmentDate: monday, startTime: "10:00", endTime: "11:00" },
      ],
    }),
    makeProvider({
      id: "day-off",
      fullName: "Monday Off",
      workingHours: defaultWorkingHours("09:00", "18:00", [2, 3, 4, 5, 6]),
    }),
    makeProvider({
      id: "late-start",
      fullName: "Starts At 10",
      workingHours: defaultWorkingHours("10:00", "18:00", [1]),
    }),
  ]);

  const dateOnly = await service.findAll({ trade: "Plumber", date: monday });
  assert.deepEqual(
    dateOnly.map((p) => p.id),
    ["free", "busy", "late-start"]
  );

  // Busy provider's 10:00-11:00 booking plus 30m buffer blocks [09:30, 11:30].
  const bufferOverlapBefore = await service.findAll({
    trade: "Plumber",
    date: monday,
    startTime: "09:00",
    endTime: "10:00",
  });
  assert.deepEqual(
    bufferOverlapBefore.map((p) => p.id),
    ["free"]
  );

  const bufferOverlapAfter = await service.findAll({
    trade: "Plumber",
    date: monday,
    startTime: "11:00",
    endTime: "12:00",
  });
  assert.deepEqual(
    bufferOverlapAfter.map((p) => p.id),
    ["free", "late-start"]
  );

  const bufferBoundaryClear = await service.findAll({
    trade: "Plumber",
    date: monday,
    startTime: "11:30",
    endTime: "12:30",
  });
  assert.deepEqual(
    bufferBoundaryClear.map((p) => p.id),
    ["free", "busy", "late-start"]
  );

  const outsideHours = await service.findAll({
    trade: "Plumber",
    date: monday,
    startTime: "18:00",
    endTime: "19:00",
  });
  assert.deepEqual(outsideHours, []);
}

async function testAvailabilityAndMultipleDailyShifts() {
  const monday = "2026-12-07";
  const mondayDay = getCalendarDayOfWeek(monday);
  const workingHours = [
    { dayOfWeek: mondayDay, startTime: "06:00", endTime: "12:00", isWorkingDay: true },
    { dayOfWeek: mondayDay, startTime: "21:00", endTime: "23:00", isWorkingDay: true },
  ];
  const discovery = createServiceWithProviders([
    makeProvider({ id: "split-shift", fullName: "Split Shift", workingHours }),
    makeProvider({
      id: "offline",
      fullName: "Offline Provider",
      isAvailable: false,
      workingHours,
    }),
  ]);

  assert.deepEqual(
    (await discovery.findAll({ date: monday, startTime: "06:00", endTime: "07:00" })).map(
      (provider) => provider.id
    ),
    ["split-shift"]
  );
  assert.deepEqual(
    (await discovery.findAll({ date: monday, startTime: "14:00", endTime: "15:00" })).map(
      (provider) => provider.id
    ),
    []
  );
  assert.deepEqual(
    (await discovery.findAll({ date: monday, startTime: "22:00", endTime: "23:00" })).map(
      (provider) => provider.id
    ),
    ["split-shift"]
  );

  const slotsService = new BookingsService(
    {
      user: {
        findUnique: async () => ({
          providerProfile: { isAvailable: true, bufferMinutes: 30, workingHours },
        }),
      },
      booking: { findMany: async () => [] },
    } as any,
    {
      getLockKey: (providerId: string, date: string, time: string) =>
        `lock:slot:${providerId}:${date}:${time}`,
      isSlotLocked: async () => false,
    } as any,
    {} as any,
    {} as any,
    {} as any
  );
  const slots = await slotsService.getAvailableSlots("split-shift", monday);
  assert.deepEqual(
    slots.map((slot) => `${slot.startTime}-${slot.endTime}`),
    ["06:00-07:00", "07:00-08:00", "08:00-09:00", "09:00-10:00", "10:00-11:00",
      "11:00-12:00", "21:00-22:00", "22:00-23:00"]
  );

  const unavailableSlotsService = new BookingsService(
    {
      user: {
        findUnique: async () => ({
          providerProfile: { isAvailable: false, bufferMinutes: 30, workingHours },
        }),
      },
      booking: { findMany: async () => [] },
    } as any,
    {
      getLockKey: (providerId: string, date: string, time: string) =>
        `lock:slot:${providerId}:${date}:${time}`,
      isSlotLocked: async () => false,
    } as any,
    {} as any,
    {} as any,
    {} as any
  );
  assert.deepEqual(await unavailableSlotsService.getAvailableSlots("offline", monday), []);
}

async function testWorkingHoursPreferencePersistence() {
  const persistedWindows: WorkingHourInput[] = [];
  let availabilityUpdate: boolean | undefined;
  let deleteCount = 0;
  const providerUser = {
    id: "provider-account",
    email: "provider@example.invalid",
    password: "secret",
    fullName: "Provider Account",
    role: "PROVIDER",
    providerProfile: {
      id: "provider-profile",
      userId: "provider-account",
      trade: "Plumber",
      experienceYears: 5,
      hourlyRate: 800,
      rating: 0,
      ratingSum: 0,
      reviewCount: 0,
      sectorsCovered: "F-7",
      isVerified: true,
      isAvailable: true,
      bookingPreference: "MANUAL_APPROVAL",
      bufferMinutes: 30,
      workingHours: persistedWindows,
      reviews: [],
    },
  };
  const service = new ProvidersService({
    providerProfile: {
      findUnique: async () => ({ id: "provider-profile" }),
    },
    user: {
      findUnique: async () => providerUser,
    },
    review: {
      groupBy: async () => [],
    },
    $transaction: async (operation: (transaction: any) => Promise<void>) =>
      operation({
        providerProfile: {
          update: async ({ data }: { data: { isAvailable?: boolean } }) => {
            availabilityUpdate = data.isAvailable;
          },
        },
        workingHours: {
          deleteMany: async () => {
            deleteCount += 1;
            persistedWindows.length = 0;
          },
          createMany: async ({ data }: { data: WorkingHourInput[] }) => {
            persistedWindows.push(...data);
          },
        },
      }),
  } as any);

  await service.updatePreferences("provider-account", {
    isAvailable: false,
    workingHours: [
      { dayOfWeek: 1, startTime: "06:00", endTime: "12:00", isWorkingDay: true },
      { dayOfWeek: 1, startTime: "21:00", endTime: "24:00", isWorkingDay: true },
    ],
  });
  assert.equal(availabilityUpdate, false);
  assert.equal(deleteCount, 1);
  assert.deepEqual(
    persistedWindows.map((window) => [window.startTime, window.endTime]),
    [["06:00", "12:00"], ["21:00", "24:00"]]
  );

  await assert.rejects(
    () =>
      service.updatePreferences("provider-account", {
        workingHours: [
          { dayOfWeek: 1, startTime: "09:00", endTime: "13:00", isWorkingDay: true },
          { dayOfWeek: 1, startTime: "12:00", endTime: "17:00", isWorkingDay: true },
        ],
      }),
    /cannot overlap/
  );
  assert.equal(deleteCount, 1);
}

async function testEmptyResults() {
  const emptyRepo = createServiceWithProviders([]);
  assert.deepEqual(await emptyRepo.findAll({ trade: "Plumber", sector: "F-7" }), []);

  const noTradeMatch = createServiceWithProviders([
    makeProvider({ id: "elec", fullName: "Electrician", trade: "Electrician" }),
  ]);
  assert.deepEqual(await noTradeMatch.findAll({ trade: "Carpenter", sector: "F-7" }), []);
}

async function main() {
  await testTradeSynonymAndProfileFiltering();
  await testKeywordSearchFiltering();
  await testReliabilityFloorAndColdStart();
  await testSectorProximityAndFallback();
  await testSectorRankingBadges();
  await testProviderSummaryCountsAndFeaturedRanking();
  await testWeightsAndWsmScoringComponents();
  await testEqualRatesAndNonWorkingOverlap();
  await testRankingAndTieBreaking();
  await testTimezoneIndependentWeekdays();
  await testBufferSemanticsAndAvailabilityConsistency();
  await testDateWorkingHoursAndBookingConflicts();
  await testAvailabilityAndMultipleDailyShifts();
  await testWorkingHoursPreferencePersistence();
  await testEmptyResults();
  console.log(
    "PASS: provider discovery availability, separate daily working shifts, provider trade synonyms, reliability floor, cold-start prior, sector proximity/fallback, dynamic WSM weights, Bayesian rating, price/availability scores, tie-breakers, date/buffer conflict filtering, and empty results. No real database writes."
  );
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
