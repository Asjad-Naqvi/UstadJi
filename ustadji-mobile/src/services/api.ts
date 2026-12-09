// Automatically uses dynamic host IP from Metro or LAN IP for physical phones on Expo Go and localhost for Web
import { Platform, NativeModules } from "react-native";
import {
  readStoredAccessToken,
  removeStoredAccessToken,
  storeAccessToken,
} from "./session-storage";

export interface Review {
  id: string;
  bookingId?: string;
  providerProfileId?: string;
  direction: "CUSTOMER_TO_PROVIDER" | "PROVIDER_TO_CUSTOMER";
  rating: number;
  comment: string | null;
  tags: string[];
  createdAt: string;
  updatedAt?: string;
  reviewer?: { displayName: string };
}

export interface CreateReviewInput {
  bookingId: string;
  rating: number;
  comment?: string;
  tags?: string[];
}

export interface ProviderReviewSummary {
  averageRating: number | null;
  reviewCount: number;
  histogram: { rating: number; count: number }[];
}

export interface ProviderWorkingHour {
  id?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isWorkingDay: boolean;
}

export interface ProviderPublicReview {
  id: string;
  customerName?: string;
  rating: number;
  comment: string | null;
  tags: string[];
  createdAt: string;
  reviewer?: { displayName: string };
}

export interface ProviderReviewPage {
  reviews: Review[];
  nextCursor: string | null;
  summary: ProviderReviewSummary;
}

export type CustomerReviewPage = ProviderReviewPage;

export interface ProviderProfile {
  id: string;
  userId: string;
  avatarUrl?: string | null;
  trade: string;
  experienceYears: number;
  hourlyRate: number;
  rating: number;
  ratingSum: number;
  reviewCount: number;
  sectorsCovered: string;
  isVerified: boolean;
  isAvailable: boolean;
  bookingPreference: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
  bufferMinutes?: number;
  workingHours?: ProviderWorkingHour[];
  reviews?: ProviderPublicReview[];
  recentReviews?: ProviderPublicReview[];
}

export interface Provider {
  id: string;
  fullName: string;
  email?: string;
  phone?: string | null;
  providerProfile: ProviderProfile | null;
  reviewSummary: ProviderReviewSummary;
  completedJobs?: number;
  matching?: {
    matchScore: number;
    matchPercent: number;
    sectorFallback: boolean;
    badges?: string[];
    breakdown: Record<string, number>;
    weightsApplied: Record<string, number>;
  };
}

export interface ProviderSummary {
  categories: { id: string; name: string; count: number }[];
  featuredProviders: Provider[];
}

export interface Booking {
  id: string;
  bookingCode: string;
  customerId: string;
  providerId: string;
  serviceCategory: string;
  issueDescription: string | null;
  diagnosisInspection: boolean;
  appointmentDate: string;
  startTime: string;
  endTime: string;
  estimatedPrice: number;
  status: string;
  matchingState?: string;
  acceptanceDeadline?: string | null;
  cancellationReason?: string | null;
  proposedDate?: string | null;
  proposedStartTime?: string | null;
  proposedEndTime?: string | null;
  rescheduleProposedBy?: "CUSTOMER" | "PROVIDER" | null;
  rescheduleStatus?: "PENDING" | "ACCEPTED" | "DECLINED" | null;
  customer?: {
    id: string;
    fullName: string;
    phone?: string | null;
    customerProfile?: {
      address?: string | null;
      sector?: string | null;
      city?: string | null;
    } | null;
  };
  provider?: {
    id: string;
    fullName: string;
    phone?: string | null;
    providerProfile?: { avatarUrl?: string | null; trade?: string } | null;
  };
  customerReview: Review | null;
  providerReview: Review | null;
  review: Review | null;
}

export interface BookingMessage {
  id: string;
  bookingId: string;
  senderId: string;
  body: string;
  createdAt: string;
  sender: { id: string; fullName: string; role: "CUSTOMER" | "PROVIDER" };
}

