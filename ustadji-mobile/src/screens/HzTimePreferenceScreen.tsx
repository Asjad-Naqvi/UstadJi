import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { ArrowLeft, Sunrise, Sun, Moon, Clock3, CheckCircle2, Circle } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { BRAND } from "../theme/brand";
import { api } from "../services/api";

type CustomerTimeSlot = "morning" | "afternoon" | "evening";

const CUSTOMER_SLOTS: {
  id: CustomerTimeSlot | null;
  Icon: LucideIcon;
  label: string;
  range: string;
}[] = [
  { id: "morning", Icon: Sunrise, label: "Morning", range: "7am - 12pm" },
  { id: "afternoon", Icon: Sun, label: "Afternoon", range: "12pm - 5pm" },
  { id: "evening", Icon: Moon, label: "Evening", range: "5pm - 9pm" },
  { id: null, Icon: Clock3, label: "Any time", range: "No preferred time" },
];

const PROVIDER_DAYS: { label: string; dayOfWeek: number }[] = [
  { label: "Mon", dayOfWeek: 1 },
  { label: "Tue", dayOfWeek: 2 },
  { label: "Wed", dayOfWeek: 3 },
  { label: "Thu", dayOfWeek: 4 },
  { label: "Fri", dayOfWeek: 5 },
  { label: "Sat", dayOfWeek: 6 },
  { label: "Sun", dayOfWeek: 0 },
];

const PROVIDER_SLOTS = [
  { id: "morning", label: "Morning (6am-12pm)", startTime: "06:00", endTime: "12:00" },
  { id: "afternoon", label: "Afternoon (12pm-5pm)", startTime: "12:00", endTime: "17:00" },
  { id: "evening", label: "Evening (5pm-9pm)", startTime: "17:00", endTime: "21:00" },
  { id: "night", label: "Night (9pm-12am)", startTime: "21:00", endTime: "24:00" },
];

interface HzTimePreferenceScreenProps {
  role: "consumer" | "provider";
  user?: any;
  onBack?: () => void;
  onContinue: (timePrefs: any) => void;
}

