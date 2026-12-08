import React from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
} from "react-native";
import {
  ArrowLeft,
  Search,
  Wrench,
  Zap,
  Wind,
  Sparkles,
  Hammer,
  Tv,
  Star,
  ShieldCheck,
  ChevronRight,
  Camera,
  Mic,
  Bot,
} from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzCard, HzButton } from "../components/HzPrimitives";
import { api, Provider, ProviderSummary } from "../services/api";

interface HomeScreenProps {
  user?: any;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onNavigate: (screen: string) => void;
  onSelectTrade?: (trade: string | null) => void;
  onViewProvider?: (provider: Provider) => void;
  onBack: () => void;
}

const CATEGORIES = [
  { id: "plumber", name: "Plumbing", trade: "Plumber", icon: Wrench },
  { id: "electrician", name: "Electrician", trade: "Electrician", icon: Zap },
  { id: "hvac", name: "AC Repair", trade: "HVAC", icon: Wind },
  { id: "cleaner", name: "Cleaning", trade: "Cleaner", icon: Sparkles },
  { id: "carpenter", name: "Carpentry", trade: "Carpenter", icon: Hammer },
  { id: "appliance", name: "Appliance", trade: "Appliance", icon: Tv },
];

export const HzHomeScreen: React.FC<HomeScreenProps> = ({
  user,
  searchQuery = "",
  onSearchChange,
  onNavigate,
  onSelectTrade,
  onViewProvider,
  onBack,
}) => {
  const [searchText, setSearchText] = React.useState(searchQuery);
  const [summary, setSummary] = React.useState<ProviderSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = React.useState(true);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);
  const [summaryRetryKey, setSummaryRetryKey] = React.useState(0);

  React.useEffect(() => {
    setSearchText(searchQuery);
  }, [searchQuery]);

  React.useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        setSummaryLoading(true);
        setSummaryError(null);
        const result = await api.getProviderSummary();
        if (!cancelled) setSummary(result);
      } catch (error) {
        if (!cancelled) {
          setSummaryError(error instanceof Error ? error.message : "Could not load providers");
        }
      } finally {
        if (!cancelled) setSummaryLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [summaryRetryKey]);

  const firstName = user?.fullName ? user.fullName.split(" ")[0] : "there";
  const sector = user?.customerProfile?.sector || user?.sector;
  const city = user?.customerProfile?.city || user?.city;
  const location = sector || city ? [sector, city].filter(Boolean).join(", ") : "Set your service location";
  const submitSearch = () => {
    onSearchChange?.(searchText.trim());
    onSelectTrade?.(null);
    onNavigate("explore");
  };
  const countForCategory = (categoryId: string) =>
    summary?.categories.find((category) => category.id === categoryId)?.count ?? 0;
  const featuredProviders = summary?.featuredProviders ?? [];

  return (
    <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>
      {/* HEADER WITH BACK BUTTON */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
        >
          <ArrowLeft size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingText}>Assalam-o-Alaikum, {firstName}! 👋</Text>
          <Text style={styles.locationText}>📍 {location}</Text>
        </View>
        <TouchableOpacity
          style={styles.aiBadge}
          onPress={() => onNavigate("ai_chat")}
        >
          <Bot size={20} color="#FFFFFF" />
          <Text style={styles.aiBadgeText}>AI Assistant</Text>
        </TouchableOpacity>
      </View>

      {/* AI ISSUE REPORT HERO BANNER */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => onNavigate("issue_capture")}
        style={styles.heroBanner}
      >
        <View style={styles.heroContent}>
          <View style={styles.heroHeader}>
            <Text style={styles.heroTag}>⚡ AI Multimodal Diagnosis</Text>
          </View>
          <Text style={styles.heroTitle}>Koi masla hai home services mein?</Text>
          <Text style={styles.heroSubtitle}>
            Photo, Video ya Voice note bhejen — UstadJi AI issue diagnose karke behtareen Ustad dhoond dega.
          </Text>

          <View style={styles.heroActions}>
            <View style={styles.mediaPill}>
              <Camera size={16} color={COLORS.navy} />
              <Text style={styles.mediaPillText}>Photo</Text>
            </View>
            <View style={styles.mediaPill}>
              <Mic size={16} color={COLORS.navy} />
              <Text style={styles.mediaPillText}>Voice</Text>
            </View>
            <View style={styles.heroCta}>
              <Text style={styles.heroCtaText}>Start Diagnosis</Text>
              <ChevronRight size={16} color="#FFFFFF" />
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* SEARCH BAR */}
      <View style={styles.searchBar}>
        <Search size={20} color={COLORS.textMuted} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
          placeholder={'Search "Plumber", "AC Service", "F-10"...'}
          placeholderTextColor={COLORS.textMuted}
          style={styles.searchInput}
          accessibilityLabel="Search service providers"
        />
        <TouchableOpacity onPress={submitSearch} accessibilityLabel="Submit provider search">
          <Search size={18} color={COLORS.navy} />
        </TouchableOpacity>
      </View>

      {/* CATEGORIES */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Service Categories</Text>
        <TouchableOpacity
          onPress={() => {
            onSelectTrade?.(null);
            onSearchChange?.("");
            onNavigate("explore");
          }}
        >
          <Text style={styles.seeAll}>See All</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.categoryGrid}>
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          return (
            <TouchableOpacity
              key={cat.id}
              style={styles.categoryCard}
              onPress={() => {
                onSelectTrade?.(cat.trade);
                onSearchChange?.("");
                onNavigate("explore");
              }}
              activeOpacity={0.8}
            >
              <View style={styles.iconCircle}>
                <Icon size={22} color={COLORS.navy} />
              </View>
              <Text style={styles.categoryName}>{cat.name}</Text>
              <Text style={styles.categoryCount}>
                {summaryLoading
                  ? "Loading…"
                  : summaryError
                    ? "Unavailable"
                    : `${countForCategory(cat.id)} available`}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {summaryError && (
        <HzCard style={styles.summaryState}>
          <Text style={styles.summaryStateText}>Could not load live provider counts.</Text>
          <HzButton
            label="Retry"
            variant="secondary"
            onPress={() => setSummaryRetryKey((key) => key + 1)}
          />
        </HzCard>
      )}

      {/* FEATURED USTADS */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Top Rated Ustads</Text>
        <TouchableOpacity
          onPress={() => {
            onSelectTrade?.(null);
            onNavigate("explore");
          }}
        >
          <Text style={styles.seeAll}>View All</Text>
        </TouchableOpacity>
      </View>

      {summaryLoading ? (
        <HzCard style={styles.summaryState}>
          <ActivityIndicator color={COLORS.navy} />
          <Text style={styles.summaryStateText}>Loading featured providers…</Text>
        </HzCard>
      ) : summaryError ? (
        <HzCard style={styles.summaryState}>
          <Text style={styles.summaryStateText}>Featured providers are temporarily unavailable.</Text>
        </HzCard>
      ) : featuredProviders.length === 0 ? (
        <HzCard style={styles.summaryState}>
          <Text style={styles.summaryStateText}>No featured providers are available right now.</Text>
        </HzCard>
      ) : featuredProviders.map((ustad) => (
        <HzCard
          key={ustad.id}
          style={styles.ustadCard}
          onPress={() => onViewProvider?.(ustad)}
        >
          <View style={styles.ustadRow}>
            <View style={styles.ustadAvatar}>
              <Text style={styles.ustadInitial}>{ustad.fullName.charAt(0).toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                <Text style={styles.ustadName}>{ustad.fullName}</Text>
                {ustad.providerProfile?.isVerified && <ShieldCheck size={16} color={COLORS.green} />}
              </View>
              <Text style={styles.ustadTrade}>
                {ustad.providerProfile?.trade} • {ustad.providerProfile?.sectorsCovered}
              </Text>

              <View style={styles.ratingRow}>
                <Star size={14} color={COLORS.gold} fill={COLORS.gold} />
                <Text style={styles.ratingText}>
                  {ustad.reviewSummary?.averageRating?.toFixed(1) ?? "New"}
                </Text>
                <Text style={styles.reviewsText}>
                  ({ustad.reviewSummary?.reviewCount ?? 0} reviews)
                </Text>
              </View>
            </View>

            <View style={{ alignItems: "flex-end" }}>
              <Text style={styles.ustadPrice}>PKR {ustad.providerProfile?.hourlyRate}/hr</Text>
              <TouchableOpacity
                style={styles.bookButton}
                onPress={() => onNavigate("ai_chat")}
              >
                <Text style={styles.bookButtonText}>Book</Text>
              </TouchableOpacity>
            </View>
          </View>
        </HzCard>
      ))}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    gap: 8,
  },
  backBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  greetingText: {
    fontSize: 18,
    fontWeight: "700",
    color: COLORS.navy,
  },
  locationText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  aiBadgeText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
  heroBanner: {
    backgroundColor: COLORS.navy,
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
    elevation: 4,
  },
  heroContent: {
    gap: 8,
  },
  heroHeader: {
    flexDirection: "row",
  },
  heroTag: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.green,
    backgroundColor: "rgba(76, 175, 132, 0.15)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#FFFFFF",
    lineHeight: 24,
  },
  heroSubtitle: {
    fontSize: 12,
    color: "#D1D5DB",
    lineHeight: 18,
  },
  heroActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  mediaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  mediaPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.navy,
  },
  heroCta: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.green,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  heroCtaText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: "#E8E3DB",
    marginBottom: 20,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    fontSize: 13,
    color: COLORS.navy,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.navy,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: "600",
    color: COLORS.navy,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
  },
  categoryCard: {
    width: "31%",
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  categoryName: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.navy,
  },
  categoryCount: {
    fontSize: 10,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  summaryState: {
    marginBottom: 12,
    alignItems: "center",
    gap: 8,
  },
  summaryStateText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: "center",
  },
  ustadCard: {
    marginBottom: 12,
  },
  ustadRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ustadAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.bg,
    alignItems: "center",
    justifyContent: "center",
  },
  ustadInitial: {
    color: COLORS.navy,
    fontSize: 20,
    fontWeight: "700",
  },
  ustadName: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.navy,
  },
  ustadTrade: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  ratingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  ratingText: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.navy,
  },
  reviewsText: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  ustadPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
    marginBottom: 6,
  },
  bookButton: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
  },
  bookButtonText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "600",
  },
});
