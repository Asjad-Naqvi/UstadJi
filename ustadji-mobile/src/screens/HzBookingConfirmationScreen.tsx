import { BRAND } from "../theme/brand";
import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { ArrowLeft, Clock, MapPin, ShieldCheck } from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { HzServiceDetails } from "../components/HzServiceDetails";
import { api, AvailabilitySlot, Booking, BookingAlternativeProvider } from "../services/api";
import { formatLocalDate } from "../services/local-date";

interface HzBookingConfirmationScreenProps {
  onBack: () => void;
  onConfirm: (booking?: Booking) => void;
  selectedDate?: string;
  selectedSlot?: AvailabilitySlot | null;
  selectedProvider?: any;
  currentUser?: any;
  customerProfile?: {
    address?: string | null;
    sector?: string | null;
    city?: string | null;
  } | null;
  mode?: "booking" | "reschedule" | "reschedule-counter";
  existingBooking?: Booking;
  alternativeBookingContext?: {
    bookingId: string;
    provider: BookingAlternativeProvider;
  };
}

export const HzBookingConfirmationScreen: React.FC<HzBookingConfirmationScreenProps> = ({
  onBack,
  onConfirm,
  selectedDate,
  selectedSlot,
  selectedProvider,
  currentUser,
  customerProfile = currentUser?.customerProfile,
  mode = "booking",
  existingBooking,
  alternativeBookingContext,
}) => {
  const [loading, setLoading] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [issueDescription, setIssueDescription] = React.useState("");
  const isAlternativeBooking = Boolean(alternativeBookingContext?.bookingId);
  const isReschedule = mode !== "booking";

  const providerName =
    selectedProvider?.name ||
    selectedProvider?.fullName ||
    existingBooking?.provider?.fullName ||
    (isAlternativeBooking ? "Name not provided" : "Service Provider");
  const providerTrade =
    (isAlternativeBooking
      ? selectedProvider?.providerProfile?.trade || selectedProvider?.trade
      : selectedProvider?.trade) ||
    existingBooking?.serviceCategory ||
    (isAlternativeBooking ? "Service not provided" : "Service");
  const hourlyRate = isAlternativeBooking
    ? selectedProvider?.rate
    : selectedProvider?.rate ?? existingBooking?.estimatedPrice ?? 0;
  const serviceCategory =
    selectedProvider?.providerProfile?.trade ||
    selectedProvider?.trade?.split("•")[0]?.trim();
  const selectedTime = selectedSlot
    ? `${formatTime(selectedSlot.startTime)} - ${formatTime(selectedSlot.endTime)}`
    : "Select an available time";
  const customerAddress =
    customerProfile?.address?.trim() ||
    [customerProfile?.sector, customerProfile?.city].filter(Boolean).join(", ") ||
    "Address not provided";
  const customerArea = [customerProfile?.sector, customerProfile?.city]
    .filter(Boolean)
    .join(", ");

  const handleConfirm = async () => {
    try {
      setLoading(true);
      setSubmitError(null);
      if (!selectedDate || !selectedSlot) {
        throw new Error("Select an available date and time before continuing.");
      }

      if (isReschedule) {
        if (!existingBooking?.id) {
          throw new Error("The booking to reschedule is unavailable.");
        }
        const proposal = {
          newDate: selectedDate,
          newStartTime: selectedSlot.startTime,
          newEndTime: selectedSlot.endTime,
          reason: mode === "reschedule-counter"
            ? "Alternate time suggested"
            : "Reschedule requested",
        };
        const updatedBooking = mode === "reschedule-counter"
          ? await api.counterReschedule(existingBooking.id, proposal)
          : await api.rescheduleBooking(existingBooking.id, proposal);
        onConfirm(updatedBooking);
        return;
      }

      const customerId = currentUser?.id;
      const providerId = selectedProvider?.id;
      if (!customerId || !providerId) {
        throw new Error("Your account or selected provider is unavailable. Please go back and try again.");
      }
      if (isAlternativeBooking && !alternativeBookingContext?.bookingId) {
        throw new Error("The original booking could not be identified. Please choose another provider.");
      }
      if (isAlternativeBooking && !serviceCategory?.trim()) {
        throw new Error("The selected provider's service information is unavailable.");
      }
      const description = issueDescription.trim();
      const bookingDescription = description || "General service request";

      const res = await api.createBooking({
        customerId,
        providerId,
        originalBookingId: alternativeBookingContext?.bookingId,
        diagnosisInspection: false,
        serviceCategory: isAlternativeBooking ? serviceCategory! : serviceCategory || "Plumbing",
        issueDescription: bookingDescription,
        appointmentDate: selectedDate || formatLocalDate(new Date()),
        startTime: selectedSlot.startTime,
        endTime: selectedSlot.endTime,
        estimatedPrice: hourlyRate,
      });

      onConfirm(res);
    } catch (e) {
      setSubmitError((e as Error).message || "Could not connect to backend server.");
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
        <Text style={styles.headerTitle}>
          {mode === "booking"
            ? "Booking Confirmation"
            : mode === "reschedule-counter"
              ? "Suggest Another Time"
              : existingBooking?.status === "PENDING_ACCEPTANCE"
                ? "Update Booking Time"
                : "Propose Reschedule"}
        </Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Provider Card */}
        <HzCard style={styles.card}>
          <Text style={styles.cardLabel}>Selected Service Provider</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
            <Text style={styles.providerName}>{providerName}</Text>
            <ShieldCheck size={16} color={BRAND.navy} />
          </View>
          <Text style={styles.tradeText}>{providerTrade}</Text>
        </HzCard>

        {mode === "booking" && (
          <>
            <HzCard style={styles.card}>
              {isAlternativeBooking && (
                <>
                  <Text style={styles.cardLabel}>Selected Provider Details</Text>
                  {typeof selectedProvider?.providerProfile?.experienceYears === "number" && (
                    <Text style={styles.inputHint}>
                      Experience: {selectedProvider.providerProfile.experienceYears} years
                    </Text>
                  )}
                  {typeof selectedProvider?.providerProfile?.rating === "number" && (
                    <Text style={styles.inputHint}>
                      Rating: {selectedProvider.providerProfile.rating.toFixed(1)}
                      {typeof selectedProvider.providerProfile.reviewCount === "number"
                        ? ` (${selectedProvider.providerProfile.reviewCount} reviews)`
                        : ""}
                    </Text>
                  )}
                </>
              )}
              <HzServiceDetails
                description={issueDescription}
                onDescriptionChange={setIssueDescription}
              />
            </HzCard>
          </>
        )}

        {/* Appointment Details */}
        <HzCard style={styles.card}>
          <Text style={styles.cardLabel}>Appointment Schedule</Text>
          <View style={styles.detailRow}>
            <Clock size={16} color={BRAND.navy} />
            <Text style={styles.detailText}>
              {selectedDate || formatLocalDate(new Date())} • {selectedTime}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <MapPin size={16} color={BRAND.navy} />
            <View style={{ flex: 1 }}>
              <Text style={styles.detailText}>{customerAddress}</Text>
              {customerArea && customerAddress !== customerArea ? (
                <Text style={styles.detailSubText}>{customerArea}</Text>
              ) : null}
            </View>
          </View>
        </HzCard>

        {mode === "booking" && (
          <View style={styles.policyBox}>
            <Clock size={18} color={BRAND.navy} />
            <View style={{ flex: 1 }}>
              <Text style={styles.policyTitle}>30-Minute Provider Response Policy</Text>
              <Text style={styles.policyDesc}>
                Ustad has a 30-minute window to accept. If unanswered, the reserved slot will be released automatically.
              </Text>
            </View>
          </View>
        )}

        {/* Price Breakdown */}
        <HzCard style={styles.card}>
          <Text style={styles.cardLabel}>Estimated Pricing</Text>
          <View style={styles.priceRow}>
            <Text style={styles.priceItem}>Hourly Diagnostic & Labor</Text>
            <Text style={styles.priceItemVal}>
              {typeof hourlyRate === "number" ? `PKR ${hourlyRate}` : "Price not provided"}
            </Text>
          </View>
          <View style={styles.priceRow}>
            <Text style={styles.priceItem}>Platform Booking Fee</Text>
            <Text style={styles.priceItemVal}>PKR 0 (Free)</Text>
          </View>
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Estimated Total</Text>
            <Text style={styles.totalVal}>
              {typeof hourlyRate === "number" ? `PKR ${hourlyRate}` : "Price not provided"}
            </Text>
          </View>
        </HzCard>

        <View style={{ marginTop: 10 }}>
          {submitError ? <Text style={styles.errorText}>{submitError}</Text> : null}
          <HzButton
            label={
              loading
                ? isReschedule
                  ? "Updating Booking Time…"
                  : "Reserving Slot & Requesting…"
                : mode === "reschedule-counter"
                  ? "Suggest Another Time"
                  : isReschedule
                    ? existingBooking?.status === "PENDING_ACCEPTANCE"
                      ? "Update Requested Time"
                      : "Propose Reschedule"
                    : "Confirm & Request Booking"
            }
            disabled={loading || !selectedSlot}
            onPress={handleConfirm}
          />
        </View>

        <View style={{ height: 40 }} />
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
    flexShrink: 1,
    minWidth: 0,
  },
  content: {
    flex: 1,
  },
  card: {
    padding: 16,
  },
  cardLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: BRAND.navy58,
    textTransform: "uppercase",
  },
  inputHint: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 6,
  },
  providerName: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
    flexShrink: 1,
  },
  tradeText: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  detailRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 8,
  },
  detailText: {
    fontSize: 13,
    color: BRAND.navy,
    fontWeight: "500",
    flexShrink: 1,
    minWidth: 0,
  },
  detailSubText: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  policyBox: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: BRAND.ice35,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 14,
    padding: 14,
  },
  policyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
  },
  policyDesc: {
    fontSize: 11,
    color: BRAND.navy75,
    marginTop: 2,
    lineHeight: 16,
  },
  priceRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.white,
  },
  priceItem: {
    fontSize: 13,
    color: BRAND.navy75,
    flexShrink: 1,
    minWidth: 0,
  },
  priceItemVal: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
    flexShrink: 1,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  totalVal: {
    fontSize: 18,
    fontWeight: "800",
    color: BRAND.navy,
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 12,
    marginBottom: 10,
  },
});

function formatTime(time: string): string {
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText) % 24;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${suffix}`;
}
