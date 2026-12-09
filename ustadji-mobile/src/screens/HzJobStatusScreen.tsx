import { BRAND } from "../theme/brand";
import React, { useState } from "react";
import {
  AppState,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { ArrowLeft, Phone, AlertTriangle, ShieldAlert, Star, Calendar, MessageCircle } from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { ProviderAvatar } from "../components/ProviderAvatar";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";
import { isMoreThanTenMinutesBeforeAppointment } from "../services/local-date";

import { api, Booking } from "../services/api";

interface HzJobStatusScreenProps {
  onBack: () => void;
  onReschedule: (
    booking: Booking,
    mode?: "reschedule" | "reschedule-counter"
  ) => void;
  onViewInvoice: (booking?: Booking) => void;
  onCancel: (booking: Booking) => void;
  onBookingUpdated?: (booking: Booking) => void;
  onChat: (booking: Booking) => void;
  booking?: Booking;
}

export const HzJobStatusScreen: React.FC<HzJobStatusScreenProps> = ({
  onBack,
  onReschedule,
  onViewInvoice,
  onCancel,
  onBookingUpdated,
  onChat,
  booking,
}) => {
  const [jobPhase, setJobPhase] = useState<string>(
    booking?.status || "SCHEDULED"
  );
  const [currentBookingData, setCurrentBookingData] = useState<Booking | undefined>(booking);
  const [prevBookingProp, setPrevBookingProp] = useState<Booking | undefined>(booking);
  const [loading, setLoading] = useState(false);
  const [disputeModalVisible, setDisputeModalVisible] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");
  const [cancelModalVisible, setCancelModalVisible] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancellationSubmitted, setCancellationSubmitted] = useState(false);

  if (booking !== prevBookingProp) {
    setPrevBookingProp(booking);
    setCurrentBookingData(booking);
    if (booking?.status) {
      setJobPhase(booking.status);
    }
  }

  React.useEffect(() => {
    const bookingId = booking?.id;
    if (!bookingId) return;

    let active = true;
    const refresh = async () => {
      try {
        const data = await api.getBooking(bookingId);
        if (!active) return;
        setCurrentBookingData(data);
        if (data.status) setJobPhase(data.status);
      } catch (error) {
        console.warn("Could not refresh booking:", error);
      }
    };
    void refresh();
    const interval = setInterval(() => void refresh(), 4000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });

    return () => {
      active = false;
      clearInterval(interval);
      subscription.remove();
    };
  }, [booking?.id]);

  async function loadBooking() {
    const bookingId = booking?.id;
    if (!bookingId) return;
    try {
      const data = await api.getBooking(bookingId);
      setCurrentBookingData(data);
      if (data.status) {
        setJobPhase(data.status);
      }
      onBookingUpdated?.(data);
    } catch (e) {
      console.warn("Could not refresh booking:", e);
    }
  }

  const handleRaiseDispute = async () => {
    if (!booking?.id) return;
    if (!disputeReason.trim()) {
      Alert.alert("Reason Required", "Please describe why you are opening a dispute.");
      return;
    }
    try {
      setLoading(true);
      await api.updateBookingStatus(
        booking.id,
        "DISPUTED",
        disputeReason.trim(),
        "CUSTOMER"
      );
      setJobPhase("DISPUTED");
      setDisputeModalVisible(false);
      setDisputeReason("");
      Alert.alert("Dispute Filed", "Our Support & Mediation Admin team will review your case and contact both parties.");
    } catch (e) {
      Alert.alert("Error Raising Dispute", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBooking = async () => {
    const activeBooking = currentBookingData || booking;
    if (!activeBooking?.id) {
      setCancelError("This booking could not be identified. Please try again.");
      return;
    }

    try {
      setLoading(true);
      setCancelError(null);
      if (!cancellationSubmitted) {
        await api.updateBookingStatus(
          activeBooking.id,
          "CANCELLED",
          "Cancelled by customer",
          "CUSTOMER"
        );
        setCancellationSubmitted(true);
      }
      const refreshedBooking = await api.getBooking(activeBooking.id);
      setCurrentBookingData(refreshedBooking);
      setJobPhase(refreshedBooking.status);
      setCancelModalVisible(false);
      onCancel(refreshedBooking);
    } catch (error) {
      setCancelError(
        error instanceof Error ? error.message : "Could not cancel this booking. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const syncBooking = (updated: Booking) => {
    setCurrentBookingData(updated);
    setJobPhase(updated.status);
    onBookingUpdated?.(updated);
  };

  const bookingCode = currentBookingData?.bookingCode || booking?.bookingCode || "Booking";
  const serviceCategory = currentBookingData?.serviceCategory || booking?.serviceCategory || "Service";
  const issueDescription = currentBookingData?.issueDescription || booking?.issueDescription || "Service Request";
  const providerName = currentBookingData?.provider?.fullName || booking?.provider?.fullName || "Assigned Technician";
  const providerPhone = currentBookingData?.provider?.phone || booking?.provider?.phone || "Phone not available";
  const appointmentDate = currentBookingData?.appointmentDate ? String(currentBookingData.appointmentDate).slice(0, 10) : "Date unavailable";
  const startTime = currentBookingData?.startTime || "Time unavailable";
  const endTime = currentBookingData?.endTime || "Time unavailable";
  const cancellationReason = currentBookingData?.cancellationReason || booking?.cancellationReason;
  const savedReview = currentBookingData?.review ?? booking?.review ?? null;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Job Status & Tracking</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Status Card */}
        <HzCard style={styles.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.codeText}>{bookingCode} • {serviceCategory}</Text>
            <View
              style={[
                styles.statusBadge,
                jobPhase === "SCHEDULED" && { backgroundColor: BRAND.ice50 },
                jobPhase === "IN_PROGRESS" && { backgroundColor: BRAND.navy14 },
                jobPhase === "COMPLETED" && { backgroundColor: BRAND.ice50 },
                jobPhase === "DISPUTED" && { backgroundColor: BRAND.ice50 },
              ]}
            >
              <Text
                style={[
                  styles.statusBadgeText,
                  jobPhase === "DISPUTED" && { color: BRAND.navy },
                ]}
              >
                {jobPhase}
              </Text>
            </View>
          </View>

          <Text style={styles.jobHeading}>{issueDescription}</Text>
          <View style={styles.timeInfo}>
            <BrandIcon icon={Calendar} variant="inline" size={14} />
            <Text style={styles.timeInfoText}>{appointmentDate} at {startTime} - {endTime}</Text>
          </View>

          {/* Lifecycle Bar */}
          <View style={styles.phaseRow}>
            <View style={styles.phaseItem}>
              <View style={[styles.phaseDot, { backgroundColor: BRAND.navy }]} />
              <Text style={styles.phaseLabel}>Confirmed</Text>
            </View>
            <View style={[styles.phaseLine, { backgroundColor: jobPhase !== "SCHEDULED" ? BRAND.navy : BRAND.navy14 }]} />
            <View style={styles.phaseItem}>
              <View style={[styles.phaseDot, { backgroundColor: jobPhase !== "SCHEDULED" ? BRAND.navy : BRAND.navy14 }]} />
              <Text style={styles.phaseLabel}>On Site</Text>
            </View>
            <View style={[styles.phaseLine, { backgroundColor: jobPhase === "COMPLETED" ? BRAND.navy : BRAND.navy14 }]} />
            <View style={styles.phaseItem}>
              <View style={[styles.phaseDot, { backgroundColor: jobPhase === "COMPLETED" ? BRAND.navy : BRAND.navy14 }]} />
              <Text style={styles.phaseLabel}>Finished</Text>
            </View>
          </View>
        </HzCard>

        {currentBookingData ? (
          <BookingRescheduleProposal
            booking={currentBookingData}
            role="CUSTOMER"
            onUpdated={syncBooking}
            onSuggestAnotherTime={() =>
              onReschedule(currentBookingData, "reschedule-counter")
            }
            onChat={() => onChat(currentBookingData)}
          />
        ) : null}

        {/* Dispute Banner if DISPUTED */}
        {jobPhase === "DISPUTED" && (
          <HzCard style={styles.disputeBannerCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <ShieldAlert size={26} color={BRAND.navy} />
              <View style={{ flex: 1 }}>
                <Text style={styles.disputeTitle}>Dispute Opened — Under Admin Mediation</Text>
                <Text style={styles.disputeSub}>
                  {cancellationReason ? `Reason: "${cancellationReason}"` : "Issue reported by party."}
                </Text>
                <Text style={styles.disputeNote}>
                  The app does not process or hold payments. Ustaad G support will review this dispute and contact both parties.
                </Text>
              </View>
            </View>
          </HzCard>
        )}

        {/* Assigned Provider Card */}
        <HzCard style={styles.card}>
          <Text style={styles.cardSectionLabel}>Assigned Technician</Text>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 6 }}>
            <ProviderAvatar
              name={providerName}
              avatarUrl={
                currentBookingData?.provider?.providerProfile?.avatarUrl ??
                booking?.provider?.providerProfile?.avatarUrl
              }
              size={44}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.pName}>{providerName}</Text>
              <Text style={styles.pTrade}>
                {currentBookingData?.provider?.providerProfile?.trade ??
                  booking?.provider?.providerProfile?.trade ??
                  `${serviceCategory} Specialist`}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.callBtn}
              onPress={() => Alert.alert("Calling Ustad", `Dialing ${providerPhone}...`)}
            >
              <Phone size={18} color={BRAND.white} />
            </TouchableOpacity>
          </View>
        </HzCard>

        {/* Actions Stack */}
        <View style={{ gap: 10, marginTop: 10 }}>
          {jobPhase === "COMPLETED" && savedReview && (
            <HzCard style={styles.savedReviewCard}>
              <Text style={styles.cardSectionLabel}>Your saved rating</Text>
              <View style={styles.savedReviewStars}>
                {[1, 2, 3, 4, 5].map((rating) => (
                  <Star
                    key={rating}
                    size={18}
                    color={BRAND.navy}
                    fill={rating <= savedReview.rating ? BRAND.navy : "transparent"}
                  />
                ))}
              </View>
            </HzCard>
          )}
          {jobPhase === "COMPLETED" && !savedReview && (
            <HzButton
              label="Rate Service"
              onPress={() => onViewInvoice(currentBookingData || booking)}
            />
          )}
          {jobPhase !== "COMPLETED" && jobPhase !== "DISPUTED" && (
            <>
              <HzButton
                label="Refresh booking status"
                variant="secondary"
                onPress={() => void loadBooking()}
              />

              <HzButton
                label="Raise Dispute / Report Issue"
                variant="danger"
                disabled={loading}
                onPress={() => setDisputeModalVisible(true)}
              />
            </>
          )}

          <HzButton
            label="View Itemized Invoice"
            variant="secondary"
            onPress={() => onViewInvoice(currentBookingData || booking)}
          />

          {currentBookingData && currentBookingData.rescheduleStatus !== "PENDING" ? (
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => onChat(currentBookingData)}
              accessibilityRole="button"
              accessibilityLabel="Chat about this booking"
            >
              <BrandIcon icon={MessageCircle} variant="inline" size={16} />
              <Text style={styles.chatButtonText}>Chat with provider</Text>
            </TouchableOpacity>
          ) : null}

          {jobPhase !== "DISPUTED" && jobPhase !== "COMPLETED" && (
            <View style={{ flexDirection: "row", gap: 10 }}>
              {jobPhase === "SCHEDULED" &&
              currentBookingData?.rescheduleStatus !== "PENDING" &&
              currentBookingData &&
              isMoreThanTenMinutesBeforeAppointment(
                String(currentBookingData.appointmentDate),
                currentBookingData.startTime
              ) ? (
                <HzButton
                  label="Propose Reschedule"
                  variant="secondary"
                  style={{ flex: 1 }}
                  onPress={() => onReschedule(currentBookingData)}
                />
              ) : null}
              <HzButton
                label="Cancel Job"
                variant="danger"
                style={{ flex: 1 }}
                disabled={loading}
                onPress={() => {
                  setCancelError(null);
                  setCancelModalVisible(true);
                }}
              />
            </View>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Dispute Modal */}
      <Modal
        visible={disputeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDisputeModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <AlertTriangle size={22} color={BRAND.navy} />
              <Text style={styles.modalTitle}>File Dispute / Report Issue</Text>
            </View>
            <Text style={styles.modalSubtitle}>
              Please select or describe the issue encountered with this job:
            </Text>

            <View style={{ gap: 6, marginVertical: 10 }}>
              {["Work incomplete or poor quality", "Overcharging / Pricing dispute", "Provider no-show or severe delay", "Property damage or safety issue"].map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={[
                    styles.reasonChip,
                    disputeReason === reason && { backgroundColor: BRAND.ice50, borderColor: BRAND.navy },
                  ]}
                  onPress={() => setDisputeReason(reason)}
                >
                  <Text style={[styles.reasonChipText, disputeReason === reason && { color: BRAND.navy, fontWeight: "700" }]}>
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.textInput}
              placeholder="Or write custom reason..."
              value={disputeReason}
              onChangeText={setDisputeReason}
              multiline
              numberOfLines={3}
            />

            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <HzButton
                label="Cancel"
                variant="secondary"
                style={{ flex: 1 }}
                onPress={() => setDisputeModalVisible(false)}
              />
              <HzButton
                label={loading ? "Submitting..." : "Submit Dispute"}
                variant="danger"
                style={{ flex: 1 }}
                disabled={loading}
                onPress={handleRaiseDispute}
              />
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={cancelModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!loading) setCancelModalVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Cancel this booking?</Text>
            <Text style={styles.modalSubtitle}>
              This will cancel {bookingCode}. You will remain here if the cancellation cannot be confirmed.
            </Text>
            {cancelError ? <Text style={styles.cancelError}>{cancelError}</Text> : null}
            <View style={{ flexDirection: "row", gap: 10, marginTop: 14 }}>
              <HzButton
                label="Keep Booking"
                variant="secondary"
                style={{ flex: 1 }}
                disabled={loading}
                onPress={() => setCancelModalVisible(false)}
              />
              <HzButton
                label={loading ? "Cancelling…" : "Confirm Cancel"}
                variant="danger"
                style={{ flex: 1 }}
                disabled={loading}
                onPress={() => void handleCancelBooking()}
              />
            </View>
          </View>
        </View>
      </Modal>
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
  content: {
    flex: 1,
  },
  card: {
    padding: 16,
  },
  codeText: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    color: BRAND.navy,
  },
  jobHeading: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
    marginTop: 8,
  },
  timeInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginTop: 4,
  },
  timeInfoText: {
    fontSize: 12,
    color: BRAND.navy75,
  },
  phaseRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.ice,
  },
  phaseItem: {
    alignItems: "center",
    gap: 4,
  },
  phaseDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
  },
  phaseLabel: {
    fontSize: 10,
    color: BRAND.navy,
    fontWeight: "600",
  },
  phaseLine: {
    flex: 1,
    height: 2,
    marginHorizontal: 8,
  },
  cardSectionLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: BRAND.navy58,
    textTransform: "uppercase",
  },
  savedReviewCard: {
    padding: 14,
    alignItems: "center",
  },
  savedReviewStars: {
    flexDirection: "row",
    gap: 2,
    marginTop: 4,
  },
  pName: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
  },
  pTrade: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: BRAND.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  disputeBannerCard: {
    padding: 14,
    backgroundColor: BRAND.ice35,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  disputeTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
  },
  disputeSub: {
    fontSize: 12,
    color: BRAND.navy,
    marginTop: 2,
    fontWeight: "600",
  },
  disputeNote: {
    fontSize: 11,
    color: BRAND.navy75,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: BRAND.navy75,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: BRAND.white,
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  modalSubtitle: {
    fontSize: 12,
    color: BRAND.navy75,
  },
  reasonChip: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
  },
  reasonChipText: {
    fontSize: 12,
    color: BRAND.navy,
  },
  textInput: {
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
    color: BRAND.navy,
    backgroundColor: BRAND.white,
    textAlignVertical: "top",
    marginTop: 6,
  },
  cancelError: {
    color: BRAND.navy,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  chatButton: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.ice,
  },
  chatButtonText: { color: BRAND.navy, fontSize: 13, fontWeight: "700" },
});
