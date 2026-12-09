import { BRAND } from "../theme/brand";
import React, { useState, useEffect, useRef } from "react";
import { View, Text, StyleSheet, TouchableOpacity, Alert, Modal } from "react-native";
import { ArrowLeft, Clock, MessageCircle } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { ProviderAvatar } from "../components/ProviderAvatar";
import { BrandIcon } from "../components/BrandIcon";
import { api, Booking } from "../services/api";
import { BookingRescheduleProposal } from "../components/BookingRescheduleProposal";
import { isMoreThanTenMinutesBeforeAppointment } from "../services/local-date";
import {
  getRemainingResponseSeconds,
  keepEarliestOfferDeadline,
  parseOfferDeadline,
} from "../services/booking-recovery";

interface HzAwaitingScreenProps {
  onBack?: () => void;
  onCancel: (booking: Booking) => void;
  onTerminal: (booking: Booking) => void;
  onAccepted: () => void;
  onFindAlternatives: (params: { bookingId: string; excludeProviderId: string }) => void;
  onGoHome: () => void;
  onReschedule: (booking: Booking, mode?: "reschedule" | "reschedule-counter") => void;
  onChat: (booking: Booking) => void;
  onBookingUpdated: (booking: Booking) => void;
  booking?: Booking;
}

type CustomerActionOutcome = "REJECTED" | "EXPIRED";
type CustomerActionOutcomeState = { bookingId: string; outcome: CustomerActionOutcome };
type CountdownClock = { bookingId: string; now: number };
type OfferDeadlineState = {
  bookingId: string | undefined;
  deadlineMs: number | null;
  cleared: boolean;
};

const handledBookingOutcomes = new Set<string>();

