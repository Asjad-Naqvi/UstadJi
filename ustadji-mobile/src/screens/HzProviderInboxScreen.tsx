import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { ArrowLeft, Clock, CheckCircle2, MapPin, MessageCircle } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";
import { api, Booking } from "../services/api";
import { isMoreThanTenMinutesBeforeAppointment } from "../services/local-date";

interface HzProviderInboxScreenProps {
  onBack: () => void;
  onJobAccepted: (booking?: any) => void;
  onReschedule: (
    booking: Booking,
    mode?: "reschedule" | "reschedule-counter"
  ) => void;
  onChat: (booking: Booking) => void;
  providerId?: string;
}

function formatCustomerLocation(booking: any): string {
  const profile = booking.customer?.customerProfile;
  const address = profile?.address?.trim();
  const area = [profile?.sector, profile?.city].filter(Boolean).join(", ");
  if (address && area) return `${address} • ${area}`;
  return address || area || profile?.city || "Islamabad";
}

export const HzProviderInboxScreen: React.FC<HzProviderInboxScreenProps> = ({
  onBack,
  onJobAccepted,
  onReschedule,
  onChat,
  providerId,
}) => {
  const [activeTab, setActiveTab] = useState<"requests" | "active">("requests");
  const [pendingRequests, setPendingRequests] = useState<any[]>([]);
  const [activeBookings, setActiveBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(Boolean(providerId));
  const [error, setError] = useState<string | null>(
    providerId ? null : "Provider account is unavailable."
  );
  const [retryKey, setRetryKey] = useState(0);
  const effectiveLoading = Boolean(providerId) && loading;
  const effectiveError = providerId ? error : "Provider account is unavailable.";

  const updateBooking = (updated: Booking) => {
    setPendingRequests((current) =>
      current.map((booking) => booking.id === updated.id ? updated : booking)
    );
    setActiveBookings((current) =>
      current.map((booking) => booking.id === updated.id ? updated : booking)
    );
  };

  useEffect(() => {
    if (!providerId) return;

    void fetchData();
    const interval = setInterval(() => {
      void fetchDataSilently();
    }, 4000);
    return () => clearInterval(interval);
  }, [activeTab, providerId, retryKey]);

  async function fetchData() {
    const activeProviderId = providerId;
    if (!activeProviderId) {
      setError("Provider account is unavailable.");
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      if (activeTab === "requests") {
        const data = await api.getBookings(undefined, activeProviderId, "PENDING_ACCEPTANCE");
        setPendingRequests(data);
      } else {
        const scheduled = await api.getBookings(undefined, activeProviderId, "SCHEDULED");
        const inProgress = await api.getBookings(undefined, activeProviderId, "IN_PROGRESS");
        setActiveBookings([...inProgress, ...scheduled]);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load provider bookings.");
    } finally {
      setLoading(false);
    }
  }

  async function fetchDataSilently() {
    const activeProviderId = providerId;
    if (!activeProviderId) return;
    try {
      if (activeTab === "requests") {
        const data = await api.getBookings(undefined, activeProviderId, "PENDING_ACCEPTANCE");
        setPendingRequests(data);
      } else {
        const scheduled = await api.getBookings(undefined, activeProviderId, "SCHEDULED");
        const inProgress = await api.getBookings(undefined, activeProviderId, "IN_PROGRESS");
        setActiveBookings([...inProgress, ...scheduled]);
      }
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not refresh provider bookings.");
    }
  }

  const retry = () => {
    if (!providerId) return;
    setError(null);
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const handleAccept = async (booking: any) => {
    const activeProviderId = providerId;
    if (!activeProviderId) {
      setError("Provider account is unavailable.");
      return;
    }
    try {
      setLoading(true);
      await api.acceptBooking(booking.id, activeProviderId);
      Alert.alert(
        "Job Accepted",
        `Booking ${booking.bookingCode} confirmed. Status moved to SCHEDULED.`
      );
      await fetchData();
      onJobAccepted(booking);
    } catch (e) {
      Alert.alert("Error", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleDecline = async (booking: any) => {
    const activeProviderId = providerId;
    if (!activeProviderId) {
      setError("Provider account is unavailable.");
      return;
    }
    try {
      setLoading(true);
      await api.rejectBooking(booking.id, activeProviderId, "Provider unavailable");
      Alert.alert("Request Declined", "Slot released and customer informed.");
      await fetchData();
    } catch (e) {
      Alert.alert("Error", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Job Requests & Inbox</Text>
      </View>

      {/* Tabs */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "requests" && styles.tabActive]}
          onPress={() => setActiveTab("requests")}
        >
          <Text style={[styles.tabText, activeTab === "requests" && styles.tabTextActive]}>
            Pending Requests ({pendingRequests.length})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tab, activeTab === "active" && styles.tabActive]}
          onPress={() => setActiveTab("active")}
        >
          <Text style={[styles.tabText, activeTab === "active" && styles.tabTextActive]}>
            Active / Scheduled Jobs ({activeBookings.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {effectiveLoading ? (
          <View style={styles.statusCard}>
            <ActivityIndicator color={BRAND.navy} />
            <Text style={styles.statusText}>Loading bookings…</Text>
          </View>
        ) : effectiveError ? (
          <View style={styles.statusCard}>
            <Text style={styles.errorText}>{effectiveError}</Text>
            {providerId ? (
              <HzButton label="Retry" variant="secondary" onPress={retry} />
            ) : null}
          </View>
        ) : activeTab === "requests" ? (
          pendingRequests.length > 0 ? (
            pendingRequests.map((req) => (
              <HzCard key={req.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <Text style={styles.cardCode}>{req.bookingCode}</Text>
                  <View style={styles.timerBadge}>
                    <BrandIcon icon={Clock} variant="inline" size={12} color={BRAND.white} />
                    <Text style={styles.timerText}>30m Window Active</Text>
                  </View>
                </View>

                <Text style={styles.issueText}>{req.issueDescription}</Text>
                <Text style={styles.customerText}>
                  Customer: {req.customer?.fullName || "Customer"}
                </Text>

                <View style={styles.infoRow}>
                  <MapPin size={14} color={BRAND.navy58} />
                  <Text style={styles.infoText}>{formatCustomerLocation(req)}</Text>
                </View>

                <View style={styles.infoRow}>
                  <Clock size={14} color={BRAND.navy58} />
                  <Text style={styles.infoText}>
                    {String(req.appointmentDate).slice(0, 10)} at {req.startTime} - {req.endTime}
                  </Text>
                </View>

                <View style={styles.priceRow}>
                  <Text style={styles.priceLabel}>Estimated Payment</Text>
                  <Text style={styles.priceVal}>PKR {req.estimatedPrice}</Text>
                </View>

                <BookingRescheduleProposal
                  booking={req}
                  role="PROVIDER"
                  onUpdated={updateBooking}
                  onSuggestAnotherTime={() => onReschedule(req, "reschedule-counter")}
                  onChat={() => onChat(req)}
                />
                <View style={styles.bookingActionRow}>
                  {req.rescheduleStatus !== "PENDING" &&
                  isMoreThanTenMinutesBeforeAppointment(
                    String(req.appointmentDate),
                    req.startTime
                  ) ? (
                    <HzButton
                      label="Propose Reschedule"
                      variant="secondary"
                      style={styles.bookingAction}
                      disabled={effectiveLoading}
                      onPress={() => onReschedule(req)}
                    />
                  ) : null}
                  <TouchableOpacity
                    style={styles.chatAction}
                    onPress={() => onChat(req)}
                    accessibilityRole="button"
                    accessibilityLabel="Chat about this booking"
                  >
                    <BrandIcon icon={MessageCircle} variant="inline" size={15} />
                    <Text style={styles.chatActionText}>Chat</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.btnRow}>
                  <HzButton
                    label="Decline"
                    variant="secondary"
                    style={{ flex: 1, height: 42 }}
                    disabled={effectiveLoading}
                    onPress={() => handleDecline(req)}
                  />
                  <HzButton
                    label="Accept Request"
                    style={{ flex: 1, height: 42, backgroundColor: BRAND.navy }}
                    disabled={effectiveLoading}
                    onPress={() => handleAccept(req)}
                  />
                </View>
              </HzCard>
            ))
          ) : (
            <View style={styles.emptyState}>
              <CheckCircle2 size={44} color={BRAND.navy} />
              <Text style={styles.emptyTitle}>All Caught Up!</Text>
              <Text style={styles.emptySubtitle}>No pending booking requests right now.</Text>
            </View>
          )
        ) : activeBookings.length > 0 ? (
          activeBookings.map((b) => (
            <HzCard key={b.id} style={styles.card}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: 6 }}>
                <Text style={styles.cardCode}>{b.bookingCode} • {b.serviceCategory}</Text>
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: "700",
                    color: BRAND.navy,
                  }}
                >
                  {b.status}
                </Text>
              </View>
              <Text style={styles.customerText}>
                Customer: {b.customer?.fullName || "Customer"}
              </Text>
              <View style={styles.infoRow}>
                <MapPin size={14} color={BRAND.navy58} />
                <Text style={styles.infoText}>{formatCustomerLocation(b)}</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
                <BrandIcon icon={Clock} variant="inline" size={14} />
                <Text style={{ fontSize: 12, color: BRAND.navy, fontWeight: "600" }}>
                  {String(b.appointmentDate).slice(0, 10)} at {b.startTime} - {b.endTime}
                </Text>
              </View>
              <BookingRescheduleProposal
                booking={b}
                role="PROVIDER"
                onUpdated={updateBooking}
                onSuggestAnotherTime={() => onReschedule(b, "reschedule-counter")}
                onChat={() => onChat(b)}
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
                    onPress={() => onReschedule(b)}
                  />
                ) : null}
                <TouchableOpacity
                  style={styles.chatAction}
                  onPress={() => onChat(b)}
                  accessibilityRole="button"
                  accessibilityLabel="Chat about this booking"
                >
                  <BrandIcon icon={MessageCircle} variant="inline" size={15} />
                  <Text style={styles.chatActionText}>Chat</Text>
                </TouchableOpacity>
              </View>
              <HzButton
                label="Manage Job & Update Status →"
                style={{ marginTop: 12, height: 40 }}
                onPress={() => onJobAccepted(b)}
              />
            </HzCard>
          ))
        ) : (
          <View style={styles.emptyState}>
            <Clock size={44} color={BRAND.navy58} />
            <Text style={styles.emptyTitle}>No Active Jobs</Text>
            <Text style={styles.emptySubtitle}>You don&apos;t have any scheduled jobs currently.</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 12,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  tabsRow: {
    flexDirection: "row",
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 10,
  },
  tab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    borderRadius: 10,
    backgroundColor: BRAND.ice,
  },
  tabActive: {
    backgroundColor: BRAND.navy,
  },
  tabText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  tabTextActive: {
    color: BRAND.white,
  },
  content: {
    flex: 1,
  },
  card: {
    padding: 16,
  },
  cardTop: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  cardCode: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND.navy,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  timerText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.white,
  },
  issueText: {
    fontSize: 14,
    fontWeight: "600",
    color: BRAND.navy,
  },
  customerText: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 6,
  },
  infoText: {
    fontSize: 12,
    color: BRAND.navy75,
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
  },
  priceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    backgroundColor: BRAND.ice35,
    padding: 10,
    borderRadius: 10,
    marginTop: 10,
  },
  priceLabel: {
    fontSize: 12,
    color: BRAND.navy58,
  },
  priceVal: {
    fontSize: 15,
    fontWeight: "800",
    color: BRAND.navy,
  },
  btnRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 14,
  },
  bookingActionRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 8,
  },
  bookingAction: { flexGrow: 1, minHeight: 38 },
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
  chatActionText: { color: BRAND.navy, fontWeight: "700", fontSize: 12 },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  emptySubtitle: {
    fontSize: 12,
    color: BRAND.navy58,
  },
  statusCard: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 100,
    padding: 16,
    backgroundColor: BRAND.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  statusText: { color: BRAND.navy75, fontSize: 12 },
  errorText: { color: BRAND.navy, fontSize: 12, textAlign: "center" },
});
