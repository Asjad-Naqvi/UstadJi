import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { ArrowLeft, Clock } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton } from "../components/HzPrimitives";
import { api, AvailabilitySlot, BookingAlternativeProvider } from "../services/api";
import { formatLocalDate } from "../services/local-date";

export type DateTimePickerCaller = "provider-results" | "provider-profile" | "job-status";

interface HzDateTimePickerScreenProps {
  providerId?: string;
  mode: "booking" | "reschedule";
  bookingId?: string;
  alternativeBookingContext?: {
    bookingId: string;
    provider: BookingAlternativeProvider;
  };
  callerScreen: DateTimePickerCaller;
  onBack: (callerScreen: DateTimePickerCaller) => void;
  onConfirm: (date: string, slot: AvailabilitySlot) => void;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export const HzDateTimePickerScreen: React.FC<HzDateTimePickerScreenProps> = ({
  providerId,
  mode,
  bookingId,
  callerScreen,
  onBack,
  onConfirm,
}) => {
  const [selectedDate, setSelectedDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return formatLocalDate(tomorrow);
  });
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);
  const [completedRequestKey, setCompletedRequestKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<{
    requestKey: string;
    message: string;
  } | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const dates = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const date = new Date();
        date.setDate(date.getDate() + i);
        return {
          day: DAYS[date.getDay()],
          dateNum: date.getDate(),
          month: MONTHS[date.getMonth()],
          iso: formatLocalDate(date),
        };
      }),
    []
  );
  const selectedDateItem = dates.find((date) => date.iso === selectedDate) || dates[0];
  const requestKey = JSON.stringify([providerId, bookingId, mode, selectedDate, retryKey]);

  useEffect(() => {
    let active = true;
    if (!providerId || (mode === "reschedule" && !bookingId)) {
      return;
    }

    void api
      .getAvailability(providerId, selectedDate)
      .then((availableSlots) => {
        if (!active) return;
        setSlots(availableSlots);
        setLoadError(null);
        setSelectedSlot((previous) => {
          if (!previous) return null;
          return (
            availableSlots.find(
              (slot) =>
                slot.startTime === previous.startTime &&
                slot.endTime === previous.endTime &&
                slot.isAvailable &&
                !slot.isLocked
            ) ?? null
          );
        });
      })
      .catch((cause: unknown) => {
        if (active) {
          setLoadError(
            {
              requestKey,
              message:
                cause instanceof Error
                  ? cause.message
                  : "Could not load available time slots.",
            }
          );
        }
      })
      .finally(() => {
        if (active) setCompletedRequestKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [providerId, bookingId, mode, selectedDate, retryKey, requestKey]);

  const missingContextError =
    mode === "reschedule" && !bookingId
      ? "Booking information is unavailable."
      : !providerId
      ? "Choose a provider before selecting an appointment."
      : null;
  const effectiveSlots = missingContextError ? [] : slots;
  const effectiveSelectedSlot = missingContextError ? null : selectedSlot;
  const effectiveLoading = missingContextError ? false : completedRequestKey !== requestKey;
  const effectiveLoadError =
    missingContextError ||
    (loadError?.requestKey === requestKey ? loadError.message : null);
  const canContinue =
    !effectiveLoading &&
    !effectiveLoadError &&
    Boolean(effectiveSelectedSlot?.isAvailable && !effectiveSelectedSlot.isLocked);

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onBack(callerScreen)} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
        {mode === "reschedule" ? "Reschedule Appointment" : "Select Date & Time"}
        </Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16 }}>
        {/* Date Selector */}
        <Text style={styles.sectionHeading}>Choose Appointment Date</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateRow}>
          {dates.map((date) => {
            const isSelected = selectedDate === date.iso;
            return (
              <TouchableOpacity
                key={date.iso}
                style={[styles.datePill, isSelected && styles.datePillSelected]}
                onPress={() => setSelectedDate(date.iso)}
              >
                <Text style={[styles.dayLabel, isSelected && { color: "#FFFFFF" }]}>{date.day}</Text>
                <Text style={[styles.dateNum, isSelected && { color: "#FFFFFF" }]}>{date.dateNum}</Text>
                <Text style={[styles.monthLabel, isSelected && { color: "#E5E7EB" }]}>{date.month}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Time Slots */}
        <Text style={[styles.sectionHeading, { marginTop: 24 }]}>Available Time Slots</Text>
        <Text style={styles.slotNote}>Availability for {selectedDate}</Text>

        {effectiveLoading ? (
          <View style={styles.messageBox}>
            <ActivityIndicator color={COLORS.navy} />
            <Text style={styles.messageText}>Loading available slots…</Text>
          </View>
        ) : effectiveLoadError ? (
          <View style={styles.messageBox}>
            <Text style={styles.errorText}>{effectiveLoadError}</Text>
            {providerId && !(mode === "reschedule" && !bookingId) ? (
              <HzButton
                label="Retry"
                variant="secondary"
                onPress={() => setRetryKey((key) => key + 1)}
              />
            ) : null}
          </View>
        ) : effectiveSlots.length === 0 ? (
          <View style={styles.messageBox}>
            <Text style={styles.messageText}>No working-hour slots are available on this date.</Text>
          </View>
        ) : (
          <View style={styles.slotsGrid}>
            {effectiveSlots.map((slot) => {
              const isAvailable = slot.isAvailable && !slot.isLocked;
              const isSelected =
                effectiveSelectedSlot?.startTime === slot.startTime &&
                effectiveSelectedSlot?.endTime === slot.endTime;
              const period = getPeriod(slot.startTime);
              return (
                <TouchableOpacity
                  key={`${slot.startTime}-${slot.endTime}`}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !isAvailable, selected: isSelected }}
                  disabled={!isAvailable || effectiveLoading}
                  style={[
                    styles.slotCard,
                    !isAvailable && styles.slotDisabled,
                    isSelected && styles.slotSelected,
                  ]}
                  onPress={() => setSelectedSlot(slot)}
                >
                  <Clock
                    size={16}
                    color={isSelected ? "#FFFFFF" : !isAvailable ? "#9B9B9B" : COLORS.navy}
                  />
                  <Text
                    style={[
                      styles.slotTimeText,
                      isSelected && { color: "#FFFFFF" },
                      !isAvailable && { color: "#9B9B9B" },
                    ]}
                  >
                    {formatTime(slot.startTime)}
                  </Text>
                  <Text
                    style={[
                      styles.slotPeriodText,
                      isSelected && { color: "#E5E7EB" },
                      !isAvailable && { color: COLORS.orange },
                    ]}
                  >
                    {isAvailable ? period : "Unavailable"}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Bottom Continue Bar */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.summaryDateLabel}>Selected Slot</Text>
          <Text style={styles.summaryDateVal}>
            {selectedDateItem.day}, {selectedDateItem.dateNum} {selectedDateItem.month}
            {" • "}
            {effectiveSelectedSlot
              ? `${formatTime(effectiveSelectedSlot.startTime)} - ${formatTime(effectiveSelectedSlot.endTime)}`
              : "Select an available time"}
          </Text>
        </View>
        <HzButton
          label="Continue →"
          style={{ flex: 1 }}
          disabled={!canContinue || !effectiveSelectedSlot}
          onPress={() =>
            effectiveSelectedSlot && onConfirm(selectedDate, effectiveSelectedSlot)
          }
        />
      </View>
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
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: "#161533",
    marginBottom: 10,
  },
  dateRow: {
    gap: 10,
  },
  datePill: {
    width: 64,
    height: 84,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8E3DB",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  datePillSelected: {
    backgroundColor: "#161533",
    borderColor: "#161533",
  },
  dayLabel: {
    fontSize: 11,
    color: "#9B9B9B",
    fontWeight: "500",
  },
  dateNum: {
    fontSize: 18,
    fontWeight: "800",
    color: "#161533",
  },
  monthLabel: {
    fontSize: 10,
    color: "#9B9B9B",
  },
  slotNote: {
    fontSize: 11,
    color: "#9B9B9B",
    marginBottom: 12,
  },
  messageBox: {
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    minHeight: 100,
    padding: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  messageText: {
    color: "#555555",
    fontSize: 13,
    textAlign: "center",
  },
  errorText: {
    color: "#DC2626",
    fontSize: 13,
    textAlign: "center",
  },
  slotsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  slotCard: {
    width: "48%",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: "#E8E3DB",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  slotSelected: {
    backgroundColor: "#161533",
    borderColor: "#161533",
  },
  slotDisabled: {
    backgroundColor: "#F3F4F6",
    borderColor: "#E5E7EB",
  },
  slotTimeText: {
    fontSize: 13,
    fontWeight: "700",
    color: "#161533",
  },
  slotPeriodText: {
    fontSize: 10,
    color: "#9B9B9B",
    marginLeft: "auto",
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#E8E3DB",
  },
  summaryDateLabel: {
    fontSize: 10,
    color: "#9B9B9B",
  },
  summaryDateVal: {
    fontSize: 12,
    fontWeight: "700",
    color: "#161533",
  },
});

function formatTime(time: string): string {
  const [hourText, minute] = time.split(":");
  const hour = Number(hourText) % 24;
  const suffix = hour >= 12 ? "PM" : "AM";
  const displayHour = hour % 12 || 12;
  return `${displayHour}:${minute} ${suffix}`;
}

function getPeriod(time: string): string {
  const hour = Number(time.split(":")[0]);
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  return "Evening";
}
