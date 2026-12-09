import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  GetProvidersQueryDto,
  UpdateProviderProfileDto,
} from "./dto/get-providers.dto";
import { getReviewSummaries, safeReviewerName } from "../reviews/review-summary";
import { normalizePakistanPhone } from "../auth/dto/auth.dto";
import { isTestOrDemoAccount } from "../common/account-filter";

type WeightKey = "rating" | "proximity" | "reliability" | "price" | "availability";

const BASE_WEIGHTS: Record<WeightKey, number> = {
  rating: 0.30,
  proximity: 0.25,
  reliability: 0.20,
  price: 0.15,
  availability: 0.10,
};

const PREF_TO_WEIGHT: Record<string, WeightKey> = {
  "best-rated": "rating",
  "closest": "proximity",
  "best-value": "price",
  "available-soonest": "availability",
  "most-jobs": "reliability",
};

const TRADE_SYNONYMS: Record<string, string[]> = {
  plumber: ["plumber", "plumbing", "sanitary", "pipe"],
  electrician: ["electrician", "electrical", "wiring"],
  hvac: ["hvac", "ac", "air conditioning", "cooling"],
  carpenter: ["carpenter", "carpentry", "wood"],
  painter: ["painter", "painting", "paint"],
  cleaner: ["cleaner", "cleaning"],
  appliance: ["appliance", "appliances"],
};

const TRADE_CATEGORY_NAMES: Record<string, string> = {
  plumber: "Plumbing",
  electrician: "Electrician",
  hvac: "AC Repair",
  carpenter: "Carpentry",
  painter: "Painting",
  cleaner: "Cleaning",
  appliance: "Appliance",
};

