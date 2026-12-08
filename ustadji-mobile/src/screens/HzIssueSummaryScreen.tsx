import { BRAND } from "../theme/brand";
import React from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { ArrowLeft, Edit3, CheckCircle, ShieldAlert, Sparkles, ChevronRight, Mic } from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";

const TRADE_DISPLAY: Record<string, string> = {
  Plumber: "Plumbing & Pipe Work",
  HVAC: "AC Repairing & Cooling",
  Electrician: "Electrical & Wiring",
  Carpenter: "Carpentry & Woodwork",
  Painter: "Painting & Finishing",
  Cleaner: "Cleaning Services",
  Appliance: "Appliance Repair",
};

export const HzIssueSummaryScreen: React.FC<{
  onNavigate: (s: string) => void;
  selectedTrade?: string | null;
  onSelectTrade?: (trade: string | null) => void;
}> = ({ onNavigate, selectedTrade, onSelectTrade }) => {
  const effectiveTrade = selectedTrade || "HVAC";
  const categoryLabel = TRADE_DISPLAY[effectiveTrade] || effectiveTrade;
  return (
    <ScrollView style={styles.container}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => onNavigate("issue_capture")}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Yahan Hai Aapka Summary</Text>
          <Text style={styles.subtitle}>Here is what AI understood from your upload</Text>
        </View>
      </View>

      {/* SUMMARY CARD */}
      <HzCard style={styles.summaryCard}>
        <View style={styles.cardHeader}>
          <View style={styles.aiTag}>
            <Sparkles size={14} color={BRAND.navy} />
            <Text style={styles.aiTagText}>AI Structured Assessment</Text>
          </View>
          <TouchableOpacity onPress={() => onNavigate("issue_capture")}>
            <Edit3 size={18} color={BRAND.navy} />
          </TouchableOpacity>
        </View>

        {/* CATEGORY & URGENCY */}
        <View style={styles.metaRow}>
          <View>
            <Text style={styles.metaLabel}>Service Category</Text>
            <View style={styles.navyTag}>
              <Text style={styles.navyTagText}>{categoryLabel}</Text>
            </View>
          </View>

          <View>
            <Text style={styles.metaLabel}>Urgency</Text>
            <View style={styles.urgencyTag}>
              <Text style={styles.urgencyTagText}>HIGH (Today)</Text>
            </View>
          </View>
        </View>

        {/* ESTIMATED ISSUE */}
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Estimated Issue</Text>
          <Text style={styles.fieldVal}>
            AC cooling drop caused by possible refrigerant gas leak or weak outdoor compressor capacitor.
          </Text>
        </View>

        {/* SUGGESTED SCOPE */}
        <View style={styles.fieldBlock}>
          <Text style={styles.fieldLabel}>Suggested Scope of Work</Text>
          <View style={styles.bulletRow}>
            <CheckCircle size={14} color={BRAND.navy} />
            <Text style={styles.bulletText}>Pressure test & Gas top-up (R22/R410)</Text>
          </View>
          <View style={styles.bulletRow}>
            <CheckCircle size={14} color={BRAND.navy} />
            <Text style={styles.bulletText}>Compressor electrical capacitor check</Text>
          </View>
          <View style={styles.bulletRow}>
            <CheckCircle size={14} color={BRAND.navy} />
            <Text style={styles.bulletText}>Outdoor unit condenser cleaning</Text>
          </View>
        </View>

        {/* ESTIMATED COST */}
        <View style={styles.costBox}>
          <View>
            <Text style={styles.costLabel}>Estimated Cost Range</Text>
            <Text style={styles.costSub}>Labor + Parts inspection</Text>
          </View>
          <Text style={styles.costValue}>Rs. 1,500 - 2,500</Text>
        </View>
      </HzCard>

      {/* UPLOADED ATTACHMENT THUMBNAILS */}
      <Text style={styles.sectionTitle}>Uploaded Attachments</Text>
      <View style={styles.attachmentRow}>
        <Image
          source={{
            uri: "https://images.unsplash.com/photo-1584622650111-993a426fbf0a?w=300&auto=format&fit=crop&q=80",
          }}
          style={styles.attachThumb}
        />
        <View style={styles.voiceNotePill}>
          <BrandIcon icon={Mic} variant="inline" size={16} />
          <Text style={styles.voiceText}>Voice Note (0:14s)</Text>
        </View>
      </View>

      {/* ACTIONS */}
      <View style={styles.actionBlock}>
        <HzButton
          label="Confirm & Find Ustads"
          onPress={() => {
            onSelectTrade?.(effectiveTrade);
            onNavigate("provider_results");
          }}
        />

        <HzButton
          label="Edit Details"
          variant="secondary"
          onPress={() => onNavigate("issue_capture")}
        />
      </View>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  subtitle: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  summaryCard: {
    marginBottom: 20,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 14,
  },
  aiTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.ice35,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  aiTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: BRAND.navy,
  },
  metaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  metaLabel: {
    fontSize: 11,
    color: BRAND.navy58,
    marginBottom: 4,
  },
  navyTag: {
    backgroundColor: BRAND.navy,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  navyTagText: {
    color: BRAND.white,
    fontSize: 12,
    fontWeight: "600",
  },
  urgencyTag: {
    backgroundColor: BRAND.navy14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  urgencyTagText: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "700",
  },
  fieldBlock: {
    marginBottom: 14,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
    marginBottom: 4,
  },
  fieldVal: {
    fontSize: 13,
    color: BRAND.navy75,
    lineHeight: 18,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
  },
  bulletText: {
    fontSize: 12,
    color: BRAND.navy,
  },
  costBox: {
    backgroundColor: BRAND.white,
    borderRadius: 14,
    padding: 12,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  costLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy,
  },
  costSub: {
    fontSize: 10,
    color: BRAND.navy58,
  },
  costValue: {
    fontSize: 16,
    fontWeight: "800",
    color: BRAND.navy,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
    marginBottom: 10,
  },
  attachmentRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 24,
  },
  attachThumb: {
    width: 60,
    height: 60,
    borderRadius: 12,
  },
  voiceNotePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.white,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  voiceText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  actionBlock: {
    gap: 10,
  },
});
