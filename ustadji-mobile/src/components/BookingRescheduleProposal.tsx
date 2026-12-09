import React, { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { MessageCircle } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { Booking, api } from "../services/api";
import { HzButton, HzCard } from "./HzPrimitives";
import { BrandIcon } from "./BrandIcon";
import { isMoreThanTenMinutesBeforeAppointment } from "../services/local-date";

interface BookingRescheduleProposalProps {
  booking: Booking;
  role: "CUSTOMER" | "PROVIDER";
  onUpdated: (booking: Booking) => void;
  onSuggestAnotherTime: () => void;
  onChat: () => void;
}

export const BookingRescheduleProposal: React.FC<BookingRescheduleProposalProps> = ({
  booking,
  role,
  onUpdated,
  onSuggestAnotherTime,
  onChat,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (booking.rescheduleStatus !== "PENDING") return null;

  const isIncoming = booking.rescheduleProposedBy !== role;
  const proposedDate = booking.proposedDate
    ? String(booking.proposedDate).slice(0, 10)
    : "Date unavailable";
  const proposedTime = booking.proposedStartTime && booking.proposedEndTime
    ? `${booking.proposedStartTime}–${booking.proposedEndTime}`
    : "";
  const canChangeAppointment = isMoreThanTenMinutesBeforeAppointment(
    String(booking.appointmentDate),
    booking.startTime
  );
  const canAcceptProposedTime =
    Boolean(booking.proposedDate && booking.proposedStartTime) &&
    isMoreThanTenMinutesBeforeAppointment(
      String(booking.proposedDate),
      booking.proposedStartTime || ""
    );

  const acceptProposal = async () => {
    try {
      setLoading(true);
      setError(null);
      const updated = await api.respondToReschedule(booking.id, "accept");
      onUpdated(updated);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the proposal.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <HzCard style={styles.card}>
      <Text style={styles.title}>
        {isIncoming ? "New time proposed" : "Reschedule proposal sent"}
      </Text>
      <Text style={styles.details}>
        {proposedDate}{proposedTime ? ` • ${proposedTime}` : ""}
      </Text>
      {!canChangeAppointment || !canAcceptProposedTime ? (
        <Text style={styles.cutoffNote}>
          The 10-minute cutoff has passed. Contact the other party in chat.
        </Text>
      ) : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {isIncoming ? (
        <View style={styles.actions}>
          <HzButton
            label={loading ? "Updating…" : "Accept"}
            style={styles.action}
            textStyle={styles.actionText}
            disabled={loading || !canAcceptProposedTime || !canChangeAppointment}
            onPress={() => void acceptProposal()}
          />
          <HzButton
            label="Suggest Another Time"
            variant="secondary"
            style={styles.action}
            textStyle={styles.actionText}
            disabled={loading || !canChangeAppointment}
            onPress={onSuggestAnotherTime}
          />
        </View>
      ) : null}
      <TouchableOpacity
        style={styles.chat}
        disabled={loading}
        onPress={onChat}
        accessibilityRole="button"
        accessibilityLabel="Chat about this booking"
      >
        <BrandIcon icon={MessageCircle} variant="inline" size={15} />
        <Text style={styles.chatText}>Chat</Text>
      </TouchableOpacity>
    </HzCard>
  );
};

const styles = StyleSheet.create({
  card: {
    gap: 6,
    borderWidth: 1,
    borderColor: BRAND.ice,
    borderRadius: 14,
    padding: 10,
    backgroundColor: BRAND.white,
  },
  title: { color: BRAND.navy, fontSize: 13, fontWeight: "700" },
  details: { color: BRAND.navy, fontSize: 12, fontWeight: "500" },
  error: { color: BRAND.navy, fontSize: 11 },
  cutoffNote: { color: BRAND.navy75, fontSize: 11 },
  actions: { flexDirection: "row", gap: 8 },
  action: {
    flex: 1,
    height: 38,
    minHeight: 38,
    borderRadius: 12,
    paddingHorizontal: 6,
  },
  actionText: { fontSize: 11, fontWeight: "600" },
  chat: {
    alignSelf: "flex-end",
    minHeight: 30,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: BRAND.ice,
    backgroundColor: BRAND.white,
  },
  chatText: { color: BRAND.navy, fontSize: 11, fontWeight: "700" },
});
