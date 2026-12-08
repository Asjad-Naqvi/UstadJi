import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
} from "lucide-react-native";
import { BrandIcon } from "../components/BrandIcon";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { api, Provider, ProviderWorkingHour } from "../services/api";
import { BRAND } from "../theme/brand";

interface ShiftDraft {
  id: string;
  startTime: string;
  endTime: string;
}

interface DayScheduleDraft {
  dayOfWeek: number;
  label: string;
  isWorkingDay: boolean;
  shifts: ShiftDraft[];
}

interface HzProviderSchedulePreferencesScreenProps {
  providerId?: string;
  initialProvider?: Provider | null;
  onBack: () => void;
  onSaved: (updatedProvider: Provider) => void;
}

const ORDERED_DAYS: { dayOfWeek: number; label: string }[] = [
  { dayOfWeek: 1, label: "Monday" },
  { dayOfWeek: 2, label: "Tuesday" },
  { dayOfWeek: 3, label: "Wednesday" },
  { dayOfWeek: 4, label: "Thursday" },
  { dayOfWeek: 5, label: "Friday" },
  { dayOfWeek: 6, label: "Saturday" },
  { dayOfWeek: 0, label: "Sunday" },
];

const BUFFER_PRESETS = [0, 15, 30, 45, 60];
const SHIFT_PRESETS: { label: string; startTime: string; endTime: string }[] = [
  { label: "Full Day (09:00–18:00)", startTime: "09:00", endTime: "18:00" },
  { label: "Morning (06:00–12:00)", startTime: "06:00", endTime: "12:00" },
  { label: "Afternoon (12:00–17:00)", startTime: "12:00", endTime: "17:00" },
  { label: "Evening (17:00–21:00)", startTime: "17:00", endTime: "21:00" },
];

