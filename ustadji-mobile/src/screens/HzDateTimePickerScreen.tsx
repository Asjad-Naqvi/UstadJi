import { BRAND } from "../theme/brand";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { ArrowLeft, Clock } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { api, AvailabilitySlot, BookingAlternativeProvider } from "../services/api";
import { formatLocalDate } from "../services/local-date";

export type DateTimePickerCaller =
  | "main"
  | "provider-results"
  | "provider-profile"
  | "job-status"
  | "awaiting"
  | "provider-active-job";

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
  const [slotsRequestKey, setSlotsRequestKey] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AvailabilitySlot | null>(null);
  const [completedRequestKey, setCompletedRequestKey] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<{
    requestKey: string;
    message: string;
  } | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const previousAvailabilityContext = useRef<string | null>(null);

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
  const availabilityContextKey = JSON.stringify([providerId, bookingId, mode, selectedDate]);

  useEffect(() => {
    let active = true;
    if (!providerId || (mode === "reschedule" && !bookingId)) {
      return;
    }

    const preserveSelection =
      previousAvailabilityContext.current === availabilityContextKey;
    previousAvailabilityContext.current = availabilityContextKey;
    void api
      .getAvailability(
        providerId,
        selectedDate,
        mode === "reschedule" ? bookingId : undefined
      )
      .then((availableSlots) => {
        if (!active) return;
        setSlots(availableSlots);
        setSlotsRequestKey(requestKey);
        setLoadError(null);
        setSelectedSlot((previous) => {
          if (!preserveSelection || !previous) return null;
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
          setSlots([]);
          setSelectedSlot(null);
          setSlotsRequestKey(requestKey);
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
  }, [providerId, bookingId, mode, selectedDate, retryKey, requestKey, availabilityContextKey]);

  useEffect(() => {
    const interval = setInterval(() => {
      setRetryKey((key) => key + 1);
    }, 15000);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        setRetryKey((key) => key + 1);
      }
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);

  const missingContextError =
    mode === "reschedule" && !bookingId
      ? "Booking information is unavailable."
      : !providerId
      ? "Choose a provider before selecting an appointment."
      : null;
  const effectiveSlots =
    missingContextError || slotsRequestKey !== requestKey ? [] : slots;
  const effectiveSelectedSlot =
    missingContextError || slotsRequestKey !== requestKey ? null : selectedSlot;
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
          <ArrowLeft size={22} color={BRAND.navy} />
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
                onPress={() => {
                  setSlots([]);
                  setSelectedSlot(null);
                  setLoadError(null);
                  setSelectedDate(date.iso);
                }}
              >
                <Text style={[styles.dayLabel, isSelected && { color: BRAND.white }]}>{date.day}</Text>
                <Text style={[styles.dateNum, isSelected && { color: BRAND.white }]}>{date.dateNum}</Text>
                <Text style={[styles.monthLabel, isSelected && { color: BRAND.ice }]}>{date.month}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Time Slots */}
        <Text style={[styles.sectionHeading, { marginTop: 24 }]}>Available Time Slots</Text>
        <Text style={styles.slotNote}>Availability for {selectedDate}</Text>

        {effectiveLoading ? (
          <View style={styles.messageBox}>
            <ActivityIndicator color={BRAND.navy} />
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
                    color={isSelected ? BRAND.white : !isAvailable ? BRAND.navy58 : BRAND.navy}
                  />
                  <Text
                    style={[
                      styles.slotTimeText,
                      isSelected && { color: BRAND.white },
                      !isAvailable && { color: BRAND.navy58 },
                    ]}
                  >
                    {formatTime(slot.startTime)}
                  </Text>
                  <Text
                    style={[
                      styles.slotPeriodText,
                      isSelected && { color: BRAND.navy14 },
                      !isAvailable && { color: BRAND.navy },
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
        <View style={styles.summaryDetails}>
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
  sectionHeading: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
    marginBottom: 10,
  },
  dateRow: {
    gap: 10,
  },
  datePill: {
    width: 64,
    height: 84,
    backgroundColor: BRAND.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  datePillSelected: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  dayLabel: {
    fontSize: 11,
    color: BRAND.navy58,
    fontWeight: "500",
  },
  dateNum: {
    fontSize: 18,
    fontWeight: "800",
    color: BRAND.navy,
  },
  monthLabel: {
    fontSize: 10,
    color: BRAND.navy58,
  },
  slotNote: {
    fontSize: 11,
    color: BRAND.navy58,
    marginBottom: 12,
  },
  messageBox: {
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
  messageText: {
    color: BRAND.navy75,
    fontSize: 13,
    textAlign: "center",
  },
  errorText: {
    color: BRAND.navy,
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
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  slotSelected: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  slotDisabled: {
    backgroundColor: BRAND.ice,
    borderColor: BRAND.navy14,
  },
  slotTimeText: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
    flexShrink: 1,
  },
  slotPeriodText: {
    fontSize: 10,
    color: BRAND.navy58,
    marginLeft: "auto",
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 14,
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  summaryDateLabel: {
    fontSize: 10,
    color: BRAND.navy58,
  },
  summaryDetails: { flex: 1, minWidth: 0 },
  summaryDateVal: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
    flexShrink: 1,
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
