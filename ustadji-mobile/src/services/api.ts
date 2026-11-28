// Automatically uses dynamic host IP from Metro or LAN IP for physical phones on Expo Go and localhost for Web
import { Platform, NativeModules } from "react-native";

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
export function clearAgentAuth() { accessToken = null; }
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

console.log(`🌐 [UstadJi API] Connecting to backend at: ${API_BASE_URL}`);

export const api = {
  // Auth
  async login(email: string, password: string) {
    accessToken = null;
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
    clearAgentAuth();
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
<<<<<<< HEAD
    const account = await res.json();
    accessToken = account.accessToken;
    return account;
=======
    const result = await res.json();
    if (result.accessToken) {
      agentToken = result.accessToken;
    }
    return result;
>>>>>>> ayesha/workspace
  },

  // Providers
  async getProviders(
    tradeOrParams?:
      | string
      | {
          trade?: string;
          sector?: string;
          date?: string;
          startTime?: string;
          endTime?: string;
          preferredTime?: "morning" | "afternoon" | "evening";
          prefs?: string[];
        },
    sector?: string
  ) {
    let url = `${API_BASE_URL}/providers`;
    const params = new URLSearchParams();
    if (typeof tradeOrParams === "object" && tradeOrParams !== null) {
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
    return res.json();
  },

  async getProvider(id: string) {
    const res = await fetch(`${API_BASE_URL}/providers/${id}`);
    if (!res.ok) throw new Error("Failed to fetch provider details");
    return res.json();
  },

  async updateProviderPreferences(
    id: string,
    data: {
      bookingPreference?: "AUTO_CONFIRM" | "MANUAL_APPROVAL";
      bufferMinutes?: number;
      workingHours?: {
        dayOfWeek: number;
        startTime: string;
        endTime: string;
        isWorkingDay: boolean;
      }[];
    }
  ) {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (agentToken) headers.Authorization = `Bearer ${agentToken}`;
    const res = await fetch(`${API_BASE_URL}/providers/${id}/preferences`, {
      method: "PATCH",
      headers,
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to update preferences");
    }
    return res.json();
  },

  // Module 5: Booking & Scheduling
  async getAvailability(providerId: string, date: string) {
    const res = await fetch(
      `${API_BASE_URL}/bookings/availability/${providerId}?date=${date}`, {headers:authenticatedHeaders()}
    );
    if (!res.ok) throw new Error("Failed to fetch available time slots");
    return res.json();
  },

  async createBooking(data: {
    customerId: string;
    providerId: string;
    serviceCategory: string;
    issueDescription: string;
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

  async getBookings(customerId?: string, providerId?: string, status?: string) {
    let url = `${API_BASE_URL}/bookings`;
    const params = new URLSearchParams();
    if (customerId) params.append("customerId", customerId);
    if (providerId) params.append("providerId", providerId);
    if (status) params.append("status", status);
    if (params.toString()) url += `?${params.toString()}`;

    const res = await fetch(url, {headers:authenticatedHeaders()});
    if (!res.ok) throw new Error("Failed to fetch bookings");
    return res.json();
  },

  async getBooking(id: string) {
    const res = await fetch(`${API_BASE_URL}/bookings/${id}`, {headers:authenticatedHeaders()});
    if (!res.ok) throw new Error("Failed to fetch booking details");
    return res.json();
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
      requestedBy?: "CUSTOMER" | "PROVIDER";
    }
  ) {
    const res = await fetch(`${API_BASE_URL}/bookings/${bookingId}/reschedule`, {
      method: "POST",
      headers: authenticatedHeaders(),
      body: JSON.stringify(data),
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.message || "Failed to reschedule booking");
    }
    return res.json();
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