export const HzTimePreferenceScreen: React.FC<HzTimePreferenceScreenProps> = ({
  role,
  user,
  onBack,
  onContinue,
}) => {
  const [customerSlot, setCustomerSlot] = useState<CustomerTimeSlot | null>(
    user?.customerProfile?.preferredTime ?? null
  );
  const [selectedDays, setSelectedDays] = useState<number[]>([1, 2, 3, 4, 5, 6]);
  const [selectedSlots, setSelectedSlots] = useState<string[]>(["morning", "afternoon"]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const toggleDay = (day: number) => {
    setSaveError(null);
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const toggleSlot = (slotId: string) => {
    setSaveError(null);
    setSelectedSlots((prev) =>
      prev.includes(slotId) ? prev.filter((s) => s !== slotId) : [...prev, slotId]
    );
  };

  const handleContinue = async () => {
    if (role === "consumer") {
      onContinue({ preferredTime: customerSlot });
      return;
    }

    setSaveError(null);
    if (!user?.id) {
      setSaveError("Your provider account is not available. Please sign in again before continuing.");
      return;
    }

    const activeSlots = PROVIDER_SLOTS.filter((slot) => selectedSlots.includes(slot.id));
    const workingHours = PROVIDER_DAYS.flatMap(({ dayOfWeek }) =>
      selectedDays.includes(dayOfWeek)
        ? activeSlots.map((slot) => ({
            dayOfWeek,
            startTime: slot.startTime,
            endTime: slot.endTime,
            isWorkingDay: true,
          }))
        : []
    );

    try {
      setSaving(true);
      await api.updateProviderPreferences(user.id, { workingHours });
    } catch (error) {
      setSaveError(
        error instanceof Error ? error.message : "Could not save your working hours. Please retry."
      );
      return;
    } finally {
      setSaving(false);
    }

    onContinue({ workingHours, selectedDays, selectedSlots });
  };

  const canContinueProvider = selectedDays.length > 0 && selectedSlots.length > 0;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <ArrowLeft size={22} color={BRAND.navy} />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 48 }} />
        )}
        <Text style={styles.headerTitle}>
          {role === "consumer" ? "Profile Setup" : "Working Hours"}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      {/* Progress bar */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: "50%" }]} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {role === "consumer" ? (
          <>
            <Text style={styles.heading}>When do you usually need services?</Text>
            <Text style={styles.subheading}>
              This helps us suggest available providers.
            </Text>

            <View style={styles.cardsList}>
              {CUSTOMER_SLOTS.map(({ id, Icon, label, range }) => {
                const isSelected = customerSlot === id;
                return (
                  <TouchableOpacity
                    key={id || "any"}
                    activeOpacity={0.85}
                    onPress={() => setCustomerSlot(id)}
                    style={[
                      styles.timeCard,
                      isSelected ? styles.timeCardSelected : styles.timeCardUnselected,
                    ]}
                  >
                    <BrandIcon icon={Icon} variant="inline" size={24} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.timeLabel}>{label}</Text>
                      <Text style={styles.timeRange}>{range}</Text>
                    </View>
                    {isSelected ? (
                      <CheckCircle2 size={22} color={BRAND.navy} />
                    ) : (
                      <Circle size={22} color={BRAND.navy14} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.noteText}>
              You can change this anytime from your profile.
            </Text>
          </>
        ) : (
          <>
            <Text style={styles.heading}>Preferred Working Hours</Text>
            <Text style={styles.subheading}>
              Kaunse din aur waqt aap available rehte hain?
            </Text>

            {/* Available Days */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Available Days</Text>
              <View style={styles.chipWrap}>
                {PROVIDER_DAYS.map(({ label, dayOfWeek }) => {
                  const isSelected = selectedDays.includes(dayOfWeek);
                  return (
                    <TouchableOpacity
                      key={dayOfWeek}
                      onPress={() => toggleDay(dayOfWeek)}
                      style={[
                        styles.chip,
                        isSelected ? styles.chipActive : styles.chipInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          isSelected ? styles.chipTextActive : styles.chipTextInactive,
                        ]}
                      >
                        {label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            {/* Preferred Time Slots */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionTitle}>Preferred Time Slots</Text>
              <View style={{ gap: 8 }}>
                {PROVIDER_SLOTS.map((slot) => {
                  const isSelected = selectedSlots.includes(slot.id);
                  return (
                    <TouchableOpacity
                      key={slot.id}
                      onPress={() => toggleSlot(slot.id)}
                      style={[
                        styles.slotChip,
                        isSelected ? styles.chipActive : styles.chipInactive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          isSelected ? styles.chipTextActive : styles.chipTextInactive,
                        ]}
                      >
                        {slot.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </>
        )}
        {saveError ? (
          <View style={styles.saveError}>
            <Text style={styles.saveErrorText}>{saveError}</Text>
          </View>
        ) : null}
      </ScrollView>

      {/* Bottom CTA */}
      <View style={styles.ctaBar}>
        {role === "provider" && (
          <Text
            style={[
              styles.summaryText,
              { color: canContinueProvider ? BRAND.navy : BRAND.navy58 },
            ]}
          >
            {canContinueProvider
              ? `${selectedDays.length} day${selectedDays.length !== 1 ? "s" : ""} · ${selectedSlots.length} time slot${selectedSlots.length !== 1 ? "s" : ""} selected`
              : "Select at least one day and one time slot"}
          </Text>
        )}
        <HzButton
          label={saving ? "Saving..." : "Continue"}
          onPress={handleContinue}
          disabled={saving || (role === "provider" && !canContinueProvider)}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BRAND.white },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
  },
  backBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: BRAND.navy,
  },
  progressTrack: { height: 3, backgroundColor: BRAND.navy14 },
  progressFill: { height: "100%", backgroundColor: BRAND.navy, borderRadius: 2 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  heading: { fontSize: 22, fontWeight: "700", color: BRAND.navy, lineHeight: 28 },
  subheading: { fontSize: 14, color: BRAND.navy75, marginTop: 4, lineHeight: 20, marginBottom: 20 },
  cardsList: { gap: 12 },
  timeCard: {
    height: 68,
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: 1,
  },
  timeCardSelected: {
    backgroundColor: BRAND.ice,
    borderColor: BRAND.navy,
  },
  timeCardUnselected: {
    backgroundColor: BRAND.white,
    borderColor: BRAND.navy14,
  },
  timeLabel: { fontSize: 15, fontWeight: "600", color: BRAND.navy },
  timeRange: { fontSize: 12, color: BRAND.navy58, marginTop: 2 },
  noteText: { fontSize: 12, color: BRAND.navy58, textAlign: "center", marginTop: 16 },
  sectionCard: {
    backgroundColor: BRAND.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    padding: 16,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 13, fontWeight: "600", color: BRAND.navy, marginBottom: 12 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 17,
    borderWidth: 1.5,
  },
  slotChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  chipActive: { backgroundColor: BRAND.navy, borderColor: BRAND.navy },
  chipInactive: { backgroundColor: BRAND.white, borderColor: BRAND.navy14 },
  chipText: { fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: BRAND.white },
  chipTextInactive: { color: BRAND.navy },
  summaryText: { fontSize: 12, fontWeight: "500", textAlign: "center", marginBottom: 10 },
  saveError: {
    backgroundColor: BRAND.ice50,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  saveErrorText: { color: BRAND.navy, fontSize: 13, lineHeight: 18 },
  ctaBar: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    paddingTop: 12,
    backgroundColor: BRAND.white,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
});