export interface BookingAlternativeProvider {
  id: string;
  fullName?: string;
  providerProfile?: {
    avatarUrl?: string | null;
    trade?: string;
    experienceYears?: number;
    hourlyRate?: number;
    rating?: number | null;
    reviewCount?: number;
    isAvailable?: boolean;
  } | null;
  availableForRequestedSlot?: boolean;
  matching?: Provider["matching"];
}

export interface BookingAlternativesResponse {
  bookingId: string;
  providers: BookingAlternativeProvider[];
}

export interface AvailabilitySlot {
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  isLocked: boolean;
  reason?: string;
}

function getHostIp(): string {
  if (Platform.OS === "web") return "localhost";
  const scriptURL = NativeModules.SourceCode?.scriptURL;
  if (scriptURL) {
    const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1]) {
      return match[1];
    }
  }
  return "localhost";
}

export const API_HOST_IP = getHostIp();
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_BASE_URL?.replace(/\/+$/, "") ||
  (typeof __DEV__ !== "undefined" && __DEV__ ? (
  Platform.OS === "web"
    ? "http://localhost:4000"
    : `http://${API_HOST_IP}:4000`) : "");

let accessToken: string | null = null;
export async function clearAgentAuth(): Promise<void> {
  accessToken = null;
  await removeStoredAccessToken();
}
function authenticatedHeaders() {
  if(!accessToken) throw new Error('Please log in to the backend to access bookings.');
  return {'Content-Type':'application/json',Authorization:`Bearer ${accessToken}`};
}
export async function agentChat(body: {sessionId?:string;revision?:number;message?:string;providerId?:string;startTime?:string;endTime?:string;confirm?:boolean}) {
  if(!accessToken) throw new Error('AI chat ke liye backend par dobara login karein. Offline demo login supported nahi.');
  const res = await fetch(`${API_BASE_URL}/agent/chat`, {method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${accessToken}`},body:JSON.stringify(body)});
  const data = await res.json();
  if(!res.ok) throw new Error(Array.isArray(data.message)?data.message.join(', '):data.message||'Agent request failed');
  return data;
}

console.log(`[UstadJi API] Connecting to backend at: ${API_BASE_URL}`);

export const api = {
  // Auth
  async login(email: string, password: string) {
    accessToken = null;
    await removeStoredAccessToken();
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Login failed");
    }
    const data = await res.json();
    if (typeof data.accessToken !== "string" || !data.accessToken) {
      throw new Error("Login response did not contain an access token.");
    }
    await storeAccessToken(data.accessToken);
    accessToken = data.accessToken;
    return data;
  },

  async signup(data: {
    fullName: string;
    email: string;
    password: string;
    role?: string;
    phone?: string;
    city?: string;
    sector?: string;
    address?: string;
    trade?: string;
    hourlyRate?: number;
    experienceYears?: number;
    sectorsCovered?: string;
    bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
  }) {
    await clearAgentAuth();
    const res = await fetch(`${API_BASE_URL}/auth/signup`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      const msg = Array.isArray(err.message) ? err.message.join(", ") : err.message;
      throw new Error(msg || "Signup failed");
    }
    const result = await res.json();
    if (result.accessToken) {
      await storeAccessToken(result.accessToken);
      accessToken = result.accessToken;
    }
    return result;
  },

  async restoreAuthSession() {
    const storedToken = await readStoredAccessToken();
    if (!storedToken) {
      accessToken = null;
      return null;
    }

    accessToken = storedToken;
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: authenticatedHeaders(),
    });
    if (res.status === 401 || res.status === 403) {
      await clearAgentAuth();
      return null;
    }
    if (!res.ok) {
      throw new Error("Could not verify the saved login session.");
    }
    return res.json();
  },

  async updateProfile(data: {
    fullName?: string;
    phone?: string;
    address?: string | null;
    sector?: string;
    city?: string;
    preferredTime?: "morning" | "afternoon" | "evening" | null;
    matchingPreferences?: string[];
  }) {
    const res = await fetch(`${API_BASE_URL}/auth/profile`, {
      method: "PATCH",
      headers: authenticatedHeaders(),
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Profile update failed.");
    }
    return result;
  },

  async requestPasswordReset(email: string) {
    const res = await fetch(`${API_BASE_URL}/auth/request-password-reset`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || "Could not request a code.");
    return result;
  },

  async resetPassword(data: { email: string; code: string; newPassword: string }) {
    const res = await fetch(`${API_BASE_URL}/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Password reset failed.");
    }
    return result;
  },

  // Providers
  async getProviderSummary(): Promise<ProviderSummary> {
    const res = await fetch(`${API_BASE_URL}/providers/summary`);
    if (!res.ok) throw new Error("Failed to fetch provider summary");
    return res.json() as Promise<ProviderSummary>;
  },

  async getProviders(
    tradeOrParams?:
      | string
      | {
          search?: string;
          minRating?: number;
          trade?: string;
          sector?: string;
          date?: string;
          startTime?: string;
          endTime?: string;
          preferredTime?: "morning" | "afternoon" | "evening";
          prefs?: string[];
        },
    sector?: string
  ): Promise<Provider[]> {
    let url = `${API_BASE_URL}/providers`;
    const params = new URLSearchParams();
    if (typeof tradeOrParams === "object" && tradeOrParams !== null) {
      if (tradeOrParams.search) params.append("search", tradeOrParams.search);
      if (tradeOrParams.minRating !== undefined) {
        params.append("minRating", String(tradeOrParams.minRating));
      }
      if (tradeOrParams.trade) params.append("trade", tradeOrParams.trade);
      if (tradeOrParams.sector) params.append("sector", tradeOrParams.sector);
      if (tradeOrParams.date) params.append("date", tradeOrParams.date);
      if (tradeOrParams.startTime) params.append("startTime", tradeOrParams.startTime);
      if (tradeOrParams.endTime) params.append("endTime", tradeOrParams.endTime);
      if (tradeOrParams.preferredTime) params.append("preferredTime", tradeOrParams.preferredTime);
      if (tradeOrParams.prefs && tradeOrParams.prefs.length > 0) {
        params.append("prefs", tradeOrParams.prefs.join(","));
      }
    } else {
      if (tradeOrParams) params.append("trade", tradeOrParams);
      if (sector) params.append("sector", sector);
    }
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url);
    if (!res.ok) throw new Error("Failed to fetch providers");
    return res.json() as Promise<Provider[]>;
  },

  async getProvider(id: string): Promise<Provider> {
    const res = await fetch(`${API_BASE_URL}/providers/${encodeURIComponent(id)}`);
    if (!res.ok) {
      const error = await res.json();
      const message = Array.isArray(error.message) ? error.message.join(", ") : error.message;
      throw new Error(message || "Failed to fetch provider details");
    }
    return res.json() as Promise<Provider>;
  },

  async getFavorites(): Promise<Provider[]> {
    const res = await fetch(`${API_BASE_URL}/favorites`, {
      headers: authenticatedHeaders(),
    });
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Failed to fetch saved providers.");
    }
    return result as Provider[];
  },

  async addFavorite(providerId: string): Promise<Provider> {
    const res = await fetch(`${API_BASE_URL}/favorites/${encodeURIComponent(providerId)}`, {
      method: "POST",
      headers: authenticatedHeaders(),
    });
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Could not save this provider.");
    }
    return result as Provider;
  },

  async removeFavorite(providerId: string): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/favorites/${encodeURIComponent(providerId)}`, {
      method: "DELETE",
      headers: authenticatedHeaders(),
    });
    if (res.status === 204) return;
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Could not remove this provider.");
    }
  },

  async updateProviderProfile(
    id: string,
    data: {
      fullName?: string;
      phone?: string;
      trade?: string;
      experienceYears?: number;
      hourlyRate?: number;
      sectorsCovered?: string;
    }
  ): Promise<Provider> {
    const res = await fetch(
      `${API_BASE_URL}/providers/${encodeURIComponent(id)}/profile`,
      {
        method: "PATCH",
        headers: authenticatedHeaders(),
        body: JSON.stringify(data),
      }
    );
    const result = await res.json();
    if (!res.ok) {
      const message = Array.isArray(result.message) ? result.message.join(", ") : result.message;
      throw new Error(message || "Failed to update provider profile");
    }
    return result as Provider;
  },

  async getProviderReviews(
    id: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<ProviderReviewPage> {
    const params = new URLSearchParams();
    if (options.limit !== undefined) params.append("limit", String(options.limit));
    if (options.cursor) params.append("cursor", options.cursor);
    const query = params.toString();
    const res = await fetch(
      `${API_BASE_URL}/providers/${encodeURIComponent(id)}/reviews${query ? `?${query}` : ""}`
    );
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to fetch provider reviews");
    }
    return res.json() as Promise<ProviderReviewPage>;
  },

  async getCustomerReviews(
    customerId: string,
    options: { limit?: number; cursor?: string } = {}
  ): Promise<CustomerReviewPage> {
    const params = new URLSearchParams();
    if (options.limit !== undefined) params.append("limit", String(options.limit));
    if (options.cursor) params.append("cursor", options.cursor);
    const query = params.toString();
    const res = await fetch(
      `${API_BASE_URL}/customers/${encodeURIComponent(customerId)}/reviews${query ? `?${query}` : ""}`
    );
    if (!res.ok) {
      const err = await res.json();
      const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
      throw new Error(message || "Failed to fetch customer reviews");
    }
    return res.json() as Promise<CustomerReviewPage>;
  },

  async createReview(input: CreateReviewInput): Promise<Review> {
    const res = await fetch(`${API_BASE_URL}/reviews`, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(input),
    });
    if (!res.ok) {
      const err = await res.json();
      const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
      throw new Error(message || "Failed to submit review");
    }
    return res.json() as Promise<Review>;
  },

  async updateProviderPreferences(
    id: string,
    data: {
      isAvailable?: boolean;
      bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
      bufferMinutes?: number;
      workingHours?: {
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        isWorkingDay: boolean;
      }[];
    }
  ): Promise<Provider> {
    const res = await fetch(`${API_BASE_URL}/providers/${encodeURIComponent(id)}/preferences`, {
      method: "PATCH",
      headers: authenticatedHeaders(),
      body: JSON.stringify({ ...data, bookingPreference: "MANUAL_APPROVAL" }),
    });
    if (!res.ok) {
      const err = await res.json();
      const message = Array.isArray(err.message) ? err.message.join(", ") : err.message;
      throw new Error(message || "Failed to update preferences");
    }
    return res.json() as Promise<Provider>;
  },

  // Module 5: Booking & Scheduling
  async getAvailability(
    providerId: string,
    date: string,
    excludeBookingId?: string
  ): Promise<AvailabilitySlot[]> {
    const params = new URLSearchParams({ date });
    if (excludeBookingId) params.set("excludeBookingId", excludeBookingId);
    const res = await fetch(
      `${API_BASE_URL}/bookings/availability/${encodeURIComponent(providerId)}?${params.toString()}`,
      {
        cache: "no-store",
        headers: {
          ...authenticatedHeaders(),
          "Cache-Control": "no-cache, no-store",
        },
      }
    );
    if (!res.ok) throw new Error("Failed to fetch available time slots");
    return res.json() as Promise<AvailabilitySlot[]>;
  },

  async createBooking(data: {
    customerId: string;
    providerId: string;
    originalBookingId?: string;
    diagnosisInspection: boolean;
    serviceCategory: string;
    issueDescription?: string;
    appointmentDate: string;
    startTime: string;
    endTime: string;
    estimatedPrice?: number;
  }) {
    const res = await fetch(`${API_BASE_URL}/bookings`, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to create booking");
    }
    return res.json();
  },

  async getBookings(customerId?: string, providerId?: string, status?: string): Promise<Booking[]> {
    let url = `${API_BASE_URL}/bookings`;
    const params = new URLSearchParams();
    if (customerId) params.append("customerId", customerId);
    if (providerId) params.append("providerId", providerId);
    if (status) params.append("status", status);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url, {headers:authenticatedHeaders()});
    if (!res.ok) throw new Error("Failed to fetch bookings");
    return res.json() as Promise<Booking[]>;
  },

  async getBooking(id: string): Promise<Booking> {
    const res = await fetch(`${API_BASE_URL}/bookings/${id}`, {headers:authenticatedHeaders()});
    if (!res.ok) throw new Error("Failed to fetch booking details");
    return res.json() as Promise<Booking>;
  },

  async getBookingMessages(bookingId: string): Promise<BookingMessage[]> {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/messages`,
      { headers: authenticatedHeaders() }
    );
    const result = await res.json();
    if (!res.ok) {
      throw new Error(result.message || "Could not load booking messages.");
    }
    return result as BookingMessage[];
  },

  async sendBookingMessage(bookingId: string, body: string): Promise<BookingMessage> {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/messages`,
      {
        method: "POST",
        headers: authenticatedHeaders(),
        body: JSON.stringify({ body }),
      }
    );
    const result = await res.json();
    if (!res.ok) {
      throw new Error(result.message || "Could not send booking message.");
    }
    return result as BookingMessage;
  },

  async getBookingAlternatives(bookingId: string): Promise<BookingAlternativesResponse> {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/alternatives`,
      { headers: authenticatedHeaders() }
    );
    if (!res.ok) {
      const error = await res.json().catch(() => null);
      const message = Array.isArray(error?.message)
        ? error.message.join(", ")
        : error?.message;
      throw new Error(message || "Failed to fetch alternative providers");
    }
    return res.json() as Promise<BookingAlternativesResponse>;
  },

  async acceptBooking(bookingId: string, providerId: string) {
    const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/accept`, {
      method: "PATCH",
      headers: authenticatedHeaders(),
      body: JSON.stringify({ providerId }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to accept booking");
    }
    return res.json();
  },

  async rejectBooking(bookingId: string, providerId: string, reason?: string) {
    const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/reject`, {
      method: "PATCH",
      headers: authenticatedHeaders(),
      body: JSON.stringify({ providerId, reason }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to reject booking");
    }
    return res.json();
  },

  async rescheduleBooking(
    bookingId: string,
    data: {
      newDate: string;
      newStartTime: string;
      newEndTime: string;
      reason?: string;
    }
  ) {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/reschedule`,
      {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(data),
      }
    );
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Could not send the reschedule proposal.");
    }
    return res.json() as Promise<Booking>;
  },

  async counterReschedule(
    bookingId: string,
    data: { newDate: string; newStartTime: string; newEndTime: string; reason?: string }
  ): Promise<Booking> {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/reschedule/counter`,
      {
        method: "POST",
        headers: authenticatedHeaders(),
        body: JSON.stringify(data),
      }
    );
    const result = await res.json();
    if (!res.ok) {
      throw new Error(result.message || "Could not send the alternate time suggestion.");
    }
    return result as Booking;
  },

  async respondToReschedule(
    bookingId: string,
    response: "accept" | "decline"
  ): Promise<Booking> {
    const res = await fetch(
      `${API_BASE_URL}/bookings/${encodeURIComponent(bookingId)}/reschedule/${response}`,
      { method: "POST", headers: authenticatedHeaders() }
    );
    const result = await res.json();
    if (!res.ok) {
      throw new Error(result.message || "Could not update the reschedule proposal.");
    }
    return result as Booking;
  },

  async updateBookingStatus(
    bookingId: string,
    status: "IN_PROGRESS" | "COMPLETED" | "CANCELLED" | "DISPUTED",
    reason?: string,
    changedBy?: "CUSTOMER" | "PROVIDER" | "ADMIN"
  ) {
    const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/status`, {
      method: "PATCH",
      headers: authenticatedHeaders(),
      body: JSON.stringify({ status, reason, changedBy }),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to update booking status");
    }
    return res.json();
  },
};

export async function restoreAuthSession() {
  return api.restoreAuthSession();
}
