import { PrismaService } from "../prisma/prisma.service";

export type RatingHistogramEntry = { rating: number; count: number };
export type ReviewSummary = {
  averageRating: number | null;
  reviewCount: number;
  histogram: RatingHistogramEntry[];
};

type GroupedRating = {
  rating: number;
  _count: { _all: number };
  providerProfileId?: string;
  customerId?: string;
};

function emptySummaries(ids: string[]): Map<string, ReviewSummary> {
  const summaries = new Map<string, ReviewSummary>();
  for (const id of ids) {
    summaries.set(id, {
      averageRating: null,
      reviewCount: 0,
      histogram: [1, 2, 3, 4, 5].map((rating) => ({ rating, count: 0 })),
    });
  }
  return summaries;
}

function summarizeGroups(
  ids: string[],
  groupedRatings: GroupedRating[],
  subjectField: "providerProfileId" | "customerId"
): Map<string, ReviewSummary> {
  const summaries = emptySummaries(ids);

  const totals = new Map<string, { count: number; sum: number }>();
  for (const row of groupedRatings) {
    const id = row[subjectField];
    if (!id) continue;
    const summary = summaries.get(id);
    if (!summary) continue;
    const count = row._count._all;
    const bucket = summary.histogram[row.rating - 1];
    if (bucket) bucket.count = count;
    const total = totals.get(id) ?? { count: 0, sum: 0 };
    total.count += count;
    total.sum += row.rating * count;
    totals.set(id, total);
  }

  for (const [id, total] of totals) {
    const summary = summaries.get(id);
    if (!summary) continue;
    summary.reviewCount = total.count;
    summary.averageRating = Math.round((total.sum / total.count) * 100) / 100;
  }
  return summaries;
}

export async function getReviewSummaries(
  prisma: PrismaService,
  providerProfileIds: string[]
): Promise<Map<string, ReviewSummary>> {
  if (providerProfileIds.length === 0) return emptySummaries(providerProfileIds);
  const groupedRatings = await prisma.review.groupBy({
    by: ["providerProfileId", "rating"],
    where: {
      providerProfileId: { in: providerProfileIds },
      direction: "CUSTOMER_TO_PROVIDER",
    },
    _count: { _all: true },
  });
  return summarizeGroups(providerProfileIds, groupedRatings, "providerProfileId");
}

export async function getCustomerReviewSummaries(
  prisma: PrismaService,
  customerIds: string[]
): Promise<Map<string, ReviewSummary>> {
  if (customerIds.length === 0) return emptySummaries(customerIds);
  const groupedRatings = await prisma.review.groupBy({
    by: ["customerId", "rating"],
    where: {
      customerId: { in: customerIds },
      direction: "PROVIDER_TO_CUSTOMER",
    },
    _count: { _all: true },
  });
  return summarizeGroups(customerIds, groupedRatings, "customerId");
}

export function safeReviewerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || "Customer";
  return `${parts[0]} ${parts.slice(1).map((part) => `${part[0]}.`).join(" ")}`;
}
