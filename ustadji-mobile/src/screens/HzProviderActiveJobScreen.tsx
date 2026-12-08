import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Modal,
  TextInput,
} from "react-native";
import { ArrowLeft, CheckCircle2, Clock, Phone, MapPin, Mic, FileText, Check, AlertTriangle, ShieldAlert } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { HzProviderCustomerReview } from "../components/HzProviderCustomerReview";
import { api, Booking } from "../services/api";

interface HzProviderActiveJobScreenProps {
  onBack: () => void;
  onFinishJob: () => void;
  booking?: Booking;
}

export const HzProviderActiveJobScreen: React.FC<HzProviderActiveJobScreenProps> = ({
  onBack,
  onFinishJob,
  booking,
}) => {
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

  const bookingCode = booking?.bookingCode;
  const serviceCat = booking?.serviceCategory;
  const issueDesc = booking?.issueDescription;
  const customerName = booking?.customer?.fullName;
  const customerPhone = booking?.customer?.phone;
  const customerProfile = booking?.customer?.customerProfile;
  const customerAddress =
    customerProfile?.address?.trim() ||
    [customerProfile?.sector, customerProfile?.city].filter(Boolean).join(", ") ||
    "Customer address not provided";
  const cancellationReason = booking?.cancellationReason;

  const handleStartWork = async () => {
    if (!booking?.id) return;
    try {
      setLoading(true);
      await api.updateBookingStatus(booking.id, "IN_PROGRESS", "Provider marked arrived & started work", "PROVIDER");
      setJobState("IN_PROGRESS");
      Alert.alert("Status Updated", "Job marked as IN PROGRESS. Customer has been notified.");
    } catch (e) {
      Alert.alert("Error Updating Status", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteWork = async () => {
    if (!booking?.id) return;
    try {
      setLoading(true);
      await api.updateBookingStatus(booking.id, "COMPLETED", "Provider completed job", "PROVIDER");
      setJobState("COMPLETED");
      setInvoiceGenerated(true);
      Alert.alert(
        "Job Finished!",
        "Invoice generated and receipt sent to the customer.",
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
    if (!booking?.id) return;
    if (!disputeReason.trim()) {
      Alert.alert("Reason Required", "Please specify the reason for raising this dispute.");
      return;
    }
    try {
      setLoading(true);
      await api.updateBookingStatus(booking.id, "DISPUTED", disputeReason.trim(), "PROVIDER");
      setJobState("DISPUTED");
      setDisputeModalVisible(false);
      setDisputeReason("");
      Alert.alert("Dispute Logged", "Admin support team will inspect the case details and initiate resolution.");
    } catch (e) {
      Alert.alert("Error Raising Dispute", (e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  if (!booking) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
            <ArrowLeft size={22} color={COLORS.navy} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Active Job Management</Text>
        </View>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, gap: 12 }}>
          <Clock size={48} color="#9B9B9B" />
          <Text style={{ fontSize: 16, fontWeight: "700", color: "#161533" }}>No Active Job Selected</Text>
          <Text style={{ fontSize: 12, color: "#9B9B9B", textAlign: "center" }}>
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
          <ArrowLeft size={22} color={COLORS.navy} />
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
                jobState === "SCHEDULED" && { backgroundColor: "rgba(76, 175, 132, 0.15)" },
                jobState === "IN_PROGRESS" && { backgroundColor: "rgba(22, 21, 51, 0.15)" },
                jobState === "COMPLETED" && { backgroundColor: "rgba(16, 185, 129, 0.2)" },
                jobState === "DISPUTED" && { backgroundColor: "rgba(255, 107, 53, 0.15)" },
              ]}
            >
              <Text style={[styles.badgeText, jobState === "DISPUTED" && { color: "#FF6B35" }]}>{jobState}</Text>
            </View>
          </View>

          <Text style={styles.jobTitle}>{issueDesc}</Text>
          <Text style={styles.customerText}>
            Customer: {customerName || "Name not provided"} • {customerPhone || "Phone not provided"}
          </Text>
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
              <View style={[styles.stepDot, { backgroundColor: COLORS.green }]}>
                <Check size={12} color="#FFFFFF" />
              </View>
              <Text style={styles.stepLabel}>Accepted</Text>
            </View>
            <View style={[styles.stepLine, { backgroundColor: jobState !== "SCHEDULED" ? COLORS.green : "#E8E3DB" }]} />
            <View style={styles.step}>
              <View style={[styles.stepDot, { backgroundColor: jobState !== "SCHEDULED" ? COLORS.green : "#E8E3DB" }]}>
                <Check size={12} color="#FFFFFF" />
              </View>
              <Text style={styles.stepLabel}>On Site</Text>
            </View>
            <View style={[styles.stepLine, { backgroundColor: jobState === "COMPLETED" ? COLORS.green : "#E8E3DB" }]} />
            <View style={styles.step}>
              <View style={[styles.stepDot, { backgroundColor: jobState === "COMPLETED" ? COLORS.green : "#E8E3DB" }]}>
                <Check size={12} color="#FFFFFF" />
              </View>
              <Text style={styles.stepLabel}>Completed</Text>
            </View>
          </View>
        </HzCard>

        {/* Dispute Banner if DISPUTED */}
        {jobState === "DISPUTED" && (
          <HzCard style={styles.disputeBannerCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <ShieldAlert size={26} color="#FF6B35" />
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

          {jobState === "SCHEDULED" && (
            <View style={{ gap: 10, marginTop: 10 }}>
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
                <Mic size={18} color="#FFFFFF" />
                <Text style={styles.voiceNoteText}>Record Work Voice Note (Whisper NLP)</Text>
              </TouchableOpacity>

              <HzButton
                label={loading ? "Updating..." : "Mark Job Finished & Request Customer Approval"}
                style={{ backgroundColor: COLORS.green }}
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
                <CheckCircle2 size={20} color={COLORS.green} />
                <Text style={styles.completedNoticeText}>Job finished! Itemized invoice sent to customer.</Text>
              </View>

              {booking.providerReview || showCustomerRating ? (
                <HzProviderCustomerReview
                  bookingId={booking.id}
                  review={booking.providerReview}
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

        {/* Invoice Breakdown */}
        {invoiceGenerated && (
          <HzCard style={styles.invoiceCard}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 }}>
              <FileText size={18} color={COLORS.navy} />
              <Text style={styles.invoiceHeading}>Generated Invoice #INV-1001</Text>
            </View>

            <View style={styles.itemRow}>
              <Text style={styles.itemName}>Plumbing Diagnostic & Labor</Text>
              <Text style={styles.itemPrice}>PKR 800</Text>
            </View>
            <View style={styles.itemRow}>
              <Text style={styles.itemName}>High-Pressure Water Valve (1/2&quot;)</Text>
              <Text style={styles.itemPrice}>PKR 450</Text>
            </View>
            <View style={styles.itemRow}>
              <Text style={styles.itemName}>Teflon Tape & Sealant</Text>
              <Text style={styles.itemPrice}>PKR 120</Text>
            </View>

            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Total Payable</Text>
              <Text style={styles.totalVal}>PKR 1,370</Text>
            </View>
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
              <AlertTriangle size={22} color="#FF6B35" />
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
                    disputeReason === reason && { backgroundColor: "rgba(255, 107, 53, 0.15)", borderColor: "#FF6B35" },
                  ]}
                  onPress={() => setDisputeReason(reason)}
                >
                  <Text style={[styles.reasonChipText, disputeReason === reason && { color: "#FF6B35", fontWeight: "700" }]}>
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
  code: {
    fontSize: 14,
    fontWeight: "700",
    color: "#161533",
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#161533",
  },
  jobTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1A1A1A",
    marginTop: 8,
  },
  customerText: {
    fontSize: 12,
    color: "#555555",
    marginTop: 4,
  },
  addressText: {
    fontSize: 12,
    color: "#9B9B9B",
    marginTop: 2,
  },
  addressSubText: {
    fontSize: 12,
    color: "#9B9B9B",
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 18,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#F5F3EF",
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
    color: "#161533",
  },
  stepLine: {
    flex: 1,
    height: 2,
    marginHorizontal: 8,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#161533",
  },
  voiceNoteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#161533",
    paddingVertical: 12,
    borderRadius: 20,
  },
  voiceNoteText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600",
  },
  completedNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(76, 175, 132, 0.12)",
    padding: 12,
    borderRadius: 12,
  },
  completedNoticeText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#161533",
  },
  invoiceCard: {
    padding: 16,
    backgroundColor: "#FFFFFF",
  },
  invoiceHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#161533",
  },
  itemRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#FAF8F5",
  },
  itemName: {
    fontSize: 13,
    color: "#555555",
  },
  itemPrice: {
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
    fontSize: 17,
    fontWeight: "800",
    color: COLORS.green,
  },
  disputeBannerCard: {
    padding: 14,
    backgroundColor: "rgba(255, 107, 53, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 107, 53, 0.3)",
  },
  disputeTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: "#FF6B35",
  },
  disputeSub: {
    fontSize: 12,
    color: "#161533",
    marginTop: 2,
    fontWeight: "600",
  },
  disputeNote: {
    fontSize: 11,
    color: "#666666",
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    width: "100%",
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#161533",
  },
  modalSubtitle: {
    fontSize: 12,
    color: "#666666",
  },
  reasonChip: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E8E3DB",
    backgroundColor: "#FAF8F5",
  },
  reasonChipText: {
    fontSize: 12,
    color: "#161533",
  },
  textInput: {
    borderWidth: 1,
    borderColor: "#E8E3DB",
    borderRadius: 8,
    padding: 10,
    fontSize: 12,
    color: "#161533",
    backgroundColor: "#FAF8F5",
    textAlignVertical: "top",
    marginTop: 6,
  },
});
