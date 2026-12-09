import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  ActivityIndicator,
} from "react-native";
import { ArrowLeft, Bell, Clock } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";

import { api, Booking, ProviderReviewSummary } from "../services/api";

interface HzProviderDashboardScreenProps {
  onViewJob: (booking?: any) => void;
  onViewInbox: () => void;
  onViewServiceHistory: () => void;
  onBack?: () => void;
  currentUser?: any;
  refreshKey?: number;
  onBookingUpdated?: (booking: Booking) => void;
  onReschedule: (
    booking: Booking,
    mode?: "reschedule" | "reschedule-counter"
  ) => void;
  onChat: (booking: Booking) => void;
}

export const HzProviderDashboardScreen: React.FC<HzProviderDashboardScreenProps> = ({
  onViewJob,
  onViewInbox,
  onViewServiceHistory,
  onBack,
  currentUser,
  refreshKey = 0,
  onBookingUpdated,
  onReschedule,
  onChat,
}) => {
  const [isAvailable, setIsAvailable] = useState(
    currentUser?.providerProfile?.isAvailable ?? true
  );
  const [availabilitySaving, setAvailabilitySaving] = useState(false);
  const [availabilityError, setAvailabilityError] = useState<string | null>(null);
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [activeJob, setActiveJob] = useState<any | null>(null);
  const [loading, setLoading] = useState(Boolean(currentUser?.id));
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const providerId = currentUser?.id || "";
  const providerName = currentUser?.fullName || "Service Provider";
  const effectiveLoading = Boolean(providerId) && loading;
  const effectiveDashboardError = providerId
    ? dashboardError
    : "Provider account is unavailable.";
  const [reviewSummary, setReviewSummary] = useState<ProviderReviewSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!providerId) return;

    void fetchDashboardData();
    const interval = setInterval(() => {
      void fetchDashboardDataSilently();
    }, 4000);
    return () => clearInterval(interval);
  }, [providerId, retryKey, refreshKey]);

  const handleAvailabilityToggle = async () => {
    if (!providerId) {
      setAvailabilityError("Your provider account could not be identified.");
      return;
    }

    const previousValue = isAvailable;
    const nextValue = !previousValue;
    setIsAvailable(nextValue);
    setAvailabilitySaving(true);
    setAvailabilityError(null);
    try {
      const updatedProvider = await api.updateProviderPreferences(providerId, {
        isAvailable: nextValue,
      });
      setIsAvailable(updatedProvider.providerProfile?.isAvailable ?? nextValue);
    } catch (error) {
      setIsAvailable(previousValue);
      setAvailabilityError(
        error instanceof Error ? error.message : "Could not update your availability."
      );
    } finally {
      setAvailabilitySaving(false);
    }
  };

  React.useEffect(() => {
    let active = true;
    if (!providerId) return () => {
      active = false;
    };

    void api
      .getProvider(providerId)
      .then((provider) => {
        if (active) {
          setReviewSummary(provider.reviewSummary);
          setIsAvailable(provider.providerProfile?.isAvailable ?? true);
          setSummaryError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setSummaryError(error instanceof Error ? error.message : "Could not load rating summary");
        }
      });

    return () => {
      active = false;
    };
  }, [providerId, refreshKey]);

  async function fetchDashboardData() {
    if (!providerId) {
      setDashboardError("Provider account is unavailable.");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setDashboardError(null);
      const [pending, inProgress, scheduled, provider] = await Promise.all([
        api.getBookings(undefined, providerId, "PENDING_ACCEPTANCE"),
        api.getBookings(undefined, providerId, "IN_PROGRESS"),
        api.getBookings(undefined, providerId, "SCHEDULED"),
        api.getProvider(providerId).catch(() => null),
      ]);
      setPendingRequests(pending);
      if (provider) {
        setReviewSummary(provider.reviewSummary);
        setIsAvailable(provider.providerProfile?.isAvailable ?? true);
      }

      if (inProgress.length > 0) {
        setActiveJob(inProgress[0]);
      } else if (scheduled.length > 0) {
        setActiveJob(scheduled[0]);
      } else {
        setActiveJob(null);
      }
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Could not load provider dashboard data."
      );
    } finally {
      setLoading(false);
    }
  }

  async function fetchDashboardDataSilently() {
    if (!providerId) return;
    try {
      const [pending, inProgress, scheduled, provider] = await Promise.all([
        api.getBookings(undefined, providerId, "PENDING_ACCEPTANCE"),
        api.getBookings(undefined, providerId, "IN_PROGRESS"),
        api.getBookings(undefined, providerId, "SCHEDULED"),
        api.getProvider(providerId).catch(() => null),
      ]);
      setPendingRequests(pending);
      if (provider) {
        setReviewSummary(provider.reviewSummary);
        setIsAvailable(provider.providerProfile?.isAvailable ?? true);
      }

      if (inProgress.length > 0) {
        setActiveJob(inProgress[0]);
      } else if (scheduled.length > 0) {
        setActiveJob(scheduled[0]);
      } else {
        setActiveJob(null);
      }
      setDashboardError(null);
    } catch (error) {
      setDashboardError(
        error instanceof Error ? error.message : "Could not refresh provider dashboard data."
      );
    }
  }

  const retryDashboard = () => {
    setDashboardError(null);
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const handleAcceptDirect = async (booking: any) => {
    try {
      setLoading(true);
      await api.acceptBooking(booking.id, providerId);
      Alert.alert("Job Accepted", `Booking ${booking.bookingCode} accepted. Moved to Active / Scheduled Jobs.`);
      await fetchDashboardData();
    } catch (e) {
      Alert.alert("Error Accepting Job", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeclineDirect = async (booking: any) => {
    try {
      setLoading(true);
      await api.rejectBooking(booking.id, providerId, "Provider unavailable");
      Alert.alert("Request Declined", "Customer has been notified and slot released.");
      await fetchDashboardData();
    } catch (e) {
      Alert.alert("Error Declining Job", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const latestPending = pendingRequests[0];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Provider Header WITH BACK BUTTON */}
      <View style={styles.header}>
        {onBack && (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <ArrowLeft size={22} color={BRAND.navy} />
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }}>
          <Text style={styles.providerName}>{providerName}</Text>
          <Text style={styles.providerTrade}>Verified Service Provider • Islamabad</Text>
        </View>
        <TouchableOpacity style={styles.bellBtn} onPress={onViewInbox}>
          <Bell size={20} color={BRAND.navy} />
          {pendingRequests.length > 0 && <View style={styles.notificationDot} />}
        </TouchableOpacity>
      </View>

      {/* Your Status Toggle */}
      <HzCard style={styles.statusCard}>
        <View style={styles.statusRow}>
          <View>
            <Text style={styles.statusTitle}>Your Status</Text>
            <Text style={[styles.statusSubtitle, { color: isAvailable ? BRAND.navy : BRAND.navy58 }]}>
              {isAvailable ? "Available for new bookings" : "Unavailable (Hidden from consumers)"}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.statusTogglePill, { backgroundColor: isAvailable ? BRAND.navy : BRAND.ice }]}
            onPress={() => void handleAvailabilityToggle()}
            disabled={availabilitySaving}
            accessibilityRole="switch"
            accessibilityState={{ checked: isAvailable, disabled: availabilitySaving }}
          >
            {availabilitySaving ? (
              <ActivityIndicator size="small" color={isAvailable ? BRAND.white : BRAND.navy} />
            ) : (
              <Text style={[styles.statusToggleText, { color: isAvailable ? BRAND.white : BRAND.navy }]}>
                {isAvailable ? "Online" : "Offline"}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </HzCard>
      {availabilityError ? (
        <Text style={styles.errorText}>{availabilityError}</Text>
      ) : null}
      {effectiveLoading ? (
        <View style={styles.dataStatusCard}>
          <ActivityIndicator color={BRAND.navy} />
          <Text style={styles.dataStatusText}>Loading dashboard…</Text>
        </View>
      ) : effectiveDashboardError ? (
        <View style={styles.dataStatusCard}>
          <Text style={styles.dataErrorText}>{effectiveDashboardError}</Text>
          {providerId ? (
            <HzButton label="Retry" variant="secondary" onPress={retryDashboard} />
          ) : null}
        </View>
      ) : null}

      {/* Stats Row */}
      <View style={styles.statsGrid}>
        <View style={styles.statTile}>
          <Text style={styles.statVal}>{pendingRequests.length}</Text>
          <Text style={styles.statLabel}>Pending Req</Text>
        </View>

        <View style={styles.statTile}>
          <Text style={styles.statVal}>{activeJob ? 1 : 0}</Text>
          <Text style={styles.statLabel}>Active Jobs</Text>
        </View>

        <View style={styles.statTile}>
          <Text style={[styles.statVal, { color: BRAND.navy }]}>
            {reviewSummary?.reviewCount
              ? `${reviewSummary.averageRating?.toFixed(1) ?? "—"} / 5`
              : "No reviews"}
          </Text>
          <Text style={styles.statLabel}>Rating</Text>
        </View>
      </View>
      {summaryError ? <Text style={styles.errorText}>{summaryError}</Text> : null}

      {/* NEW REQUEST ALERT CARD (MODULE 5) */}
      {effectiveDashboardError ? null : latestPending ? (
        <HzCard style={styles.alertCard}>
          <View style={styles.alertHeader}>
            <View style={styles.newBadge}>
              <BrandIcon icon={Clock} variant="inline" size={12} color={BRAND.white} />
              <Text style={styles.newBadgeText}>Action Required (30m Window)</Text>
            </View>
            <Text style={styles.timerCountdown}>{latestPending.bookingCode}</Text>
          </View>
          <Text style={styles.alertTitle}>New Request: {latestPending.serviceCategory}</Text>
          <Text style={styles.alertDesc}>
            Customer: {latestPending.customer?.fullName || "Consumer"} • {latestPending.issueDescription}
          </Text>
          <Text style={styles.alertPrice}>
            Estimated PKR {latestPending.estimatedPrice} • {String(latestPending.appointmentDate).slice(0, 10)} • {latestPending.startTime} - {latestPending.endTime}
          </Text>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
            <HzButton
              label="Decline"
              variant="secondary"
              style={{ flex: 1, height: 40 }}
              disabled={effectiveLoading}
              onPress={() => handleDeclineDirect(latestPending)}
            />
            <HzButton
              label={effectiveLoading ? "Accepting..." : "Accept Request"}
              style={{ flex: 1.4, height: 40, backgroundColor: BRAND.navy }}
              disabled={effectiveLoading}
              onPress={() => handleAcceptDirect(latestPending)}
            />
          </View>
        </HzCard>
      ) : (
        <HzCard style={{ padding: 14, marginBottom: 14, backgroundColor: BRAND.white }}>
          <Text style={{ fontSize: 13, fontWeight: "600", color: BRAND.navy }}>No Pending Requests</Text>
          <Text style={{ fontSize: 11, color: BRAND.navy58, marginTop: 2 }}>You are all caught up!</Text>
        </HzCard>
      )}

      {/* ACTIVE JOB BANNER */}
      {activeJob && (
        <HzCard style={{ marginTop: 14 }} onPress={() => onViewJob(activeJob)}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: BRAND.navy }}>Current Ongoing Job ({activeJob.bookingCode})</Text>
            <Text style={{ fontSize: 11, fontWeight: "700", color: BRAND.navy, backgroundColor: BRAND.ice, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 }}>
              {activeJob.status}
            </Text>
          </View>
          <Text style={{ fontSize: 13, color: BRAND.navy, marginTop: 6, fontWeight: "600" }}>
            {activeJob.issueDescription}
          </Text>
          <Text style={{ fontSize: 12, color: BRAND.navy58, marginTop: 2 }}>
            Customer: {activeJob.customer?.fullName || "Consumer"} • {activeJob.serviceCategory}
          </Text>
          <Text style={{ fontSize: 12, color: BRAND.navy, marginTop: 6, fontWeight: "600" }}>
            Appointment: {String(activeJob.appointmentDate).slice(0, 10)} • {activeJob.startTime} - {activeJob.endTime}
          </Text>
          <BookingRescheduleProposal
            booking={activeJob}
            role="PROVIDER"
            onUpdated={(updated) => {
              setActiveJob(updated);
              onBookingUpdated?.(updated);
            }}
            onSuggestAnotherTime={() => onReschedule(activeJob, "reschedule-counter")}
            onChat={() => onChat(activeJob)}
          />
          <HzButton
            label="Manage Job & Update Status →"
            style={{ marginTop: 12, height: 42 }}
            onPress={() => onViewJob(activeJob)}
          />
        </HzCard>
      )}

      <HzButton
        label="Service History"
        variant="secondary"
        style={{ marginTop: 14 }}
        onPress={onViewServiceHistory}
      />

      <View style={{ height: 30 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
  },
  content: {
    padding: 16,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  backBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    marginRight: 8,
  },
  providerName: {
    fontSize: 20,
    fontWeight: "700",
    color: BRAND.navy,
  },
  providerTrade: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BRAND.white,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  notificationDot: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: BRAND.navy,
  },
  statusCard: {
    marginBottom: 14,
    padding: 14,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  statusSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: "500",
  },
  statusTogglePill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  statusToggleText: {
    color: BRAND.white,
    fontSize: 12,
    fontWeight: "700",
  },
  statsGrid: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 16,
  },
  statTile: {
    flex: 1,
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    alignItems: "center",
  },
  statVal: {
    fontSize: 15,
    fontWeight: "800",
    color: BRAND.navy,
  },
  statLabel: {
    fontSize: 11,
    color: BRAND.navy58,
    marginTop: 3,
  },
  alertCard: {
    backgroundColor: BRAND.ice35,
    borderColor: BRAND.navy14,
    borderWidth: 1.5,
    padding: 16,
    marginBottom: 16,
  },
  alertHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  newBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND.navy,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  newBadgeText: {
    color: BRAND.white,
    fontSize: 10,
    fontWeight: "700",
  },
  timerCountdown: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
  },
  alertTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
  },
  alertDesc: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  alertPrice: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
    marginTop: 4,
  },
  alertActionRow: {
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 11,
    marginBottom: 10,
  },
  dataStatusCard: {
    alignItems: "center",
    gap: 8,
    padding: 14,
    marginBottom: 14,
    backgroundColor: BRAND.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  dataStatusText: { color: BRAND.navy75, fontSize: 12 },
  dataErrorText: { color: BRAND.navy, fontSize: 12, textAlign: "center" },
  openInboxText: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
  },
});
