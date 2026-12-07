import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
} from "react-native";
import { ArrowLeft, Clock, MapPin, ShieldCheck } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton, HzCard } from "../components/HzPrimitives";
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
  mode?: "booking" | "reschedule";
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

      if (mode === "reschedule") {
        if (!existingBooking?.id) {
          throw new Error("The booking to reschedule is unavailable.");
        }
        await api.rescheduleBooking(existingBooking.id, {
          newDate: selectedDate,
          newStartTime: selectedSlot.startTime,
          newEndTime: selectedSlot.endTime,
          reason: "Customer requested reschedule",
          requestedBy: "CUSTOMER",
        });
        const refreshedBooking = await api.getBooking(existingBooking.id);
        onConfirm(refreshedBooking);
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
      if (isAlternativeBooking && !issueDescription.trim()) {
        throw new Error("Describe the service you need before continuing.");
      }

      const res = await api.createBooking({
        customerId,
        providerId,
        originalBookingId: alternativeBookingContext?.bookingId,
        serviceCategory: isAlternativeBooking ? serviceCategory! : serviceCategory || "Plumbing",
        issueDescription: isAlternativeBooking
          ? issueDescription.trim()
          : "Scheduled repair booking via App",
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
          <ArrowLeft size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {mode === "reschedule" ? "Confirm Reschedule" : "Booking Confirmation"}
        </Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Provider Card */}
        <HzCard style={styles.card}>
          <Text style={styles.cardLabel}>Selected Service Provider</Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 }}>
            <Text style={styles.providerName}>{providerName}</Text>
            {!isAlternativeBooking && <ShieldCheck size={16} color={COLORS.green} />}
          </View>
          <Text style={styles.tradeText}>{providerTrade}</Text>
        </HzCard>

        {isAlternativeBooking && (
          <>
            <HzCard style={styles.card}>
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
            </HzCard>
            <HzCard style={styles.card}>
              <Text style={styles.cardLabel}>Describe the service you need *</Text>
              <Text style={styles.inputHint}>
                Enter the details again for this new booking.
              </Text>
              <TextInput
                value={issueDescription}
                onChangeText={setIssueDescription}
                placeholder="Describe the issue or work required"
                placeholderTextColor={COLORS.textMuted}
                multiline
                textAlignVertical="top"
                style={styles.issueInput}
                maxLength={2000}
              />
            </HzCard>
          </>
        )}

        {/* Appointment Details */}
        <HzCard style={styles.card}>
          <Text style={styles.cardLabel}>Appointment Schedule</Text>
          <View style={styles.detailRow}>
            <Clock size={16} color={COLORS.navy} />
            <Text style={styles.detailText}>
              {selectedDate || formatLocalDate(new Date())} • {selectedTime}
            </Text>
          </View>
          <View style={styles.detailRow}>
            <MapPin size={16} color={COLORS.navy} />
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
            <Clock size={18} color={COLORS.orange} />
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
                ? mode === "reschedule" ? "Rescheduling…" : "Reserving Slot & Requesting…"
                : mode === "reschedule" ? "Confirm Reschedule" : "Confirm & Request Booking"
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
    backgroundColor: "#FAF8F5",
  },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E3DB",
    gap: 12,
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#161533",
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
    color: "#9B9B9B",
    textTransform: "uppercase",
  },
  inputHint: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 6,
  },
  issueInput: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    color: COLORS.textPrimary,
    fontSize: 14,
    backgroundColor: COLORS.inputBg,
  },
  providerName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#161533",
  },
  tradeText: {
    fontSize: 12,
    color: "#555555",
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
    color: "#1A1A1A",
    fontWeight: "500",
  },
  detailSubText: {
    fontSize: 12,
    color: "#9B9B9B",
    marginTop: 2,
  },
  policyBox: {
    flexDirection: "row",
    gap: 10,
    backgroundColor: "rgba(255, 107, 53, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 107, 53, 0.3)",
    borderRadius: 14,
    padding: 14,
  },
  policyTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.orange,
  },
  policyDesc: {
    fontSize: 11,
    color: "#555555",
    marginTop: 2,
    lineHeight: 16,
  },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#FAF8F5",
  },
  priceItem: {
    fontSize: 13,
    color: "#555555",
  },
  priceItemVal: {
    fontSize: 13,
    fontWeight: "600",
    color: "#161533",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E8E3DB",
  },
  totalLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: "#161533",
  },
  totalVal: {
    fontSize: 18,
    fontWeight: "800",
    color: "#161533",
  },
  errorText: {
    color: "#DC2626",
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
