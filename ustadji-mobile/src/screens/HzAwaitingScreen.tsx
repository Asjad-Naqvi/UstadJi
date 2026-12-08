import { BRAND } from "../theme/brand";
import React, { useState, useEffect, useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Modal } from "react-native";
import { ArrowLeft, Clock } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { api, Booking } from "../services/api";

interface HzAwaitingScreenProps {
  onBack?: () => void;
  onCancel: (booking: Booking) => void;
  onTerminal: (booking: Booking) => void;
  onAccepted: () => void;
  booking?: Booking;
}

export const HzAwaitingScreen: React.FC<HzAwaitingScreenProps> = ({
  onBack,
  onCancel,
  onTerminal,
  onAccepted,
  booking,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(1795); // ~29:55
  const [loading, setLoading] = useState(false);
  const [cancelDialogVisible, setCancelDialogVisible] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancellationSubmitted, setCancellationSubmitted] = useState(false);
  const callbacksRef = useRef({ onAccepted, onTerminal });

  useEffect(() => {
    callbacksRef.current = { onAccepted, onTerminal };
  }, [onAccepted, onTerminal]);

  const bookingCode = booking?.bookingCode || "";
  const providerName = booking?.provider?.fullName || "Service Provider";

  useEffect(() => {
    let pollInterval: any;

    if (booking?.id && !cancelDialogVisible) {
      // Real-time polling every 3s to detect provider acceptance automatically
      pollInterval = setInterval(async () => {
        try {
          const fresh = await api.getBooking(booking.id);
          if (fresh.status === "SCHEDULED" || fresh.status === "IN_PROGRESS") {
            clearInterval(pollInterval);
            Alert.alert("Request Accepted", `${providerName} accepted your booking request. Ustad is on the way!`);
            callbacksRef.current.onAccepted();
          } else if (fresh.status === "REJECTED" || fresh.status === "EXPIRED" || fresh.status === "CANCELLED") {
            clearInterval(pollInterval);
            Alert.alert("Booking Update", `Your booking request was ${fresh.status.toLowerCase()} by provider.`);
            callbacksRef.current.onTerminal(fresh);
          }
        } catch (e) {
          console.warn("Polling booking status failed:", e);
        }
      }, 3000);
    }

    const timer = setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      clearInterval(timer);
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [booking?.id, cancelDialogVisible, providerName]);

  const handleCancelBooking = async () => {
    if (!booking?.id) {
      setCancelError("This booking could not be identified. Please try again from My Orders.");
      return;
    }

    setLoading(true);
    setCancelError(null);
    try {
      if (!cancellationSubmitted) {
        await api.updateBookingStatus(
          booking.id,
          "CANCELLED",
          "Cancelled by customer",
          "CUSTOMER"
        );
        setCancellationSubmitted(true);
      }
      const refreshedBooking = await api.getBooking(booking.id);
      setCancelDialogVisible(false);
      onCancel(refreshedBooking);
    } catch (error) {
      setCancelError(
        error instanceof Error ? error.message : "Could not cancel this booking. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = secondsLeft % 60;
  const timeFormatted = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  return (
    <View style={styles.container}>
      {/* Top Header with Back Button */}
      <View style={styles.topHeader}>
        <TouchableOpacity
          onPress={() => onBack?.()}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.topHeaderTitle}>Waiting for Confirmation</Text>
      </View>

      <View style={styles.body}>
        {/* Pulsing Timer Circle */}
        <View style={styles.pulseContainer}>
          <View style={styles.outerRing} />
          <View style={styles.innerCircle}>
            <Clock size={40} color={BRAND.white} />
          </View>
        </View>

        <Text style={styles.heading}>Awaiting Ustad Response</Text>
        <Text style={styles.subheading}>30-Minute Response Window Active ({bookingCode})</Text>

        {/* Countdown Timer */}
        <View style={styles.timerBox}>
          <Text style={styles.timerDigits}>{timeFormatted}</Text>
          <Text style={styles.timerLabel}>Time remaining for Ustad to accept</Text>
        </View>

        <Text style={styles.infoText}>
          {providerName} has been notified. You can exit this screen anytime — your order is saved under &quot;My Orders&quot; tab and will notify you when accepted!
        </Text>

        <View style={styles.btnStack}>
          <HzButton
            label="Back to My Orders"
            style={{ backgroundColor: BRAND.navy }}
            onPress={() => onBack?.()}
          />
          <HzButton
            label="Cancel Booking Request"
            variant="danger"
            disabled={loading}
            onPress={() => {
              setCancelError(null);
              setCancelDialogVisible(true);
            }}
          />
        </View>
      </View>
      <Modal
        visible={cancelDialogVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!loading) setCancelDialogVisible(false);
        }}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Cancel booking request?</Text>
            <Text style={styles.modalMessage}>
              This will cancel your request with {providerName}.
            </Text>
            {cancelError ? <Text style={styles.errorText}>{cancelError}</Text> : null}
            <View style={styles.modalActions}>
              <HzButton
                label="Keep Booking"
                variant="secondary"
                style={{ flex: 1 }}
                disabled={loading}
                onPress={() => setCancelDialogVisible(false)}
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
  topHeader: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 12,
  },
  backBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  topHeaderTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  body: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  pulseContainer: {
    width: 120,
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  outerRing: {
    position: "absolute",
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: BRAND.ice50,
  },
  innerCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: BRAND.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  heading: {
    fontSize: 22,
    fontWeight: "700",
    color: BRAND.navy,
  },
  subheading: {
    fontSize: 13,
    color: BRAND.navy58,
    marginTop: 4,
  },
  timerBox: {
    backgroundColor: BRAND.white,
    borderRadius: 16,
    paddingHorizontal: 28,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    alignItems: "center",
    marginVertical: 24,
  },
  timerDigits: {
    fontSize: 36,
    fontWeight: "800",
    color: BRAND.navy,
    letterSpacing: 2,
  },
  timerLabel: {
    fontSize: 11,
    color: BRAND.navy58,
    marginTop: 4,
  },
  infoText: {
    fontSize: 12,
    color: BRAND.navy75,
    textAlign: "center",
    lineHeight: 18,
    marginBottom: 32,
    paddingHorizontal: 16,
  },
  btnStack: {
    width: "100%",
    gap: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: BRAND.navy75,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    width: "100%",
    maxWidth: 400,
    padding: 20,
    borderRadius: 16,
    backgroundColor: BRAND.white,
  },
  modalTitle: {
    color: BRAND.navy,
    fontSize: 17,
    fontWeight: "700",
  },
  modalMessage: {
    color: BRAND.navy75,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 10,
  },
  modalActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 18,
  },
});