export const HzAwaitingScreen: React.FC<HzAwaitingScreenProps> = ({
  onBack,
  onCancel,
  onTerminal,
  onAccepted,
  onFindAlternatives,
  onGoHome,
  onReschedule,
  onChat,
  onBookingUpdated,
  booking,
}) => {
  const [offerDeadlineState, setOfferDeadlineState] = useState<OfferDeadlineState>(() => ({
    bookingId: booking?.id,
    deadlineMs: parseOfferDeadline(booking?.acceptanceDeadline),
    cleared: false,
  }));
  const [countdownClock, setCountdownClock] = useState<CountdownClock | null>(null);
  const [loading, setLoading] = useState(false);
  const [cancelDialogVisible, setCancelDialogVisible] = useState(false);
  const [customerActionOutcomeState, setCustomerActionOutcomeState] =
    useState<CustomerActionOutcomeState | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancellationSubmitted, setCancellationSubmitted] = useState(false);
  const callbacksRef = useRef({ onAccepted, onTerminal, onBookingUpdated });
  const lastSeenBookingRef = useRef(booking);
  const pollIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pollInFlightRef = useRef(false);
  const currentDeadlineState =
    offerDeadlineState.bookingId === booking?.id ? offerDeadlineState : null;
  const incomingDeadlineMs = parseOfferDeadline(booking?.acceptanceDeadline);
  const acceptanceDeadlineMs = currentDeadlineState?.cleared
    ? null
    : keepEarliestOfferDeadline(currentDeadlineState?.deadlineMs ?? null, incomingDeadlineMs);
  const customerActionOutcome =
    customerActionOutcomeState && customerActionOutcomeState.bookingId === booking?.id
      ? customerActionOutcomeState.outcome
      : null;
  const clockNow =
    countdownClock && countdownClock.bookingId === booking?.id ? countdownClock.now : null;

  useEffect(() => {
    callbacksRef.current = { onAccepted, onTerminal, onBookingUpdated };
  }, [onAccepted, onTerminal, onBookingUpdated]);

  useEffect(() => {
    lastSeenBookingRef.current = booking;
  }, [booking]);

  const bookingCode = booking?.bookingCode || "";
  const providerName = booking?.provider?.fullName || "Service Provider";

  useEffect(() => {
    let active = true;

    if (booking?.id && !cancelDialogVisible) {
      const currentBookingId = booking.id;
      const poll = async () => {
        if (!active || pollInFlightRef.current) return;
        pollInFlightRef.current = true;
        try {
          const fresh = await api.getBooking(currentBookingId);
          if (!active) return;
          const previous = lastSeenBookingRef.current;
          if (
            fresh.status !== previous?.status ||
            String(fresh.appointmentDate) !== String(previous?.appointmentDate) ||
            fresh.startTime !== previous?.startTime ||
            fresh.endTime !== previous?.endTime ||
            fresh.rescheduleStatus !== previous?.rescheduleStatus ||
            String(fresh.proposedDate) !== String(previous?.proposedDate) ||
            fresh.proposedStartTime !== previous?.proposedStartTime ||
            fresh.proposedEndTime !== previous?.proposedEndTime ||
            fresh.rescheduleProposedBy !== previous?.rescheduleProposedBy
          ) {
            lastSeenBookingRef.current = fresh;
            callbacksRef.current.onBookingUpdated(fresh);
          }
          if (fresh.status === "PENDING_ACCEPTANCE") {
            const refreshedDeadline = parseOfferDeadline(fresh.acceptanceDeadline);
            if (refreshedDeadline !== null) {
              setOfferDeadlineState((current) => {
                if (current.bookingId === currentBookingId && current.cleared) return current;
                const currentDeadline = current.bookingId === currentBookingId
                  ? current.deadlineMs
                  : parseOfferDeadline(booking?.acceptanceDeadline);
                return {
                  bookingId: currentBookingId,
                  deadlineMs: keepEarliestOfferDeadline(
                    keepEarliestOfferDeadline(
                      currentDeadline,
                      parseOfferDeadline(booking?.acceptanceDeadline)
                    ),
                    refreshedDeadline
                  ),
                  cleared: false,
                };
              });
            }
          } else if (fresh.status !== "MATCHING") {
            setOfferDeadlineState({
              bookingId: currentBookingId,
              deadlineMs: null,
              cleared: true,
            });
          }

          if (fresh.status === "SCHEDULED" || fresh.status === "IN_PROGRESS") {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            Alert.alert("Request Accepted", `${providerName} accepted your booking request. Your Ustad is on the way!`);
            callbacksRef.current.onAccepted();
          } else if (
            (fresh.status === "REJECTED" || fresh.status === "EXPIRED") &&
            fresh.matchingState === "CUSTOMER_ACTION_REQUIRED"
          ) {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            const outcomeKey = `${fresh.id}:${fresh.status}:${fresh.matchingState}`;
            if (handledBookingOutcomes.has(outcomeKey)) return;
            handledBookingOutcomes.add(outcomeKey);
            setCustomerActionOutcomeState({ bookingId: fresh.id, outcome: fresh.status });
          } else if (fresh.status === "CANCELLED") {
            if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
            pollIntervalRef.current = null;
            Alert.alert("Booking Update", `Your booking request was ${fresh.status.toLowerCase()} by provider.`);
            callbacksRef.current.onTerminal(fresh);
          }
        } catch (e) {
          if (active) console.warn("Polling booking status failed:", e);
        } finally {
          pollInFlightRef.current = false;
        }
      };
      void poll();
      pollIntervalRef.current = setInterval(() => void poll(), 3000);
    }

    return () => {
      active = false;
      if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    };
  }, [booking?.acceptanceDeadline, booking?.id, cancelDialogVisible, providerName]);

  useEffect(() => {
    if (acceptanceDeadlineMs === null || !booking?.id) return;

    const bookingId = booking.id;
    const updateClock = () => setCountdownClock({ bookingId, now: Date.now() });
    const initialTick = setTimeout(updateClock, 0);
    const interval = setInterval(updateClock, 1000);

    return () => {
      clearTimeout(initialTick);
      clearInterval(interval);
    };
  }, [acceptanceDeadlineMs, booking?.id]);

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

  const secondsLeft =
    clockNow === null || acceptanceDeadlineMs === null
      ? null
      : getRemainingResponseSeconds(acceptanceDeadlineMs, clockNow);
  const timeFormatted = secondsLeft === null
    ? "--:--"
    : `${String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:${String(secondsLeft % 60).padStart(2, "0")}`;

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
        <Text style={styles.subheading}>
          {secondsLeft === null
            ? `Checking provider response deadline (${bookingCode})`
            : secondsLeft === 0
              ? `Provider response deadline reached (${bookingCode})`
              : `30-Minute Response Window Active (${bookingCode})`}
        </Text>

        {/* Countdown Timer */}
        <View style={styles.timerBox}>
          <Text style={styles.timerDigits}>{timeFormatted}</Text>
          <Text style={styles.timerLabel}>
            {secondsLeft === null
              ? "Loading the provider response deadline"
              : secondsLeft === 0
                ? "Waiting for booking status update"
                : "Time remaining for Ustad to accept"}
          </Text>
        </View>

        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <ProviderAvatar
            name={providerName}
            avatarUrl={booking?.provider?.providerProfile?.avatarUrl}
            size={40}
          />
          <Text style={[styles.infoText, { flex: 1 }]}>
            {providerName} has been notified. You can exit this screen anytime — your order is saved under &quot;My Orders&quot; tab and will notify you when accepted!
          </Text>
        </View>

        {booking ? (
          <BookingRescheduleProposal
            booking={booking}
            role="CUSTOMER"
                      onUpdated={onBookingUpdated}
            onSuggestAnotherTime={() => onReschedule(booking, "reschedule-counter")}
            onChat={() => onChat(booking)}
          />
        ) : null}

        <View style={styles.btnStack}>
          {booking &&
          booking.rescheduleStatus !== "PENDING" &&
          isMoreThanTenMinutesBeforeAppointment(
            String(booking.appointmentDate),
            booking.startTime
          ) ? (
            <HzButton
              label="Propose Reschedule"
              variant="secondary"
              disabled={loading}
              onPress={() => onReschedule(booking)}
            />
          ) : null}
          {booking && booking.rescheduleStatus !== "PENDING" ? (
            <TouchableOpacity
              style={styles.chatButton}
              onPress={() => onChat(booking)}
              accessibilityRole="button"
              accessibilityLabel="Chat about this booking"
            >
              <BrandIcon icon={MessageCircle} variant="inline" size={16} />
              <Text style={styles.chatButtonText}>Chat with provider</Text>
            </TouchableOpacity>
          ) : null}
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
      <Modal
        visible={customerActionOutcome !== null}
        transparent
        animationType="fade"
        onRequestClose={() => undefined}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.outcomeModalContent}>
            <Text style={styles.outcomeModalTitle}>
              {customerActionOutcome === "REJECTED"
                ? "Provider unable to accept"
                : "Provider did not respond"}
            </Text>
            <Text style={styles.outcomeModalMessage}>
              {customerActionOutcome === "REJECTED"
                ? "The provider could not accept your booking request."
                : "The provider did not respond within the allowed 30-minute time."}
            </Text>
            <View style={styles.outcomeModalActions}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.outcomeButton}
                onPress={() => {
                  if (!booking?.id || !booking.providerId) return;
                  setCustomerActionOutcomeState(null);
                  onFindAlternatives({
                    bookingId: booking.id,
                    excludeProviderId: booking.providerId,
                  });
                }}
              >
                <Text style={styles.outcomeButtonText}>Find me other providers</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.outcomeButton}
                onPress={() => {
                  setCustomerActionOutcomeState(null);
                  onGoHome();
                }}
              >
                <Text style={styles.outcomeButtonText}>OK</Text>
              </TouchableOpacity>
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
  outcomeModalContent: {
    width: "100%",
    maxWidth: 400,
    padding: 20,
    borderRadius: 16,
    backgroundColor: BRAND.navy,
  },
  outcomeModalTitle: {
    color: "#FFFFFF",
    fontSize: 17,
    fontWeight: "700",
  },
  outcomeModalMessage: {
    color: "#FFFFFF",
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  outcomeModalActions: {
    gap: 10,
    marginTop: 18,
  },
  outcomeButton: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  outcomeButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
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
