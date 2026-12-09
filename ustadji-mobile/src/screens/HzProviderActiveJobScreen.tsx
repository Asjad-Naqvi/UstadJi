import React, { useEffect, useState } from "react";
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
import { ArrowLeft, CheckCircle2, Clock, MapPin, Mic, FileText, Check, AlertTriangle, ShieldAlert, MessageCircle } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { HzProviderCustomerReview } from "../components/HzProviderCustomerReview";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";
import { api, Booking, Review } from "../services/api";
import { isMoreThanTenMinutesBeforeAppointment } from "../services/local-date";

interface HzProviderActiveJobScreenProps {
  onBack: () => void;
  onFinishJob: () => void;
  onBookingUpdated?: (booking: Booking) => void;
  onReviewSubmitted?: (booking: Booking, review: Review) => void;
  onReschedule: (
    booking: Booking,
    mode?: "reschedule" | "reschedule-counter"
  ) => void;
  onChat: (booking: Booking) => void;
  booking?: Booking;
}

export const HzProviderActiveJobScreen: React.FC<HzProviderActiveJobScreenProps> = ({
  onBack,
  onFinishJob,
  onBookingUpdated,
  onReviewSubmitted,
  onReschedule,
  onChat,
  booking,
}) => {
  const [bookingData, setBookingData] = useState<Booking | undefined>(booking);
  const [prevBookingProp, setPrevBookingProp] = useState<Booking | undefined>(booking);
  const [jobState, setJobState] = useState<"SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "DISPUTED">(
    booking?.status === "IN_PROGRESS" || booking?.status === "COMPLETED" || booking?.status === "DISPUTED"
      ? booking.status
      : "SCHEDULED"
  );
  const [invoiceGenerated, setInvoiceGenerated] = useState(booking?.status === "COMPLETED");
  const [showCustomerRating, setShowCustomerRating] = useState(false);
  const [loading, setLoading] = useState(false);
  const [disputeModalVisible, setDisputeModalVisible] = useState(false);
  const [disputeReason, setDisputeReason] = useState("");

  if (booking !== prevBookingProp) {
    setPrevBookingProp(booking);
    setBookingData(booking);
    setJobState(
      booking?.status === "IN_PROGRESS" || booking?.status === "COMPLETED" || booking?.status === "DISPUTED"
        ? booking.status
        : "SCHEDULED"
    );
    setInvoiceGenerated(booking?.status === "COMPLETED");
  }

  const activeBooking = bookingData ?? booking;
  const bookingCode = activeBooking?.bookingCode;
  const serviceCat = activeBooking?.serviceCategory;
  const issueDesc = activeBooking?.issueDescription;
  const customerName = activeBooking?.customer?.fullName;
  const customerPhone = activeBooking?.customer?.phone;
  const customerProfile = activeBooking?.customer?.customerProfile;
  const customerAddress =
    customerProfile?.address?.trim() ||
    [customerProfile?.sector, customerProfile?.city].filter(Boolean).join(", ") ||
    "Islamabad";
  const cancellationReason = activeBooking?.cancellationReason;

  useEffect(() => {
    const bookingId = booking?.id;
    if (!bookingId) return;

    let active = true;
    const refresh = async () => {
      try {
        const updated = await api.getBooking(bookingId);
        if (!active) return;
        setBookingData(updated);
        if (
          updated.status === "SCHEDULED" ||
          updated.status === "IN_PROGRESS" ||
          updated.status === "COMPLETED" ||
          updated.status === "DISPUTED"
        ) {
          setJobState(updated.status);
        }
        setInvoiceGenerated(updated.status === "COMPLETED");
      } catch (error) {
        console.warn("Could not refresh provider booking:", error);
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

  const syncBooking = (updated: Booking) => {
    setBookingData(updated);
    onBookingUpdated?.(updated);
  };

  const handleStartWork = async () => {
    if (!activeBooking?.id) return;
    try {
      setLoading(true);
      await api.updateBookingStatus(activeBooking.id, "IN_PROGRESS", "Provider marked arrived & started work", "PROVIDER");
      const updatedBooking: Booking = { ...activeBooking, status: "IN_PROGRESS" };
      setBookingData(updatedBooking);
      setJobState("IN_PROGRESS");
      onBookingUpdated?.(updatedBooking);
      Alert.alert("Status Updated", "Job marked as IN PROGRESS. Customer has been notified.");
    } catch (e) {
      Alert.alert("Error Updating Status", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteWork = async () => {
    if (!activeBooking?.id) return;
    try {
      setLoading(true);
      await api.updateBookingStatus(activeBooking.id, "COMPLETED", "Provider completed job", "PROVIDER");
      const updatedBooking: Booking = { ...activeBooking, status: "COMPLETED" };
      setBookingData(updatedBooking);
      setJobState("COMPLETED");
      setInvoiceGenerated(true);
      onBookingUpdated?.(updatedBooking);
      Alert.alert(
        "Job Finished!",
        "Booking marked as completed. Payment is not recorded in the app.",
        [
          { text: "Rate Customer", onPress: () => setShowCustomerRating(true) },
          { text: "Later", style: "cancel" },
        ]
      );
    } catch (e) {
      Alert.alert("Error Completing Job", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleRaiseDispute = async () => {
    if (!activeBooking?.id) return;
    if (!disputeReason.trim()) {
      Alert.alert("Reason Required", "Please specify the reason for raising this dispute.");
      return;
    }
    try {
      setLoading(true);
      const reason = disputeReason.trim();
      await api.updateBookingStatus(activeBooking.id, "DISPUTED", reason, "PROVIDER");
      const updatedBooking: Booking = {
        ...activeBooking,
        status: "DISPUTED",
        cancellationReason: reason,
      };
      setBookingData(updatedBooking);
      setJobState("DISPUTED");
      setDisputeModalVisible(false);
      setDisputeReason("");
      onBookingUpdated?.(updatedBooking);
      Alert.alert("Dispute Logged", "Admin support team will inspect the case details and initiate resolution.");
    } catch (e) {
      Alert.alert("Error Raising Dispute", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!activeBooking) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
            <ArrowLeft size={22} color={BRAND.navy} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Active Job Management</Text>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Clock size={48} color={BRAND.navy58} />
          <Text style={{ fontSize: 16, fontWeight: "700", color: BRAND.navy }}>No Active Job Selected</Text>
          <Text style={{ fontSize: 12, color: BRAND.navy75, textAlign: "center" }}>
            Select an accepted job from your Inbox tab to manage its lifecycle status.
          </Text>
          <HzButton label="Return to Dashboard" onPress={onBack} style={{ marginTop: 12 }} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Active Job Management</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Status Tracker Card */}
        <HzCard style={styles.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Text style={styles.code}>{bookingCode} • {serviceCat}</Text>
            <View
              style={[
                styles.badge,
                jobState === "SCHEDULED" && { backgroundColor: BRAND.ice50 },
                jobState === "IN_PROGRESS" && { backgroundColor: BRAND.navy14 },
                jobState === "COMPLETED" && { backgroundColor: BRAND.ice },
                jobState === "DISPUTED" && { backgroundColor: BRAND.ice35 },
              ]}
            >
              <Text style={styles.badgeText}>{jobState}</Text>
            </View>
          </View>

          <Text style={styles.jobTitle}>{issueDesc}</Text>
          <Text style={styles.customerText}>
            Customer: {customerName || "Name not provided"} • {customerPhone || "Phone not provided"}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6 }}>
            <BrandIcon icon={Clock} variant="inline" size={14} />
            <Text style={styles.addressText}>
              Appointment: {String(activeBooking.appointmentDate).slice(0, 10)} • {activeBooking.startTime} - {activeBooking.endTime}
            </Text>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <BrandIcon icon={MapPin} variant="inline" size={14} />
            <Text style={styles.addressText}>{customerAddress}</Text>
          </View>
          {customerProfile?.address && customerProfile.sector && customerProfile.city ? (
            <Text style={styles.addressSubText}>
              {customerProfile.sector}, {customerProfile.city}
            </Text>
          ) : null}

          {/* Stepper */}
          <View style={styles.stepperRow}>
            <View style={styles.step}>
              <View style={[styles.stepDot, { backgroundColor: BRAND.navy }]}>
                <Check size={12} color={BRAND.white} />
              </View>
              <Text style={styles.stepLabel}>Accepted</Text>
            </View>
            <View style={[styles.stepLine, { backgroundColor: jobState !== "SCHEDULED" ? BRAND.navy : BRAND.navy14 }]} />
            <View style={styles.step}>
              <View style={[styles.stepDot, { backgroundColor: jobState !== "SCHEDULED" ? BRAND.navy : BRAND.ice }]}>
                <Check size={12} color={jobState !== "SCHEDULED" ? BRAND.white : BRAND.navy} />
              </View>
              <Text style={styles.stepLabel}>On Site</Text>
            </View>
            <View style={[styles.stepLine, { backgroundColor: jobState === "COMPLETED" ? BRAND.navy : BRAND.navy14 }]} />
            <View style={styles.step}>
              <View style={[styles.stepDot, { backgroundColor: jobState === "COMPLETED" ? BRAND.navy : BRAND.ice }]}>
                <Check size={12} color={jobState === "COMPLETED" ? BRAND.white : BRAND.navy} />
              </View>
              <Text style={styles.stepLabel}>Completed</Text>
            </View>
          </View>
        </HzCard>

        {/* Dispute Banner if DISPUTED */}
        {jobState === "DISPUTED" && (
          <HzCard style={styles.disputeBannerCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <BrandIcon icon={ShieldAlert} variant="badge" size={20} containerSize={44} />
              <View style={{ flex: 1 }}>
                <Text style={styles.disputeTitle}>Dispute Logged — Under Admin Review</Text>
                <Text style={styles.disputeSub}>
                  {cancellationReason ? `Reason: "${cancellationReason}"` : "Issue flagged for admin mediation."}
                </Text>
                <Text style={styles.disputeNote}>
                  Our support desk will evaluate the job status history and coordinate payout settlement.
                </Text>
              </View>
            </View>
          </HzCard>
        )}

        {/* Action Controls */}
        <HzCard style={styles.card}>
          <Text style={styles.sectionHeading}>Job Progress Controls</Text>

          {activeBooking ? (
            <BookingRescheduleProposal
              booking={activeBooking}
              role="PROVIDER"
              onUpdated={syncBooking}
              onSuggestAnotherTime={() => onReschedule(activeBooking, "reschedule-counter")}
              onChat={() => onChat(activeBooking)}
            />
          ) : null}

          {activeBooking && activeBooking.rescheduleStatus !== "PENDING" ? (
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => onChat(activeBooking)}
              accessibilityRole="button"
              accessibilityLabel="Chat about this booking"
            >
              <BrandIcon icon={MessageCircle} variant="inline" size={16} />
              <Text style={styles.chatButtonText}>Chat with customer</Text>
            </TouchableOpacity>
          ) : null}

          {jobState === "SCHEDULED" && (
            <View style={{ gap: 10, marginTop: 10 }}>
              {activeBooking?.rescheduleStatus !== "PENDING" &&
              activeBooking &&
              isMoreThanTenMinutesBeforeAppointment(
                String(activeBooking.appointmentDate),
                activeBooking.startTime
              ) ? (
                <HzButton
                  label="Propose Reschedule"
                  variant="secondary"
                  disabled={loading}
                  onPress={() => onReschedule(activeBooking)}
                />
              ) : null}
              <HzButton
                label={loading ? "Updating..." : "Mark Arrived & Start Work (IN PROGRESS)"}
                disabled={loading}
                onPress={handleStartWork}
              />
              <HzButton
                label="Raise Dispute / Report Customer Issue"
                variant="danger"
                disabled={loading}
                onPress={() => setDisputeModalVisible(true)}
              />
            </View>
          )}

          {jobState === "IN_PROGRESS" && (
            <View style={{ gap: 10, marginTop: 10 }}>
              <TouchableOpacity style={styles.voiceNoteBtn}>
                <Mic size={18} color={BRAND.white} />
                <Text style={styles.voiceNoteText}>Record Work Voice Note (Whisper NLP)</Text>
              </TouchableOpacity>

              <HzButton
                label={loading ? "Updating..." : "Mark Job Finished & Request Customer Approval"}
                style={{ backgroundColor: BRAND.navy }}
                disabled={loading}
                onPress={handleCompleteWork}
              />

              <HzButton
                label="Raise Dispute / Report Customer Issue"
                variant="danger"
                disabled={loading}
                onPress={() => setDisputeModalVisible(true)}
              />
            </View>
          )}

          {jobState === "COMPLETED" && (
            <View style={{ gap: 10, marginTop: 10 }}>
              <View style={styles.completedNotice}>
                <CheckCircle2 size={20} color={BRAND.navy} />
                <Text style={styles.completedNoticeText}>
                  Job finished. Payment is not recorded in the app.
                </Text>
              </View>

              {activeBooking?.providerReview || showCustomerRating ? (
                <HzProviderCustomerReview
                  bookingId={activeBooking!.id}
                  review={activeBooking?.providerReview}
                  onSubmitted={(review) => {
                    if (!activeBooking) return;
                    const updated: Booking = { ...activeBooking, providerReview: review };
                    setBookingData(updated);
                    onBookingUpdated?.(updated);
                    onReviewSubmitted?.(updated, review);
                    void api
                      .getBooking(activeBooking.id)
                      .then((fresh) => {
                        const synced: Booking = {
                          ...fresh,
                          providerReview: fresh.providerReview ?? review,
                        };
                        setBookingData(synced);
                        onBookingUpdated?.(synced);
                      })
                      .catch(() => undefined);
                  }}
                />
              ) : (
                <HzButton
                  label="Rate Customer"
                  variant="secondary"
                  onPress={() => setShowCustomerRating(true)}
                />
              )}

              <HzButton
                label="Return to Dashboard"
                onPress={onFinishJob}
              />
            </View>
          )}

          {jobState === "DISPUTED" && (
            <View style={{ gap: 10, marginTop: 10 }}>
              <HzButton
                label="Return to Dashboard"
                onPress={onFinishJob}
              />
            </View>
          )}
        </HzCard>

        {/* Completed Booking Summary */}
        {invoiceGenerated && (
          <HzCard style={styles.invoiceCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 }}>
              <FileText size={18} color={BRAND.navy} />
              <Text style={styles.invoiceHeading}>
                Completed Booking • {bookingCode}
              </Text>
            </View>

            <View style={styles.itemRow}>
              <Text style={styles.itemName}>{serviceCat || "Service"} estimate</Text>
              <Text style={styles.itemPrice}>
                {typeof activeBooking.estimatedPrice === "number"
                  ? `PKR ${activeBooking.estimatedPrice}`
                  : "Estimate unavailable"}
              </Text>
            </View>
            <Text style={styles.invoiceNote}>
              This is the booking estimate, not a payment receipt.
            </Text>
          </HzCard>
        )}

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
              <BrandIcon icon={AlertTriangle} variant="badge" size={18} containerSize={36} />
              <Text style={styles.modalTitle}>Report Customer / Job Issue</Text>
            </View>
            <Text style={styles.modalSubtitle}>
              Please select or describe the issue encountered with this customer:
            </Text>

            <View style={{ gap: 6, marginVertical: 10 }}>
              {[
                "Customer refused payment or scope change",
                "Customer unsafe environment / misbehavior",
                "Incorrect address or unavailable on site",
                "Customer cancelled after work started"
              ].map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={[
                    styles.reasonChip,
                    disputeReason === reason && { backgroundColor: BRAND.ice, borderColor: BRAND.navy },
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
  code: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: BRAND.navy,
  },
  jobTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
    marginTop: 8,
  },
  customerText: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 4,
  },
  addressText: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  addressSubText: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  step: {
    alignItems: "center",
    gap: 4,
  },
  stepDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  stepLabel: {
    fontSize: 10,
    fontWeight: "600",
    color: BRAND.navy,
  },
  stepLine: {
    flex: 1,
    height: 2,
    marginHorizontal: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  voiceNoteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND.navy,
    paddingVertical: 12,
    borderRadius: 20,
  },
  voiceNoteText: {
    color: BRAND.white,
    fontSize: 13,
    fontWeight: "600",
  },
  completedNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: BRAND.ice,
    padding: 12,
    borderRadius: 12,
  },
  completedNoticeText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  invoiceCard: {
    padding: 16,
    backgroundColor: BRAND.white,
  },
  chatButton: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginTop: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.ice,
  },
  chatButtonText: { color: BRAND.navy, fontSize: 13, fontWeight: "700" },
  invoiceHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
  },
  itemName: {
    fontSize: 13,
    color: BRAND.navy75,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  invoiceNote: {
    marginTop: 8,
    fontSize: 11,
    color: BRAND.navy58,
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
    fontSize: 17,
    fontWeight: "800",
    color: BRAND.navy,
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
    color: BRAND.navy58,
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
    color: BRAND.navy58,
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
});