const START_TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const END_TIME_RE = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function makeShiftId(dayOfWeek: number, index: number): string {
  return `${dayOfWeek}-${index}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function buildDaySchedule(workingHours?: ProviderWorkingHour[]): DayScheduleDraft[] {
  const safeHours = Array.isArray(workingHours) ? workingHours : [];
  return ORDERED_DAYS.map(({ dayOfWeek, label }) => {
    const activeWindows = safeHours
      .filter((window) => window.dayOfWeek === dayOfWeek && window.isWorkingDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    return {
      dayOfWeek,
      label,
      isWorkingDay: activeWindows.length > 0,
      shifts:
        activeWindows.length > 0
          ? activeWindows.map((window, index) => ({
              id: window.id || makeShiftId(dayOfWeek, index),
              startTime: window.startTime,
              endTime: window.endTime,
            }))
          : [{ id: makeShiftId(dayOfWeek, 0), startTime: "09:00", endTime: "18:00" }],
    };
  });
}

export const HzProviderSchedulePreferencesScreen: React.FC<
  HzProviderSchedulePreferencesScreenProps
> = ({ providerId, initialProvider, onBack, onSaved }) => {
  const initialProfile = initialProvider?.providerProfile;
  const [bufferMinutes, setBufferMinutes] = useState<string>(
    typeof initialProfile?.bufferMinutes === "number"
      ? String(initialProfile.bufferMinutes)
      : "30"
  );
  const [schedule, setSchedule] = useState<DayScheduleDraft[]>(() =>
    buildDaySchedule(initialProfile?.workingHours)
  );
  const [loading, setLoading] = useState(Boolean(providerId));
  const [loadError, setLoadError] = useState<string | null>(
    providerId ? null : "Provider account is unavailable."
  );
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  const applyProviderData = useCallback((provider: Provider) => {
    const profile = provider.providerProfile;
    if (!profile) return;
    setBufferMinutes(
      typeof profile.bufferMinutes === "number" ? String(profile.bufferMinutes) : "30"
    );
    setSchedule(buildDaySchedule(profile.workingHours));
  }, []);

  const loadPreferences = useCallback(async () => {
    if (!providerId) return;
    try {
      const details = await api.getProvider(providerId);
      applyProviderData(details);
      setLoadError(null);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : "Could not load your working hours and buffer."
      );
    } finally {
      setLoading(false);
    }
  }, [applyProviderData, providerId]);

  useEffect(() => {
    if (!providerId) return;
    let active = true;
    void api
      .getProvider(providerId)
      .then((details) => {
        if (!active) return;
        applyProviderData(details);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error.message : "Could not load your working hours and buffer."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [applyProviderData, providerId]);

  const toggleDay = (dayOfWeek: number) => {
    setSaveError(null);
    setSaveSuccess(null);
    setSchedule((current) =>
      current.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              isWorkingDay: !day.isWorkingDay,
              shifts:
                day.shifts.length > 0
                  ? day.shifts
                  : [{ id: makeShiftId(dayOfWeek, 0), startTime: "09:00", endTime: "18:00" }],
            }
          : day
      )
    );
  };

  const updateShiftField = (
    dayOfWeek: number,
    shiftId: string,
    field: "startTime" | "endTime",
    value: string
  ) => {
    setSaveError(null);
    setSaveSuccess(null);
    setSchedule((current) =>
      current.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              shifts: day.shifts.map((shift) =>
                shift.id === shiftId ? { ...shift, [field]: value } : shift
              ),
            }
          : day
      )
    );
  };

  const applyPresetToShift = (
    dayOfWeek: number,
    shiftId: string,
    startTime: string,
    endTime: string
  ) => {
    setSaveError(null);
    setSaveSuccess(null);
    setSchedule((current) =>
      current.map((day) =>
        day.dayOfWeek === dayOfWeek
          ? {
              ...day,
              shifts: day.shifts.map((shift) =>
                shift.id === shiftId ? { ...shift, startTime, endTime } : shift
              ),
            }
          : day
      )
    );
  };

  const addShift = (dayOfWeek: number) => {
    setSaveError(null);
    setSaveSuccess(null);
    setSchedule((current) =>
      current.map((day) => {
        if (day.dayOfWeek !== dayOfWeek) return day;
        const lastShift = day.shifts[day.shifts.length - 1];
        const suggestedStart =
          lastShift && END_TIME_RE.test(lastShift.endTime.trim()) && lastShift.endTime.trim() < "20:00"
            ? lastShift.endTime.trim() === "12:00"
              ? "13:00"
              : "18:00"
            : "18:00";
        const suggestedEnd = suggestedStart === "13:00" ? "17:00" : "21:00";
        return {
          ...day,
          isWorkingDay: true,
          shifts: [
            ...day.shifts,
            {
              id: makeShiftId(dayOfWeek, day.shifts.length),
              startTime: suggestedStart,
              endTime: suggestedEnd,
            },
          ],
        };
      })
    );
  };

  const removeShift = (dayOfWeek: number, shiftId: string) => {
    setSaveError(null);
    setSaveSuccess(null);
    setSchedule((current) =>
      current.map((day) => {
        if (day.dayOfWeek !== dayOfWeek) return day;
        const remaining = day.shifts.filter((shift) => shift.id !== shiftId);
        return {
          ...day,
          isWorkingDay: remaining.length > 0 ? day.isWorkingDay : false,
          shifts:
            remaining.length > 0
              ? remaining
              : [{ id: makeShiftId(dayOfWeek, 0), startTime: "09:00", endTime: "18:00" }],
        };
      })
    );
  };

  const handleSave = async () => {
    if (!providerId) {
      setSaveError("Provider account is unavailable.");
      return;
    }

    const parsedBuffer = Number(bufferMinutes.trim());
    if (
      bufferMinutes.trim() === "" ||
      !Number.isInteger(parsedBuffer) ||
      parsedBuffer < 0 ||
      parsedBuffer > 180
    ) {
      setSaveError("Buffer minutes must be a whole number from 0 to 180.");
      return;
    }

    const workingHoursPayload: {
      dayOfWeek: number;
      startTime: string;
      endTime: string;
      isWorkingDay: boolean;
    }[] = [];

    for (const day of schedule) {
      if (!day.isWorkingDay) continue;
      if (day.shifts.length === 0) {
        setSaveError(`Add at least one shift for ${day.label} or mark it as Day Off.`);
        return;
      }

      const normalizedShifts = day.shifts.map((shift) => ({
        startTime: shift.startTime.trim(),
        endTime: shift.endTime.trim(),
      }));

      for (const shift of normalizedShifts) {
        if (!START_TIME_RE.test(shift.startTime) || !END_TIME_RE.test(shift.endTime)) {
          setSaveError(
            `${day.label} must use 24-hour HH:mm times (e.g. 09:00 to 18:00, or 24:00 end).`
          );
          return;
        }
        if (toMinutes(shift.endTime) <= toMinutes(shift.startTime)) {
          setSaveError(`${day.label} shift end time must be later than start time.`);
          return;
        }
      }

      const sorted = [...normalizedShifts].sort(
        (a, b) => toMinutes(a.startTime) - toMinutes(b.startTime)
      );
      for (let index = 1; index < sorted.length; index += 1) {
        if (toMinutes(sorted[index].startTime) < toMinutes(sorted[index - 1].endTime)) {
          setSaveError(
            `${day.label} has overlapping shifts. Adjust shift times before saving.`
          );
          return;
        }
      }

      for (const shift of sorted) {
        workingHoursPayload.push({
          dayOfWeek: day.dayOfWeek,
          startTime: shift.startTime,
          endTime: shift.endTime,
          isWorkingDay: true,
        });
      }
    }

    try {
      setSaving(true);
      setSaveError(null);
      setSaveSuccess(null);
      const updatedProvider = await api.updateProviderPreferences(providerId, {
        bookingPreference: "MANUAL_APPROVAL",
        bufferMinutes: parsedBuffer,
        workingHours: workingHoursPayload,
      });
      applyProviderData(updatedProvider);
      setSaveSuccess("Working hours and buffer saved.");
      onSaved(updatedProvider);
    } catch (error) {
      setSaveError(
        error instanceof Error
          ? error.message
          : "Could not save your working hours and buffer."
      );
    } finally {
      setSaving(false);
    }
  };

  const activeDayCount = schedule.filter((day) => day.isWorkingDay).length;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton} accessibilityLabel="Go back">
          <BrandIcon icon={ArrowLeft} variant="inline" size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Working Hours &amp; Buffer</Text>
          <Text style={styles.headerSubtitle}>
            Manage weekly shifts and buffer minutes between bookings.
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <HzCard style={styles.statusCard}>
            <ActivityIndicator color={BRAND.navy} />
            <Text style={styles.statusText}>Loading your working hours and buffer...</Text>
          </HzCard>
        ) : null}

        {loadError ? (
          <HzCard style={styles.statusCard}>
            <Text style={styles.errorText}>{loadError}</Text>
            {providerId ? (
              <HzButton
                label="Retry"
                variant="secondary"
                style={{ height: 42 }}
                onPress={() => {
                  setLoading(true);
                  setLoadError(null);
                  void loadPreferences();
                }}
              />
            ) : null}
          </HzCard>
        ) : null}

        {/* Buffer Minutes */}
        <HzCard style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <BrandIcon icon={Clock} variant="badge" size={18} containerSize={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Buffer Gap Between Jobs</Text>
              <Text style={styles.sectionSubtitle}>
                Travel &amp; cleanup buffer added before and after each booking (minutes).
              </Text>
            </View>
          </View>

          <View style={styles.presetRow}>
            {BUFFER_PRESETS.map((preset) => {
              const selected = bufferMinutes.trim() === String(preset);
              return (
                <TouchableOpacity
                  key={preset}
                  onPress={() => {
                    setBufferMinutes(String(preset));
                    setSaveError(null);
                    setSaveSuccess(null);
                  }}
                  style={[styles.presetChip, selected && styles.presetChipActive]}
                >
                  <Text style={[styles.presetChipText, selected && styles.presetChipTextActive]}>
                    {preset}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.bufferInputRow}>
            <Text style={styles.bufferInputLabel}>Custom buffer (0–180 min)</Text>
            <TextInput
              style={styles.bufferInput}
              value={bufferMinutes}
              onChangeText={(value) => {
                setBufferMinutes(value.replace(/[^0-9]/g, ""));
                setSaveError(null);
                setSaveSuccess(null);
              }}
              keyboardType="number-pad"
              maxLength={3}
              placeholder="30"
              placeholderTextColor={BRAND.navy58}
            />
          </View>
        </HzCard>

        {/* Weekly Working Hours */}
        <HzCard style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <BrandIcon icon={Clock} variant="badge" size={18} containerSize={36} />
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Weekly Working Hours ({activeDayCount}/7 days)</Text>
              <Text style={styles.sectionSubtitle}>
                Use 24-hour HH:mm format (e.g. 09:00 to 18:00). Multiple non-overlapping shifts per day are supported.
              </Text>
            </View>
          </View>

          <View style={styles.daysList}>
            {schedule.map((day) => (
              <View key={day.dayOfWeek} style={styles.dayBlock}>
                <View style={styles.dayHeader}>
                  <Text style={styles.dayName}>{day.label}</Text>
                  <TouchableOpacity
                    onPress={() => toggleDay(day.dayOfWeek)}
                    style={[
                      styles.dayTogglePill,
                      day.isWorkingDay ? styles.dayToggleActive : styles.dayToggleOff,
                    ]}
                    accessibilityRole="switch"
                    accessibilityState={{ checked: day.isWorkingDay }}
                  >
                    <Text
                      style={[
                        styles.dayToggleText,
                        day.isWorkingDay ? styles.dayToggleTextActive : styles.dayToggleTextOff,
                      ]}
                    >
                      {day.isWorkingDay ? "Working" : "Day Off"}
                    </Text>
                  </TouchableOpacity>
                </View>

                {day.isWorkingDay ? (
                  <View style={styles.shiftsContainer}>
                    {day.shifts.map((shift, shiftIndex) => (
                      <View key={shift.id} style={styles.shiftBox}>
                        <View style={styles.shiftInputsRow}>
                          <View style={styles.timeField}>
                            <Text style={styles.timeFieldLabel}>Start</Text>
                            <TextInput
                              style={styles.timeInput}
                              value={shift.startTime}
                              onChangeText={(value) =>
                                updateShiftField(day.dayOfWeek, shift.id, "startTime", value)
                              }
                              placeholder="09:00"
                              placeholderTextColor={BRAND.navy58}
                              maxLength={5}
                              autoCapitalize="none"
                            />
                          </View>
                          <Text style={styles.timeSeparator}>to</Text>
                          <View style={styles.timeField}>
                            <Text style={styles.timeFieldLabel}>End</Text>
                            <TextInput
                              style={styles.timeInput}
                              value={shift.endTime}
                              onChangeText={(value) =>
                                updateShiftField(day.dayOfWeek, shift.id, "endTime", value)
                              }
                              placeholder="18:00"
                              placeholderTextColor={BRAND.navy58}
                              maxLength={5}
                              autoCapitalize="none"
                            />
                          </View>
                          {day.shifts.length > 1 ? (
                            <TouchableOpacity
                              onPress={() => removeShift(day.dayOfWeek, shift.id)}
                              style={styles.removeShiftBtn}
                              accessibilityLabel={`Remove shift ${shiftIndex + 1} on ${day.label}`}
                            >
                              <BrandIcon icon={Trash2} variant="inline" size={16} color={BRAND.navy} />
                            </TouchableOpacity>
                          ) : null}
                        </View>

                        <ScrollView
                          horizontal
                          showsHorizontalScrollIndicator={false}
                          contentContainerStyle={styles.shiftPresetRow}
                        >
                          {SHIFT_PRESETS.map((preset) => {
                            const isCurrent =
                              shift.startTime.trim() === preset.startTime &&
                              shift.endTime.trim() === preset.endTime;
                            return (
                              <TouchableOpacity
                                key={preset.label}
                                onPress={() =>
                                  applyPresetToShift(
                                    day.dayOfWeek,
                                    shift.id,
                                    preset.startTime,
                                    preset.endTime
                                  )
                                }
                                style={[
                                  styles.shiftPresetChip,
                                  isCurrent && styles.shiftPresetChipActive,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.shiftPresetText,
                                    isCurrent && styles.shiftPresetTextActive,
                                  ]}
                                >
                                  {preset.label}
                                </Text>
                              </TouchableOpacity>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ))}

                    <TouchableOpacity
                      onPress={() => addShift(day.dayOfWeek)}
                      style={styles.addShiftBtn}
                    >
                      <BrandIcon icon={Plus} variant="inline" size={14} color={BRAND.navy} />
                      <Text style={styles.addShiftText}>Add Shift</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))}
          </View>
        </HzCard>

        {saveError ? (
          <View style={styles.feedbackErrorBox}>
            <Text style={styles.feedbackErrorText}>{saveError}</Text>
          </View>
        ) : null}

        {saveSuccess ? (
          <View style={styles.feedbackSuccessBox}>
            <BrandIcon icon={CheckCircle2} variant="inline" size={16} color={BRAND.navy} />
            <Text style={styles.feedbackSuccessText}>{saveSuccess}</Text>
          </View>
        ) : null}

        <View style={{ height: 24 }} />
      </ScrollView>

      <View style={styles.ctaBar}>
        <HzButton
          label={saving ? "Saving..." : "Save Working Hours & Buffer"}
          disabled={saving || loading || !providerId}
          onPress={() => void handleSave()}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND.white },
  header: {
    height: 60,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 12,
  },
  backButton: { padding: 4 },
  headerTitle: { fontSize: 16, fontWeight: "700", color: BRAND.navy },
  headerSubtitle: { fontSize: 11, color: BRAND.navy58, marginTop: 1 },
  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 14 },
  statusCard: { alignItems: "center", gap: 10, padding: 16 },
  statusText: { fontSize: 12, color: BRAND.navy75, textAlign: "center" },
  errorText: { fontSize: 12, color: BRAND.navy, textAlign: "center" },
  sectionCard: { padding: 16, gap: 12 },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitle: { fontSize: 14, fontWeight: "700", color: BRAND.navy },
  sectionSubtitle: { fontSize: 12, color: BRAND.navy58, marginTop: 2, lineHeight: 16 },
  presetRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  presetChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
  },
  presetChipActive: { backgroundColor: BRAND.navy, borderColor: BRAND.navy },
  presetChipText: { fontSize: 12, fontWeight: "600", color: BRAND.navy },
  presetChipTextActive: { color: BRAND.white },
  bufferInputRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  bufferInputLabel: { fontSize: 12, fontWeight: "600", color: BRAND.navy75 },
  bufferInput: {
    width: 84,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  daysList: { gap: 12 },
  dayBlock: {
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 14,
    padding: 12,
    backgroundColor: BRAND.white,
    gap: 10,
  },
  dayHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dayName: { fontSize: 14, fontWeight: "700", color: BRAND.navy },
  dayTogglePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  dayToggleActive: { backgroundColor: BRAND.navy },
  dayToggleOff: { backgroundColor: BRAND.ice },
  dayToggleText: { fontSize: 11, fontWeight: "700" },
  dayToggleTextActive: { color: BRAND.white },
  dayToggleTextOff: { color: BRAND.navy },
  shiftsContainer: { gap: 10 },
  shiftBox: {
    backgroundColor: BRAND.ice35,
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  shiftInputsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  timeField: { flex: 1, gap: 4 },
  timeFieldLabel: { fontSize: 10, fontWeight: "600", color: BRAND.navy75 },
  timeInput: {
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
    paddingHorizontal: 10,
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  timeSeparator: { fontSize: 12, color: BRAND.navy58, paddingBottom: 10 },
  removeShiftBtn: {
    width: 36,
    height: 38,
    borderRadius: 10,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    alignItems: "center",
    justifyContent: "center",
  },
  shiftPresetRow: { gap: 6 },
  shiftPresetChip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  shiftPresetChipActive: { backgroundColor: BRAND.navy, borderColor: BRAND.navy },
  shiftPresetText: { fontSize: 10, fontWeight: "600", color: BRAND.navy75 },
  shiftPresetTextActive: { color: BRAND.white },
  addShiftBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: BRAND.ice,
  },
  addShiftText: { fontSize: 12, fontWeight: "700", color: BRAND.navy },
  feedbackErrorBox: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.navy,
    padding: 12,
  },
  feedbackErrorText: { fontSize: 12, fontWeight: "600", color: BRAND.navy, textAlign: "center" },
  feedbackSuccessBox: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND.ice50,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    padding: 12,
  },
  feedbackSuccessText: { fontSize: 12, fontWeight: "700", color: BRAND.navy },
  ctaBar: {
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: BRAND.white,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
});
