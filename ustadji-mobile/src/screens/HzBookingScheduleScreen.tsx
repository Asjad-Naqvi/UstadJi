import { BRAND } from "../theme/brand";
import React, { useRef, useState, useEffect } from "react";
import {
  AppState,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import {
  Calendar,
  Clock,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  XCircle,
  Zap,
  CarFront,
  Lock,
  Star,
  MessageCircle,
} from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { HzServiceDetails } from "../components/HzServiceDetails";
import { BrandIcon } from "../components/BrandIcon";
import { ProviderAvatar } from "../components/ProviderAvatar";
import { api, Booking } from "../services/api";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";
import {
  formatLocalDate,
  isMoreThanTenMinutesBeforeAppointment,
} from "../services/local-date";
import { formatReviewTag } from "../services/review-tags";
import type { AlternativeBookingParams } from "../services/booking-recovery";
import {
  getAlternativeBookingParams,
} from "../services/booking-recovery";

interface Slot {
  startTime: string;
  endTime: string;
  isAvailable: boolean;
  isLocked: boolean;
  reason?: string;
}

export const HzBookingScheduleScreen: React.FC<{
  onNavigate: (s: string) => void;
  currentUser?: any;
  selectedTrade?: string | null;
  refreshKey?: number;
  onSelectBooking?: (booking: any, screenName: string) => void;
  onFindAlternatives?: (params: AlternativeBookingParams) => void;
  onReschedule?: (booking: Booking, mode?: "reschedule" | "reschedule-counter") => void;
  onChat?: (booking: Booking) => void;
}> = ({
  onNavigate,
  currentUser,
  selectedTrade,
  refreshKey = 0,
  onSelectBooking,
  onFindAlternatives,
  onReschedule,
  onChat,
}) => {
  const [activeTab, setActiveTab] = useState<"my_bookings" | "book_slot">("my_bookings");
  const [myBookings, setMyBookings] = useState<any[]>([]);
  const [providers, setProviders] = useState<any[]>([]);
  const [selectedProvider, setSelectedProvider] = useState<any>(null);
  const [selectedDate, setSelectedDate] = useState<string>(() =>
    formatLocalDate(new Date(Date.now() + 86400000))
  );
  const [slots, setSlots] = useState<Slot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [issueDescription, setIssueDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [bookingSuccess, setBookingSuccess] = useState<any>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [availabilityRefreshKey, setAvailabilityRefreshKey] = useState(0);
  const slotRequestId = useRef(0);
  const lastSlotContext = useRef<string | null>(null);

  const customerId = currentUser?.id;

  // Load customer bookings or providers with real-time polling
  useEffect(() => {
    let interval: any;
    if (activeTab === "my_bookings") {
      loadMyBookings();
      interval = setInterval(() => {
        loadMyBookingsSilently();
      }, 4000);
    } else {
      loadProviders();
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [activeTab, customerId, selectedTrade, refreshKey]);

  // Load slots when provider or date changes
  useEffect(() => {
    if (activeTab !== "book_slot" || !selectedProvider) return;
    const contextKey = JSON.stringify([selectedProvider.id, selectedDate, activeTab]);
    const preserveSelection = lastSlotContext.current === contextKey;
    lastSlotContext.current = contextKey;
    void loadSlots(selectedProvider.id, selectedDate, preserveSelection);
  }, [selectedProvider, selectedDate, activeTab, availabilityRefreshKey]);

  useEffect(() => {
    if (activeTab !== "book_slot" || !selectedProvider) return;
    const interval = setInterval(() => {
      setAvailabilityRefreshKey((key) => key + 1);
    }, 15000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setAvailabilityRefreshKey((key) => key + 1);
      }
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [activeTab, selectedProvider?.id]);

  async function loadMyBookings() {
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await api.getBookings(customerId);
      setMyBookings(data);
    } catch {
      setErrorMsg("Failed to load customer bookings from backend");
    } finally {
      setLoading(false);
    }
  }

  async function loadMyBookingsSilently() {
    try {
      const data = await api.getBookings(customerId);
      setMyBookings(data);
      setErrorMsg(null);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : "Could not refresh customer bookings."
      );
    }
  }

  async function loadProviders() {
    try {
      setLoading(true);
      const data = await api.getProviders(selectedTrade ? { trade: selectedTrade } : undefined);
      setProviders(data);
      if (data.length > 0 && (!selectedProvider || !data.some((p: any) => p.id === selectedProvider.id))) {
        setSelectedProvider(data[0]);
      }
    } catch {
      setErrorMsg("Failed to load providers from backend");
    } finally {
      setLoading(false);
    }
  }

  async function loadSlots(
    providerId: string,
    date: string,
    preserveSelection = false
  ) {
    const requestId = ++slotRequestId.current;
    setSlots([]);
    if (!preserveSelection) setSelectedSlot(null);
    try {
      setLoading(true);
      setErrorMsg(null);
      const data = await api.getAvailability(providerId, date);
      if (requestId !== slotRequestId.current) return;
      setSlots(data);
      setSelectedSlot((previous) =>
        previous
          ? data.find(
              (slot) =>
                slot.startTime === previous.startTime &&
                slot.endTime === previous.endTime &&
                slot.isAvailable &&
                !slot.isLocked
            ) ?? null
          : null
      );
    } catch (err) {
      if (requestId === slotRequestId.current) {
        setSlots([]);
        setSelectedSlot(null);
        setErrorMsg((err as Error).message);
      }
    } finally {
      if (requestId === slotRequestId.current) setLoading(false);
    }
  }

  const handleCreateBooking = async () => {
    if (!selectedProvider || !selectedSlot || !customerId) {
      setErrorMsg("Sign in and select a provider and available time before booking.");
      return;
    }

    try {
      setLoading(true);
      setErrorMsg(null);

      const res = await api.createBooking({
        customerId,
        providerId: selectedProvider.id,
        diagnosisInspection: false,
        serviceCategory: selectedProvider.providerProfile?.trade || "Home Service",
        issueDescription: issueDescription.trim() || "General service request",
        appointmentDate: selectedDate,
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        estimatedPrice: selectedProvider.providerProfile?.hourlyRate,
      });

      setBookingSuccess(res);
      loadSlots(selectedProvider.id, selectedDate);

      // Automatically navigate user based on initial booking status
      if (res.status === "PENDING_ACCEPTANCE" && onSelectBooking) {
        onSelectBooking(res, "awaiting");
      } else if (res.status === "SCHEDULED" && onSelectBooking) {
        onSelectBooking(res, "job-status");
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const [dateOptions] = useState(() => {
    const labels = ["Tomorrow", "In 2 Days", "In 3 Days"];
    return labels.map((label, index) => {
      const date = new Date();
      date.setDate(date.getDate() + index + 1);
      const value = [
        date.getFullYear(),
        String(date.getMonth() + 1).padStart(2, "0"),
        String(date.getDate()).padStart(2, "0"),
      ].join("-");
      return {
        label,
        val: value,
        month: date.toLocaleString("en-US", { month: "short" }),
        day: date.getDate(),
      };
    });
  });

  const pendingBookings = myBookings.filter((b) => b.status === "PENDING_ACCEPTANCE");
  const activeBookings = myBookings.filter((b) => b.status === "SCHEDULED" || b.status === "IN_PROGRESS");
  const rejectedBookings = myBookings.filter((b) => b.status === "REJECTED" || b.status === "EXPIRED");
  const pastBookings = myBookings.filter((b) => b.status === "COMPLETED" || b.status === "DISPUTED" || b.status === "CANCELLED");

  return (
    <ScrollView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate("home")}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Customer Bookings & Scheduling</Text>
          <Text style={styles.subtitle}>Track active orders & manage reservations</Text>
        </View>
      </View>

      {/* MODE TABS (MY BOOKINGS vs BOOK NEW SLOT) */}
      <View style={styles.tabGroup}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "my_bookings" && styles.tabBtnActive]}
          onPress={() => setActiveTab("my_bookings")}
        >
          <Text style={[styles.tabBtnText, activeTab === "my_bookings" && styles.tabBtnTextActive]}>
            My Orders ({myBookings.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === "book_slot" && styles.tabBtnActive]}
          onPress={() => setActiveTab("book_slot")}
        >
          <Text style={[styles.tabBtnText, activeTab === "book_slot" && styles.tabBtnTextActive]}>
            Book New Slot (M5)
          </Text>
        </TouchableOpacity>
      </View>

      {/* MY BOOKINGS LIST VIEW */}
      {activeTab === "my_bookings" ? (
        <View style={{ gap: 14, marginBottom: 30 }}>
          {loading && myBookings.length === 0 && (
            <ActivityIndicator size="small" color={BRAND.navy} style={{ marginVertical: 20 }} />
          )}

          {errorMsg && (
            <View style={styles.errorBox}>
              <AlertCircle size={18} color={BRAND.navy} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {!loading && myBookings.length === 0 && (
            <HzCard style={{ padding: 24, alignItems: "center", gap: 10, marginVertical: 20 }}>
              <Clock size={44} color={BRAND.navy58} />
              <Text style={{ fontSize: 16, fontWeight: "700", color: BRAND.navy }}>No Bookings Found</Text>
              <Text style={{ fontSize: 12, color: BRAND.navy75, textAlign: "center" }}>
                You haven&apos;t placed any service reservations yet. Select an Ustad to get started!
              </Text>
              <HzButton
                label="Book a Service Provider Now"
                style={{ marginTop: 10 }}
                onPress={() => setActiveTab("book_slot")}
              />
            </HzCard>
          )}

          {/* 1. WAITING FOR CONFIRMATION SECTION */}
          {pendingBookings.length > 0 && (
            <View style={{ gap: 8 }}>
              <View style={styles.groupHeaderRow}>
                <BrandIcon icon={Clock} variant="inline" size={16} />
                <Text style={styles.groupHeader}>Waiting for Confirmation ({pendingBookings.length})</Text>
              </View>
              {pendingBookings.map((b) => (
                <HzCard key={b.id} style={styles.pendingCard}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <Text style={{ flex: 1, minWidth: 0, flexShrink: 1, fontSize: 14, fontWeight: "700", color: BRAND.navy }}>
                      {b.bookingCode} • {b.serviceCategory}
                    </Text>
                    <View style={styles.pendingBadge}>
                      <Text style={styles.pendingBadgeText}>WAITING CONFIRMATION</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: BRAND.navy, marginTop: 4 }}>
                    {b.issueDescription}
                  </Text>
                  <Text style={{ fontSize: 12, color: BRAND.navy75, marginTop: 2 }}>
                    Requested for: {b.provider?.fullName || "Assigned Provider"}
                  </Text>
                  <View style={styles.infoRow}>
                    <BrandIcon icon={Calendar} variant="inline" size={14} />
                    <Text style={styles.infoText}>
                      {String(b.appointmentDate).slice(0, 10)} at {b.startTime} - {b.endTime} • 30m Response Timer
                    </Text>
                  </View>
                  <BookingRescheduleProposal
                    booking={b}
                    role="CUSTOMER"
                    onUpdated={(updated) => {
                      setMyBookings((current) =>
                        current.map((item) => item.id === updated.id ? updated : item)
                      );
                    }}
                    onSuggestAnotherTime={() => onReschedule?.(b, "reschedule-counter")}
                    onChat={() => onChat?.(b)}
                  />
                  <View style={styles.bookingActionRow}>
                    {b.rescheduleStatus !== "PENDING" &&
                    isMoreThanTenMinutesBeforeAppointment(
                      String(b.appointmentDate),
                      b.startTime
                    ) ? (
                      <HzButton
                        label="Propose Reschedule"
                        variant="secondary"
                        style={styles.bookingAction}
                        onPress={() => onReschedule?.(b)}
                      />
                    ) : null}
                    {b.rescheduleStatus !== "PENDING" ? (
                      <TouchableOpacity
                        style={styles.chatAction}
                        onPress={() => onChat?.(b)}
                        accessibilityRole="button"
                        accessibilityLabel="Chat about this booking"
                      >
                        <BrandIcon icon={MessageCircle} variant="inline" size={15} />
                        <Text style={styles.chatActionText}>Chat</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <HzButton
                    label="View 30m Countdown Timer →"
                    style={{ marginTop: 10, height: 38, backgroundColor: BRAND.navy }}
                    onPress={() => onSelectBooking && onSelectBooking(b, "awaiting")}
                  />
                </HzCard>
              ))}
            </View>
          )}

          {/* 2. ACCEPTED / ON THE WAY / ACTIVE JOBS SECTION */}
          {activeBookings.length > 0 && (
            <View style={{ gap: 8 }}>
              <View style={styles.groupHeaderRow}>
                <BrandIcon icon={CarFront} variant="inline" size={16} />
                <Text style={styles.groupHeader}>Accepted &amp; On The Way ({activeBookings.length})</Text>
              </View>
              {activeBookings.map((b) => (
                <HzCard key={b.id} style={{ padding: 16, borderColor: BRAND.navy, borderWidth: 1.5 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <Text style={{ flex: 1, minWidth: 0, flexShrink: 1, fontSize: 14, fontWeight: "700", color: BRAND.navy }}>
                      {b.bookingCode} • {b.serviceCategory}
                    </Text>
                    <View
                      style={[
                        styles.scheduledBadge,
                        { backgroundColor: b.status === "IN_PROGRESS" ? BRAND.navy14 : BRAND.ice50 },
                      ]}
                    >
                      <BrandIcon
                        icon={b.status === "IN_PROGRESS" ? Zap : CarFront}
                        variant="inline"
                        size={12}
                      />
                      <Text
                        style={[
                          styles.scheduledBadgeText,
                          { color: b.status === "IN_PROGRESS" ? BRAND.navy : BRAND.navy },
                        ]}
                      >
                        {b.status === "IN_PROGRESS" ? "IN PROGRESS (ON SITE)" : "ACCEPTED (ON THE WAY)"}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: BRAND.navy, marginTop: 4 }}>
                    {b.issueDescription}
                  </Text>
                  <Text style={{ fontSize: 12, color: BRAND.navy75, marginTop: 2 }}>
                    Technician: {b.provider?.fullName || "Assigned Technician"}
                  </Text>
                  <View style={styles.infoRow}>
                    <BrandIcon icon={Calendar} variant="inline" size={14} />
                    <Text style={[styles.infoText, { fontWeight: "700" }]}>
                      Appointment: {String(b.appointmentDate).slice(0, 10)} at {b.startTime} - {b.endTime} • PKR {b.estimatedPrice}
                    </Text>
                  </View>
                  <BookingRescheduleProposal
                    booking={b}
                    role="CUSTOMER"
                    onUpdated={(updated) => {
                      setMyBookings((current) =>
                        current.map((item) => item.id === updated.id ? updated : item)
                      );
                    }}
                    onSuggestAnotherTime={() => onReschedule?.(b, "reschedule-counter")}
                    onChat={() => onChat?.(b)}
                  />
                  <View style={styles.bookingActionRow}>
                    {b.status === "SCHEDULED" &&
                    b.rescheduleStatus !== "PENDING" &&
                    isMoreThanTenMinutesBeforeAppointment(
                      String(b.appointmentDate),
                      b.startTime
                    ) ? (
                      <HzButton
                        label="Propose Reschedule"
                        variant="secondary"
                        style={styles.bookingAction}
                        onPress={() => onReschedule?.(b)}
                      />
                    ) : null}
                    {b.rescheduleStatus !== "PENDING" ? (
                      <TouchableOpacity
                        style={styles.chatAction}
                        onPress={() => onChat?.(b)}
                        accessibilityRole="button"
                        accessibilityLabel="Chat about this booking"
                      >
                        <BrandIcon icon={MessageCircle} variant="inline" size={15} />
                        <Text style={styles.chatActionText}>Chat</Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                  <HzButton
                    label="Track Job Status & Location →"
                    style={{ marginTop: 10, height: 38, backgroundColor: BRAND.navy }}
                    onPress={() => onSelectBooking && onSelectBooking(b, "job-status")}
                  />
                </HzCard>
              ))}
            </View>
          )}

          {/* 3. REJECTED / DECLINED REQUESTS SECTION */}
          {rejectedBookings.length > 0 && (
            <View style={{ gap: 8 }}>
              <View style={styles.groupHeaderRow}>
                <BrandIcon icon={XCircle} variant="inline" size={16} />
                <Text style={styles.groupHeader}>Declined Requests ({rejectedBookings.length})</Text>
              </View>
              {rejectedBookings.map((b) => (
                <HzCard key={b.id} style={{ padding: 14, backgroundColor: BRAND.ice35, borderColor: BRAND.navy14, borderWidth: 1 }}>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
                    <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND.navy }}>
                      {b.bookingCode} • {b.serviceCategory}
                    </Text>
                    <View style={{ backgroundColor: "rgba(220, 38, 38, 0.15)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
                      <Text style={{ fontSize: 10, fontWeight: "700", color: "#DC2626" }}>
                        {b.status === "EXPIRED" ? "NO RESPONSE" : "DECLINED"}
                      </Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 12, color: "#555555", marginTop: 4 }}>
                    {b.status === "EXPIRED"
                      ? `${b.provider?.fullName || "The provider"} did not respond within the allowed time`
                      : `${b.provider?.fullName || "The provider"} could not accept this request`}
                    {` (${String(b.appointmentDate).slice(0, 10)}).`}
                  </Text>
                  {getAlternativeBookingParams(b) && (
                    <HzButton
                      label="Find Alternative Providers →"
                      style={{ marginTop: 8, height: 36, backgroundColor: BRAND.navy }}
                      onPress={() => {
                        const params = getAlternativeBookingParams(b);
                        if (params) onFindAlternatives?.(params);
                      }}
                    />
                  )}
                </HzCard>
              ))}
            </View>
          )}

          {/* 4. COMPLETED & PAST JOBS SECTION */}
          {pastBookings.length > 0 && (
            <View style={{ gap: 8 }}>
              <View style={styles.groupHeaderRow}>
                <BrandIcon icon={CheckCircle} variant="inline" size={16} />
                <Text style={styles.groupHeader}>Completed &amp; Dispute History ({pastBookings.length})</Text>
              </View>
              {pastBookings.map((b) => {
                const customerReview = b.customerReview ?? b.review;
                const providerReview = b.providerReview;
                return (
                  <HzCard key={b.id} style={{ padding: 14 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND.navy }}>
                        {b.bookingCode} • {b.serviceCategory}
                      </Text>
                      <View
                        style={[
                          styles.pastBadge,
                          b.status === "COMPLETED" && { backgroundColor: BRAND.ice50 },
                          b.status === "DISPUTED" && { backgroundColor: BRAND.ice50 },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pastBadgeText,
                            b.status === "COMPLETED" && { color: BRAND.navy },
                            b.status === "DISPUTED" && { color: BRAND.navy },
                          ]}
                        >
                          {b.status}
                        </Text>
                      </View>
                    </View>
                    <Text style={{ fontSize: 12, color: BRAND.navy75, marginTop: 2 }}>
                      Technician: {b.provider?.fullName || "Provider"} • {String(b.appointmentDate).slice(0, 10)}
                    </Text>
                    {b.status === "COMPLETED" && customerReview && (
                      <View style={styles.savedRating}>
                        <View style={styles.reviewedBadge}>
                          <Text style={styles.reviewedBadgeText}>Reviewed</Text>
                        </View>
                        {[1, 2, 3, 4, 5].map((rating) => (
                          <Star
                            key={rating}
                            size={14}
                            color={BRAND.navy}
                            fill={rating <= customerReview.rating ? BRAND.navy : "transparent"}
                          />
                        ))}
                        <Text style={styles.savedRatingText}>Your saved rating</Text>
                      </View>
                    )}
                    {b.status === "COMPLETED" && customerReview?.tags.length > 0 ? (
                      <Text style={styles.providerFeedbackComment}>
                        {customerReview.tags.map(formatReviewTag).join(" · ")}
                      </Text>
                    ) : null}
                    {b.status === "COMPLETED" && providerReview && (
                      <View style={styles.providerFeedback}>
                        <Text style={styles.providerFeedbackTitle}>
                          Provider rated you {providerReview.rating}/5
                        </Text>
                        <View style={styles.savedRating}>
                          {[1, 2, 3, 4, 5].map((rating) => (
                            <Star
                              key={rating}
                              size={14}
                              color={BRAND.navy}
                              fill={rating <= providerReview.rating ? BRAND.navy : "transparent"}
                            />
                          ))}
                        </View>
                        {providerReview.comment ? (
                          <Text style={styles.providerFeedbackComment}>{providerReview.comment}</Text>
                        ) : null}
                        {providerReview.tags.length > 0 ? (
                          <Text style={styles.providerFeedbackComment}>
                            {providerReview.tags.map(formatReviewTag).join(" · ")}
                          </Text>
                        ) : null}
                      </View>
                    )}
                    <HzButton
                      label={b.status === "COMPLETED" && !customerReview ? "Rate Service" : "View Itemized Invoice & Details →"}
                      style={{ marginTop: 8, height: 36, backgroundColor: b.status === "COMPLETED" ? BRAND.navy : BRAND.navy }}
                      onPress={() => onSelectBooking && onSelectBooking(b, b.status === "DISPUTED" ? "job-status" : "invoice-view")}
                    />
                  </HzCard>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        <>
          {/* SUCCESS CONFIRMATION BANNER */}
          {bookingSuccess && (
            <HzCard style={styles.successCard}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <CheckCircle size={24} color={BRAND.navy} />
                <Text style={styles.successTitle}>
                  {bookingSuccess.status === "SCHEDULED"
                    ? "Booking Confirmed! (Instant)"
                    : "Request Sent! (30-Min Window Active)"}
                </Text>
              </View>
              <Text style={styles.successText}>
                Booking Code: <Text style={{ fontWeight: "700" }}>{bookingSuccess.bookingCode}</Text>
              </Text>
              <Text style={styles.successText}>
                Status: <Text style={{ fontWeight: "700", color: bookingSuccess.status === "SCHEDULED" ? BRAND.navy : BRAND.navy }}>
                  {bookingSuccess.status}
                </Text>
              </Text>
              <Text style={styles.successText}>
                Appointment: {selectedDate} at {bookingSuccess.startTime} - {bookingSuccess.endTime}
              </Text>
              {bookingSuccess.acceptanceDeadline && (
                <View style={styles.deadlineWarning}>
                  <BrandIcon icon={Clock} variant="inline" size={14} />
                  <Text style={styles.deadlineWarningText}>
                    Provider 30-minute response timer started. Will automatically expire if unanswered.
                  </Text>
                </View>
              )}

              <HzButton
                label="Track In My Orders Tab"
                onPress={() => setActiveTab("my_bookings")}
                style={{ marginTop: 12 }}
              />
            </HzCard>
          )}

          {/* ERROR MESSAGE */}
          {errorMsg && (
            <View style={styles.errorBox}>
              <AlertCircle size={18} color={BRAND.navy} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* 1. SELECT PROVIDER */}
          <Text style={styles.sectionTitle}>1. Select Service Provider</Text>
          <View style={styles.providerRow}>
            {providers.map((p) => {
              const isSelected = selectedProvider?.id === p.id;

              return (
                <TouchableOpacity
                  key={p.id}
                  style={[styles.providerCard, isSelected && styles.providerCardSelected]}
                  onPress={() => setSelectedProvider(p)}
                >
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flex: 1 }}>
                      <ProviderAvatar
                        name={p.fullName}
                        avatarUrl={p.providerProfile?.avatarUrl}
                        size={36}
                      />
                      <Text style={[styles.pName, isSelected && { color: BRAND.white }]}>{p.fullName}</Text>
                    </View>
                  </View>
                  <Text style={[styles.pTrade, isSelected && { color: BRAND.white }]}>
                    {p.providerProfile?.trade} • PKR {p.providerProfile?.hourlyRate}/hr
                  </Text>
                  <Text style={[styles.pBuffer, isSelected && { color: BRAND.ice }]}>
                    Required buffer gap: {p.providerProfile?.bufferMinutes || 30} mins
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* 2. SELECT DATE */}
          <Text style={styles.sectionTitle}>2. Select Appointment Date</Text>
          <View style={styles.dateRow}>
            {dateOptions.map((opt) => (
              <TouchableOpacity
                key={opt.val}
                style={[styles.dateChip, selectedDate === opt.val && styles.dateChipSelected]}
                onPress={() => setSelectedDate(opt.val)}
              >
                <Calendar size={14} color={selectedDate === opt.val ? BRAND.white : BRAND.navy} />
                <Text style={[styles.dateText, selectedDate === opt.val && { color: BRAND.white }]}>
                  {opt.label} ({opt.day})
                </Text>
                <Text
                  style={[
                    styles.dateMonth,
                    selectedDate === opt.val && { color: BRAND.ice },
                  ]}
                >
                  {opt.month}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* 3. TIME SLOTS */}
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 12 }}>
            <Text style={styles.sectionTitle}>3. Real-Time Time Slots</Text>
            {loading && <ActivityIndicator size="small" color={BRAND.navy} />}
          </View>

          <Text style={styles.slotSubtitle}>
            Locks slot temporarily in Redis to prevent concurrent double-booking.
          </Text>

          <View style={styles.slotsGrid}>
            {slots.map((slot, i) => {
              const isSelected = selectedSlot?.startTime === slot.startTime;

              return (
                <TouchableOpacity
                  key={i}
                  disabled={!slot.isAvailable}
                  style={[
                    styles.slotBtn,
                    !slot.isAvailable && styles.slotDisabled,
                    isSelected && styles.slotSelected,
                  ]}
                  onPress={() => setSelectedSlot(slot)}
                >
                  <Clock
                    size={14}
                    color={
                      isSelected
                        ? BRAND.white
                        : !slot.isAvailable
                        ? BRAND.navy58
                        : BRAND.navy
                    }
                  />
                  <Text
                    style={[
                      styles.slotTime,
                      isSelected && { color: BRAND.white },
                      !slot.isAvailable && { color: BRAND.navy58 },
                    ]}
                  >
                    {slot.startTime} - {slot.endTime}
                  </Text>
                  {!slot.isAvailable && (
                    <View style={styles.slotStatusRow}>
                      {slot.isLocked ? <BrandIcon icon={Lock} variant="inline" size={12} /> : null}
                      <Text style={styles.slotStatusLabel}>{slot.isLocked ? "Locked" : "Booked"}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>4. Service Details</Text>
          <HzServiceDetails
            description={issueDescription}
            onDescriptionChange={setIssueDescription}
          />

          {/* SUBMIT BUTTON */}
          <View style={{ marginTop: 24 }}>
            <HzButton
              label={
                loading
                  ? "Reserving Slot..."
                  : selectedSlot
                  ? `Reserve ${selectedSlot.startTime} & Confirm`
                  : "Select an Available Time Slot"
              }
              disabled={!selectedSlot || loading}
              onPress={handleCreateBooking}
            />
          </View>
        </>
      )}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  tabGroup: {
    flexDirection: "row",
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: BRAND.navy,
  },
  tabBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  tabBtnTextActive: {
    color: BRAND.white,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  subtitle: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  groupHeader: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
    marginTop: 4,
  },
  groupHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: BRAND.navy,
    fontWeight: "600",
  },
  pendingCard: {
    padding: 16,
    backgroundColor: BRAND.ice35,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  pendingBadge: {
    backgroundColor: BRAND.ice50,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  pendingBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.navy,
  },
  scheduledBadge: {
    backgroundColor: BRAND.navy14,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  scheduledBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.navy,
  },
  pastBadge: {
    backgroundColor: BRAND.ice,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  pastBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.navy75,
  },
  successCard: {
    backgroundColor: BRAND.ice35,
    borderColor: BRAND.navy,
    marginBottom: 16,
  },
  successTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
  },
  successText: {
    fontSize: 13,
    color: BRAND.navy,
    marginTop: 3,
  },
  deadlineWarning: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginTop: 8,
  },
  deadlineWarningText: {
    flex: 1,
    fontSize: 11,
    color: BRAND.navy,
    fontWeight: "600",
  },
  errorBox: {
    backgroundColor: BRAND.ice50,
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 14,
  },
  errorText: {
    fontSize: 12,
    color: BRAND.navy,
    flex: 1,
  },
  savedRating: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  reviewedBadge: {
    backgroundColor: BRAND.ice,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  reviewedBadgeText: {
    color: BRAND.navy,
    fontSize: 10,
    fontWeight: "700",
  },
  savedRatingText: {
    color: BRAND.navy75,
    fontSize: 11,
  },
  providerFeedback: {
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
    marginTop: 8,
    paddingTop: 8,
  },
  providerFeedbackTitle: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "700",
  },
  providerFeedbackComment: {
    color: BRAND.navy75,
    fontSize: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
    marginBottom: 8,
    marginTop: 6,
  },
  providerRow: {
    gap: 8,
    marginBottom: 14,
  },
  providerCard: {
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  providerCardSelected: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  pName: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  pTrade: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  pBuffer: {
    fontSize: 11,
    color: BRAND.navy58,
    marginTop: 2,
  },
  dateRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  dateChip: {
    flexDirection: "row",
    flexWrap: "wrap",
    minWidth: 96,
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  dateChipSelected: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  dateText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
    flexShrink: 1,
  },
  dateMonth: {
    fontSize: 11,
    fontWeight: "700",
    color: BRAND.navy58,
    flexBasis: "100%",
    textAlign: "center",
  },
  bookingActionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  bookingAction: {
    minHeight: 38,
    flexGrow: 1,
  },
  chatAction: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
  },
  chatActionText: {
    color: BRAND.navy,
    fontWeight: "700",
    fontSize: 12,
  },
  slotSubtitle: {
    fontSize: 11,
    color: BRAND.navy75,
    marginBottom: 10,
  },
  slotsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  slotBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.white,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    minWidth: "48%",
  },
  slotSelected: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  slotDisabled: {
    backgroundColor: BRAND.ice,
    borderColor: BRAND.navy14,
  },
  slotTime: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  slotStatusLabel: {
    fontSize: 10,
    color: BRAND.navy,
    marginLeft: "auto",
  },
  slotStatusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
});
