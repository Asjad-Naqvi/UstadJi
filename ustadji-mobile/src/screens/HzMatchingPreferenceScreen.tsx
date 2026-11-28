import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from "react-native";
import {
  ArrowLeft,
  Star,
  MapPin,
  Banknote,
  Zap,
  Trophy,
  Clock,
  Check,
} from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";

const NAVY = "#161533";
const GREEN = "#4CAF84";
const BG = "#FAF8F5";
const BORDER = "#E8E3DB";
const MUTED = "#9B9B9B";

interface PrefOption {
  id: string;
  label: string;
  desc: string;
  Icon: React.FC<{ size: number; color: string }>;
}

const CUSTOMER_OPTIONS: PrefOption[] = [
  {
    id: "best-rated",
    label: "Best Rated",
    desc: "Providers with the highest customer ratings",
    Icon: Star,
  },
  {
    id: "closest",
    label: "Closest to Me",
    desc: "Providers serving my exact neighbourhood",
    Icon: MapPin,
  },
  {
    id: "best-value",
    label: "Best Value",
    desc: "High quality at a fair, affordable price",
    Icon: Banknote,
  },
  {
    id: "available-soonest",
    label: "Available Soonest",
    desc: "Providers who can come the fastest",
    Icon: Zap,
  },
  {
    id: "most-jobs",
    label: "Most Jobs Completed",
    desc: "Experienced providers with a proven track record",
    Icon: Trophy,
  },
];

const PROVIDER_OPTIONS: PrefOption[] = [
  {
    id: "near-me",
    label: "Jobs Near Me",
    desc: "Prioritise bookings in my area and nearby sectors",
    Icon: MapPin,
  },
  {
    id: "higher-paying",
    label: "Higher-Paying Jobs",
    desc: "Show me bookings with above-average earnings",
    Icon: Banknote,
  },
  {
    id: "fits-availability",
    label: "Jobs That Fit My Availability",
    desc: "Match bookings to my available time slots",
    Icon: Clock,
  },
  {
    id: "urgent",
    label: "Urgent / Immediate Jobs",
    desc: "I can respond quickly to same-day emergency requests",
    Icon: Zap,
  },
];

interface HzMatchingPreferenceScreenProps {
  role: "consumer" | "provider";
  onBack?: () => void;
  onContinue: (selected: string[]) => void;
}

export const HzMatchingPreferenceScreen: React.FC<HzMatchingPreferenceScreenProps> = ({
  role,
  onBack,
  onContinue,
}) => {
  const [selected, setSelected] = useState<string[]>([]);
  const isConsumer = role === "consumer";
  const options = isConsumer ? CUSTOMER_OPTIONS : PROVIDER_OPTIONS;
  const maxSelect = isConsumer ? 2 : options.length;

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((p) => p !== id);
      if (prev.length >= maxSelect) return prev;
      return [...prev, id];
    });
  };

  const ctaLabel =
    selected.length === 0
      ? "Skip for now"
      : isConsumer
      ? "Go to Ustaad G"
      : "Save Preferences";

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <ArrowLeft size={22} color="#1A1A1A" />
          </TouchableOpacity>
        ) : (
          <View style={{ width: 48 }} />
        )}
        <Text style={styles.headerTitle}>
          {isConsumer ? "Your Preferences" : "Job Preferences"}
        </Text>
        <View style={{ width: 48 }} />
      </View>

      {/* Progress bar */}
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: "100%" }]} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.heading}>
          {isConsumer
            ? "What matters most when choosing a provider?"
            : "What kind of jobs would you prefer?"}
        </Text>
        <Text style={styles.subheading}>
          {isConsumer
            ? "Choose up to 2 preferences so we can recommend providers that suit you."
            : "Choose the types of bookings you'd like us to prioritise for you."}
        </Text>

        <View style={styles.cardsList}>
          {options.map(({ id, label, desc, Icon }) => {
            const isSelected = selected.includes(id);
            const isDisabled = !isSelected && selected.length >= maxSelect;
            return (
              <TouchableOpacity
                key={id}
                activeOpacity={0.85}
                disabled={isDisabled}
                onPress={() => toggle(id)}
                style={[
                  styles.prefCard,
                  isSelected ? styles.prefCardSelected : styles.prefCardUnselected,
                  isDisabled && { opacity: 0.45 },
                ]}
              >
                <View
                  style={[
                    styles.iconSquare,
                    isSelected ? styles.iconSquareSelected : styles.iconSquareUnselected,
                  ]}
                >
                  <Icon size={20} color={isSelected ? "#FFFFFF" : NAVY} />
                </View>

                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.prefLabel,
                      isSelected && { color: "#FFFFFF" },
                    ]}
                  >
                    {label}
                  </Text>
                  <Text
                    style={[
                      styles.prefDesc,
                      isSelected && { color: "rgba(255,255,255,0.68)" },
                    ]}
                  >
                    {desc}
                  </Text>
                </View>

                {isSelected && (
                  <View style={styles.checkBadge}>
                    <Check size={14} color="#FFFFFF" />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Bottom CTA */}
      <View style={styles.ctaBar}>
        {isConsumer && (
          <View style={styles.counterRow}>
            <Text style={styles.counterText}>{selected.length}/2 selected</Text>
            {selected.length > 0 && (
              <TouchableOpacity onPress={() => setSelected([])}>
                <Text style={styles.clearText}>Clear</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
        <HzButton label={ctaLabel} onPress={() => onContinue(selected)} />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  backBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: "#1A1A1A",
  },
  progressTrack: { height: 3, backgroundColor: "#F0EDE8" },
  progressFill: { height: "100%", backgroundColor: NAVY, borderRadius: 2 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  heading: { fontSize: 22, fontWeight: "700", color: "#1A1A1A", lineHeight: 30 },
  subheading: { fontSize: 14, color: MUTED, marginTop: 6, lineHeight: 20, marginBottom: 22 },
  cardsList: { gap: 10 },
  prefCard: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  prefCardSelected: { backgroundColor: NAVY, borderColor: NAVY },
  prefCardUnselected: { backgroundColor: "#FFFFFF", borderColor: BORDER },
  iconSquare: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  iconSquareSelected: {
    backgroundColor: "rgba(255,255,255,0.15)",
    borderColor: "rgba(255,255,255,0.2)",
  },
  iconSquareUnselected: {
    backgroundColor: BG,
    borderColor: BORDER,
  },
  prefLabel: { fontSize: 15, fontWeight: "600", color: "#1A1A1A", lineHeight: 22 },
  prefDesc: { fontSize: 12, color: MUTED, lineHeight: 16, marginTop: 2 },
  checkBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: GREEN,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaBar: {
    paddingHorizontal: 20,
    paddingBottom: 24,
    paddingTop: 12,
    backgroundColor: "#FFFFFF",
    borderTopWidth: 1,
    borderTopColor: BORDER,
  },
  counterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  counterText: { fontSize: 13, color: MUTED },
  clearText: { fontSize: 13, fontWeight: "600", color: NAVY },
});