const SHIFT_WINDOWS: Record<"morning" | "afternoon" | "evening", [number, number]> = {
  morning: [7 * 60, 12 * 60],
  afternoon: [12 * 60, 17 * 60],
  evening: [17 * 60, 21 * 60],
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round4(v: number): number {
  return Math.round(v * 10000) / 10000;
}

export function getCalendarDayOfWeek(date: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return NaN;
  const [, year, month, day] = match;
  return new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay();
}

export function isWithinWorkingHours(
  workingHours: readonly {
    dayOfWeek: number;
    startTime: string;
    endTime: string;
    isWorkingDay: boolean;
  }[],
  date: string,
  startTime: string,
  endTime: string
): boolean {
  const dayOfWeek = getCalendarDayOfWeek(date);
  const requestedStart = toMinutes(startTime);
  const requestedEnd = toMinutes(endTime);
  if (requestedStart >= requestedEnd) return false;

  return workingHours.some(
    (window) =>
      window.dayOfWeek === dayOfWeek &&
      window.isWorkingDay &&
      requestedStart >= toMinutes(window.startTime) &&
      requestedEnd <= toMinutes(window.endTime)
  );
}

function normalizeText(value: string): string {
  return value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function getTradeCategoryId(trade: string): string {
  const normalizedTrade = normalizeText(trade);
  const tradeTokens = normalizedTrade.split(" ").filter(Boolean);

  for (const [categoryId, synonyms] of Object.entries(TRADE_SYNONYMS)) {
    const matchesCategory = synonyms.some((synonym) => {
      const normalizedSynonym = normalizeText(synonym);
      if (normalizedSynonym.includes(" ")) {
        return ` ${normalizedTrade} `.includes(` ${normalizedSynonym} `);
      }
      return tradeTokens.includes(normalizedSynonym);
    });
    if (matchesCategory) return categoryId;
  }

  return normalizedTrade.replace(/\s+/g, "-") || "other";
}

function getPakistanLocalDate(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Karachi",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).formatToParts(date);
  const part = (type: string) => parts.find((value) => value.type === type)?.value;
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function normalizeSector(value: string): string {
  return value
    .normalize("NFKC")
    .toUpperCase()
    .replace(/\s*\/\s*/g, "/")
    .replace(/\s*-\s*/g, "-")
    .trim();
}

@Injectable()
export class ProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  private matchesTrade(providerTrade: string, queryTrade: string): boolean {
    const pNormalized = normalizeText(providerTrade);
    const qNormalized = normalizeText(queryTrade);
    if (!qNormalized) return false;

    const providerTokens = pNormalized.split(" ").filter(Boolean);
    const queryTokens = qNormalized.split(" ").filter(Boolean);
    if (queryTokens.length === 1 && qNormalized.length >= 3) {
      if (providerTokens.some((token) => token === qNormalized || token.startsWith(qNormalized))) {
        return true;
      }
    } else if (qNormalized.length >= 3 && pNormalized === qNormalized) {
      return true;
    }

    for (const terms of Object.values(TRADE_SYNONYMS)) {
      const queryMatches = terms.some((term) => {
        const normalizedTerm = normalizeText(term);
        if (normalizedTerm.length < 3) {
          return qNormalized === normalizedTerm || queryTokens.includes(normalizedTerm);
        }
        if (qNormalized === normalizedTerm) return true;
        if (normalizedTerm.includes(" ")) {
          return ` ${qNormalized} `.includes(` ${normalizedTerm} `);
        }
        return qNormalized.length >= 3 && queryTokens.some((token) => token === normalizedTerm);
      });
      const providerMatches = terms.some((term) => {
        const normalizedTerm = normalizeText(term);
        if (normalizedTerm.length < 3) {
          return providerTokens.includes(normalizedTerm);
        }
        return pNormalized === normalizedTerm ||
          pNormalized.includes(normalizedTerm) ||
          providerTokens.includes(normalizedTerm);
      });
      if (queryMatches && providerMatches) {
        return true;
      }
    }
    return false;
  }

  private matchesSearch(fullName: string, trade: string, sectorsCovered: string, search: string): boolean {
    const terms = normalizeText(search).split(" ").filter(Boolean);
    if (terms.length === 0) return true;

    const searchableFields = [fullName, trade, sectorsCovered].map(normalizeText);
    return terms.every((term) => searchableFields.some((field) => field.includes(term)));
  }

  private getSectorProximity(sectorsCovered: string, customerSector?: string): {
    matched: boolean;
    score: number;
  } {
    if (!customerSector || !customerSector.trim()) {
      return { matched: true, score: 0.5 };
    }

    const tokens = sectorsCovered
      .split(",")
      .map(normalizeSector)
      .filter(Boolean);

    const target = normalizeSector(customerSector);
    const baseTarget = target.split("/")[0]; // e.g. "F-7/2" -> "F-7"
    const zoneTarget = baseTarget.split("-")[0]; // e.g. "F-7" -> "F"

    if (tokens.some((t) => t === target)) {
      return { matched: true, score: 1.0 };
    }
    if (tokens.some((t) => t.split("/")[0] === baseTarget)) {
      return { matched: true, score: 0.85 };
    }
    if (
      tokens.some(
        (t) =>
          t === "ISLAMABAD" ||
          (zoneTarget.length === 1 && t.startsWith(`${zoneTarget}-`))
      )
    ) {
      return { matched: true, score: 0.55 };
    }

    return { matched: false, score: 0.2 };
  }

  private computeWeights(prefsRaw?: string): Record<WeightKey, number> {
    const weights: Record<WeightKey, number> = { ...BASE_WEIGHTS };
    if (prefsRaw) {
      const uniquePrefs = Array.from(
        new Set(
          prefsRaw
            .split(",")
            .map((p) => p.trim().toLowerCase())
            .filter((p) => p in PREF_TO_WEIGHT)
        )
      ).slice(0, 2);

      for (const pref of uniquePrefs) {
        const key = PREF_TO_WEIGHT[pref];
        weights[key] += 0.20;
      }
    }

    const total = Object.values(weights).reduce((acc, w) => acc + w, 0);
    return {
      rating: round4(weights.rating / total),
      proximity: round4(weights.proximity / total),
      reliability: round4(weights.reliability / total),
      price: round4(weights.price / total),
      availability: round4(weights.availability / total),
    };
  }

  async findAll(queryOrTrade?: GetProvidersQueryDto | string, sector?: string) {
    const query: GetProvidersQueryDto =
      typeof queryOrTrade === "string" || typeof sector === "string"
        ? {
            trade: typeof queryOrTrade === "string" ? queryOrTrade : undefined,
            sector,
          }
        : queryOrTrade || {};
    const providers = await this.prisma.user.findMany({
      where: { role: "PROVIDER" },
      include: {
        providerProfile: {
          include: {
            workingHours: true,
            reviews: {
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 3,
              select: {
                id: true,
                rating: true,
                comment: true,
                tags: true,
                createdAt: true,
                customer: { select: { fullName: true } },
              },
            },
          },
        },
        providerBookings: {
          select: {
            status: true,
            appointmentDate: true,
            startTime: true,
            endTime: true,
          },
        },
      },
    });

    // Stage 1: Hard Filters (do not gate on isVerified)
    const activeBookingStatuses = new Set(["PENDING_ACCEPTANCE", "SCHEDULED", "IN_PROGRESS"]);
    const terminalStatuses = new Set(["COMPLETED", "CANCELLED", "REJECTED", "EXPIRED"]);
    const searchQuery = query.search?.trim() ?? "";
    const hasExplicitSearch = searchQuery.length > 0;

    const preSectorCandidates = providers.filter((p) => {
      if (isTestOrDemoAccount(p)) return false;
      const profile = p.providerProfile;
      if (!profile || profile.isAvailable === false) return false;

      if (
        hasExplicitSearch &&
        !this.matchesSearch(p.fullName, profile.trade, profile.sectorsCovered, searchQuery)
      ) {
        return false;
      }

      // Trade filter
      if (query.trade && !this.matchesTrade(profile.trade, query.trade)) {
        return false;
      }

      // Reliability floor for established providers (cold-start protection for < 5 terminal bookings)
      const bookings = p.providerBookings || [];
      const terminal = bookings.filter((b) => terminalStatuses.has(b.status));
      if (!hasExplicitSearch && terminal.length >= 5) {
        const completed = terminal.filter((b) => b.status === "COMPLETED").length;
        if (completed / terminal.length < 0.60) {
          return false;
        }
      }

      // Working-hours & booking overlap check when date is provided
      if (query.date) {
        const dayOfWeek = getCalendarDayOfWeek(query.date);
        const workingWindows = profile.workingHours.filter(
          (window) => window.dayOfWeek === dayOfWeek && window.isWorkingDay
        );
        if (workingWindows.length === 0) return false;

        if (query.startTime && query.endTime) {
          const reqStart = toMinutes(query.startTime);
          const reqEnd = toMinutes(query.endTime);
          if (
            reqStart >= reqEnd ||
            !isWithinWorkingHours(
              profile.workingHours,
              query.date,
              query.startTime,
              query.endTime
            )
          ) {
            return false;
          }

          const buffer = profile.bufferMinutes ?? 30;
          const dateKey = query.date;
          const hasConflict = bookings.some((b) => {
            if (!activeBookingStatuses.has(b.status)) return false;
            const bDate = new Date(b.appointmentDate).toISOString().slice(0, 10);
            if (bDate !== dateKey) return false;
            const bStart = toMinutes(b.startTime) - buffer;
            const bEnd = toMinutes(b.endTime) + buffer;
            return reqStart < bEnd && reqEnd > bStart;
          });
          if (hasConflict) return false;
        }
      }

      return true;
    });

    // Sector filter with controlled fallback
    const sectorMatched = query.sector && !hasExplicitSearch
      ? preSectorCandidates.filter(
          (p) => this.getSectorProximity(p.providerProfile!.sectorsCovered, query.sector).matched
        )
      : preSectorCandidates;

    const sectorFallback = Boolean(
      query.sector &&
      !hasExplicitSearch &&
      sectorMatched.length === 0 &&
      preSectorCandidates.length > 0
    );
    const candidates = sectorFallback ? preSectorCandidates : sectorMatched;

    if (candidates.length === 0) {
      return [];
    }

    const reviewSummaries = await getReviewSummaries(
      this.prisma,
      candidates.map((candidate) => candidate.providerProfile!.id)
    );
    const minRating = query.minRating;
    const matchingCandidates = minRating === undefined
      ? candidates
      : candidates.filter((candidate) => {
          const profile = candidate.providerProfile!;
          const currentRating =
            reviewSummaries.get(profile.id)?.averageRating ?? profile.rating;
          return currentRating >= minRating;
        });

    if (matchingCandidates.length === 0) {
      return [];
    }

    // Stage 2: Weighted Sum Model (WSM)
    const weights = this.computeWeights(query.prefs);
    const rates = matchingCandidates.map((c) => c.providerProfile!.hourlyRate);
    const minRate = Math.min(...rates);
    const maxRate = Math.max(...rates);
    const todayDate = getPakistanLocalDate(new Date());
    const todayDay = getCalendarDayOfWeek(todayDate);

    const C = 4.2;
    const m = 10;

    const scored = matchingCandidates.map((p) => {
      const profile = p.providerProfile!;
      const bookings = p.providerBookings || [];
      const terminal = bookings.filter((b) => terminalStatuses.has(b.status));
      const completed = terminal.filter((b) => b.status === "COMPLETED").length;

      // 1. Bayesian Rating [0, 1]
      const bayesian = (profile.reviewCount * profile.rating + m * C) / (profile.reviewCount + m);
      const sRating = clamp((bayesian - 1) / 4, 0, 1);

      // 2. Reliability [0, 1] (0.75 cold-start prior)
      const sReliability =
        terminal.length < 5
          ? 0.75
          : 0.7 * (completed / terminal.length) + 0.3 * Math.min(completed / 50, 1);

      // 3. Sector Proximity [0, 1]
      const sProximity = this.getSectorProximity(profile.sectorsCovered, query.sector).score;

      // 4. Price Competitiveness [0, 1]
      const sPrice =
        maxRate === minRate
          ? 1.0
          : clamp(1 - (profile.hourlyRate - minRate) / (maxRate - minRate), 0, 1);

      // 5. Availability & Shift Match [0, 1]
      let shiftOverlap = 0.6;
      if (query.preferredTime && SHIFT_WINDOWS[query.preferredTime]) {
        const [winStart, winEnd] = SHIFT_WINDOWS[query.preferredTime];
        const hasOverlap = profile.workingHours.some(
          (wh) =>
            wh.isWorkingDay &&
            toMinutes(wh.startTime) < winEnd &&
            toMinutes(wh.endTime) > winStart
        );
        shiftOverlap = hasOverlap ? 0.6 : 0.2;
      }
      const confirmBonus = profile.bookingPreference === "AUTO_CONFIRM" ? 0.4 : 0.2;
      const sAvailability = clamp(shiftOverlap + confirmBonus, 0, 1);

      const matchScore = round4(
        weights.rating * sRating +
          weights.proximity * sProximity +
          weights.reliability * sReliability +
          weights.price * sPrice +
          weights.availability * sAvailability
      );

      const { password, providerBookings, ...safeUser } = p;
      const { reviews, ...safeProfile } = safeUser.providerProfile!;
      const reviewSummary = reviewSummaries.get(safeProfile.id);
      const currentRating = reviewSummary?.averageRating ?? profile.rating;
      const currentReviewCount = reviewSummary?.reviewCount || profile.reviewCount;
      const availableToday =
        (!query.date || query.date === todayDate) &&
        profile.isAvailable &&
        profile.workingHours.some(
          (window) => window.dayOfWeek === todayDay && window.isWorkingDay
        );
      const badges = [
        ...(query.sector && !sectorFallback && sProximity >= 0.85 ? ["Nearest Sector"] : []),
        ...(currentReviewCount > 0 && currentRating >= 4.5 ? ["Top Rated"] : []),
        ...(availableToday ? ["Available Today"] : []),
      ];
      return {
        ...safeUser,
        providerProfile: {
          ...safeProfile,
          recentReviews: reviews.map(({ customer, ...review }) => ({
            ...review,
            reviewer: { displayName: safeReviewerName(customer.fullName) },
          })),
        },
        reviewSummary,
        matching: {
          matchScore,
          matchPercent: Math.round(matchScore * 100),
          sectorFallback,
          badges,
          breakdown: {
            rating: round4(sRating),
            reliability: round4(sReliability),
            proximity: round4(sProximity),
            price: round4(sPrice),
            availability: round4(sAvailability),
          },
          weightsApplied: weights,
        },
      };
    });

    // Sort descending by matchScore, tie-break by reviewCount desc, then hourlyRate asc
    scored.sort((a, b) => {
      if (b.matching.matchScore !== a.matching.matchScore) {
        return b.matching.matchScore - a.matching.matchScore;
      }
      const revDiff = (b.providerProfile?.reviewCount || 0) - (a.providerProfile?.reviewCount || 0);
      if (revDiff !== 0) return revDiff;
      return (a.providerProfile?.hourlyRate || 0) - (b.providerProfile?.hourlyRate || 0);
    });

    return scored;
  }

  async getSummary() {
    const providers = await this.prisma.user.findMany({
      where: { role: "PROVIDER" },
      select: {
        id: true,
        fullName: true,
        email: true,
        providerProfile: {
          select: {
            id: true,
            userId: true,
            trade: true,
            experienceYears: true,
            hourlyRate: true,
            rating: true,
            ratingSum: true,
            reviewCount: true,
            sectorsCovered: true,
            avatarUrl: true,
            isVerified: true,
            isAvailable: true,
            bookingPreference: true,
            bufferMinutes: true,
          },
        },
      },
    });
    const availableProviders = providers.filter(
      (provider) =>
        !isTestOrDemoAccount(provider) && provider.providerProfile?.isAvailable
    );

    const counts = new Map<string, number>(
      Object.keys(TRADE_SYNONYMS).map((categoryId) => [categoryId, 0])
    );
    const categoryNames = new Map(Object.entries(TRADE_CATEGORY_NAMES));
    for (const provider of availableProviders) {
      const profile = provider.providerProfile;
      if (!profile) continue;

      const categoryId = getTradeCategoryId(profile.trade);
      counts.set(categoryId, (counts.get(categoryId) ?? 0) + 1);
      if (!categoryNames.has(categoryId)) {
        categoryNames.set(categoryId, profile.trade.trim() || "Other");
      }
    }

    const reviewSummaries = await getReviewSummaries(
      this.prisma,
      availableProviders.flatMap((provider) =>
        provider.providerProfile ? [provider.providerProfile.id] : []
      )
    );
    const featuredProviders = availableProviders
      .flatMap((provider) => {
        const profile = provider.providerProfile;
        if (!profile) return [];
        const reviewSummary = reviewSummaries.get(profile.id);
        if (
          !reviewSummary ||
          reviewSummary.reviewCount === 0 ||
          (reviewSummary.averageRating ?? 0) < 4
        ) {
          return [];
        }
        return [{ ...provider, providerProfile: profile, reviewSummary }];
      })
      .sort((a, b) => {
        const ratingDifference =
          (b.reviewSummary.averageRating ?? 0) - (a.reviewSummary.averageRating ?? 0);
        if (ratingDifference !== 0) return ratingDifference;
        const reviewDifference = b.reviewSummary.reviewCount - a.reviewSummary.reviewCount;
        if (reviewDifference !== 0) return reviewDifference;
        return a.providerProfile.hourlyRate - b.providerProfile.hourlyRate;
      })
      .slice(0, 3);

    return {
      categories: [...counts].map(([id, count]) => ({
        id,
        name: categoryNames.get(id) ?? id,
        count,
      })),
      featuredProviders,
    };
  }

  async findOne(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        providerProfile: {
          include: {
            workingHours: true,
            reviews: {
              where: { direction: "CUSTOMER_TO_PROVIDER" },
              orderBy: [{ createdAt: "desc" }, { id: "desc" }],
              take: 3,
              select: {
                id: true,
                rating: true,
                comment: true,
                tags: true,
                createdAt: true,
                customer: { select: { fullName: true } },
              },
            },
          },
        },
        providerBookings: {
          where: { status: "COMPLETED" },
          select: { id: true },
        },
      },
    });

    if (!user || !user.providerProfile || isTestOrDemoAccount(user)) {
      throw new NotFoundException("Provider not found");
    }

    const { password, providerBookings, ...safeUser } = user;
    const { reviews, ...safeProfile } = safeUser.providerProfile;
    const summaries = await getReviewSummaries(this.prisma, [safeProfile.id]);
    const summary = summaries.get(safeProfile.id);
    const recentReviews = reviews.map(({ customer, ...review }) => {
      const customerName = safeReviewerName(customer.fullName);
      return {
        ...review,
        customerName,
        reviewer: { displayName: customerName },
      };
    });
    return {
      ...safeUser,
      completedJobs: providerBookings?.length ?? 0,
      providerProfile: {
        ...safeProfile,
        rating: summary?.averageRating ?? safeProfile.rating,
        reviewCount: summary?.reviewCount ?? safeProfile.reviewCount,
        workingHours: safeProfile.workingHours.filter((window) => window.isWorkingDay),
        reviews: recentReviews,
        recentReviews,
      },
      reviewSummary: summary,
    };
  }

  async updateProfile(
    providerUserId: string,
    actorUserId: string,
    data: UpdateProviderProfileDto
  ) {
    const provider = await this.prisma.providerProfile.findUnique({
      where: { userId: providerUserId },
      select: { userId: true },
    });

    if (!provider) {
      throw new NotFoundException("Provider profile not found");
    }
    if (provider.userId !== actorUserId) {
      throw new ForbiddenException("You can only update your own provider profile.");
    }

    const userData: { fullName?: string; phone?: string } = {};
    if (data.fullName !== undefined) userData.fullName = data.fullName.trim();
    if (data.phone !== undefined) userData.phone = normalizePakistanPhone(data.phone);

    const profileData: {
      trade?: string;
      experienceYears?: number;
      hourlyRate?: number;
      sectorsCovered?: string;
      avatarUrl?: string | null;
    } = {};
    if (data.trade !== undefined) profileData.trade = data.trade.trim();
    if (data.experienceYears !== undefined) profileData.experienceYears = data.experienceYears;
    if (data.hourlyRate !== undefined) profileData.hourlyRate = data.hourlyRate;
    if (data.sectorsCovered !== undefined) {
      profileData.sectorsCovered = data.sectorsCovered.trim();
    }
    if (data.avatarUrl !== undefined) {
      profileData.avatarUrl = data.avatarUrl?.trim() || null;
    }

    if (Object.keys(userData).length === 0 && Object.keys(profileData).length === 0) {
      throw new BadRequestException("Provide at least one provider profile field to update.");
    }

    try {
      await this.prisma.$transaction(async (transaction) => {
        if (Object.keys(userData).length > 0) {
          await transaction.user.update({
            where: { id: providerUserId },
            data: userData,
          });
        }
        if (Object.keys(profileData).length > 0) {
          await transaction.providerProfile.update({
            where: { userId: providerUserId },
            data: profileData,
          });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("An account with this phone number already exists.");
      }
      throw error;
    }

    return this.findOne(providerUserId);
  }

  async updatePreferences(
    userId: string,
    data: {
      bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
      bufferMinutes?: number;
      isAvailable?: boolean;
      workingHours?: {
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        isWorkingDay: boolean;
      }[];
    }
  ) {
    const provider = await this.prisma.providerProfile.findUnique({
      where: { userId },
    });

    if (!provider) {
      throw new NotFoundException("Provider profile not found");
    }

    if (data.workingHours !== undefined) {
      for (const window of data.workingHours) {
        if (!window.isWorkingDay) continue;
        const start = toMinutes(window.startTime);
        const end = toMinutes(window.endTime);
        const validStart = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(window.startTime);
        const validEnd = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/.test(window.endTime);
        if (!validStart || !validEnd || end <= start) {
          throw new BadRequestException("Working-hour windows must be valid times within one day.");
        }
      }

      const windowsByDay = new Map<number, { start: number; end: number }[]>();
      for (const window of data.workingHours.filter((entry) => entry.isWorkingDay)) {
        const windows = windowsByDay.get(window.dayOfWeek) || [];
        windows.push({
          start: toMinutes(window.startTime),
          end: toMinutes(window.endTime),
        });
        windowsByDay.set(window.dayOfWeek, windows);
      }
      for (const windows of windowsByDay.values()) {
        windows.sort((a, b) => a.start - b.start);
        for (let index = 1; index < windows.length; index += 1) {
          if (windows[index].start < windows[index - 1].end) {
            throw new BadRequestException("Working-hour windows on the same day cannot overlap.");
          }
        }
      }
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.providerProfile.update({
        where: { userId },
        data: {
          ...(data.bookingPreference && { bookingPreference: data.bookingPreference }),
          ...(data.bufferMinutes !== undefined && { bufferMinutes: data.bufferMinutes }),
          ...(data.isAvailable !== undefined && { isAvailable: data.isAvailable }),
        },
      });

      if (data.workingHours !== undefined) {
        await transaction.workingHours.deleteMany({ where: { providerId: provider.id } });
        if (data.workingHours.length > 0) {
          await transaction.workingHours.createMany({
            data: data.workingHours.map((window) => ({
              providerId: provider.id,
              dayOfWeek: window.dayOfWeek,
              startTime: window.startTime,
              endTime: window.endTime,
              isWorkingDay: window.isWorkingDay,
            })),
          });
        }
      }
    });

    return this.findOne(userId);
  }
}
