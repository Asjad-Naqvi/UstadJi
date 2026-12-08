import type { Booking } from "./api";

export type AlternativeBookingParams = {
  bookingId: string;
  excludeProviderId: string;
};

export function getAlternativeBookingParams(
  booking: Pick<Booking, "id" | "providerId" | "status" | "matchingState">
): AlternativeBookingParams | null {
  if (
    !["REJECTED", "EXPIRED"].includes(booking.status) ||
    booking.matchingState !== "CUSTOMER_ACTION_REQUIRED" ||
    !booking.id ||
    !booking.providerId
  ) {
    return null;
  }

  return { bookingId: booking.id, excludeProviderId: booking.providerId };
}

export function parseOfferDeadline(deadline: string | null | undefined): number | null {
  if (!deadline) return null;
  const timestamp = Date.parse(deadline);
  return Number.isFinite(timestamp) ? timestamp : null;
}

export function keepEarliestOfferDeadline(
  currentDeadline: number | null,
  incomingDeadline: number | null
): number | null {
  if (incomingDeadline === null) return currentDeadline;
  return currentDeadline === null
    ? incomingDeadline
    : Math.min(currentDeadline, incomingDeadline);
}

export function getRemainingResponseSeconds(
  deadline: string | number | null | undefined,
  now = Date.now()
): number | null {
  const deadlineMs = typeof deadline === "number" ? deadline : parseOfferDeadline(deadline);
  if (deadlineMs === null) return null;
  return Math.max(0, Math.ceil((deadlineMs - now) / 1000));
}
