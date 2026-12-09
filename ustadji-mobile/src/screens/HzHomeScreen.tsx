import { BRAND } from "../theme/brand";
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
  MapPin,
  Heart,
} from "lucide-react-native";
import { HzCard, HzButton } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { ProviderAvatar } from "../components/ProviderAvatar";
import { api, Provider, ProviderSummary } from "../services/api";

interface HomeScreenProps {
  user?: any;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onNavigate: (screen: string) => void;
  onSelectTrade?: (trade: string | null) => void;
  onViewProvider?: (provider: Provider) => void;
  onBookProvider: (provider: Provider) => void;
  favoriteProviderIds?: string[];
  favoriteMutatingIds?: string[];
  favoriteError?: string | null;
  onToggleFavorite?: (providerId: string) => void;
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
  onBookProvider,
  favoriteProviderIds = [],
  favoriteMutatingIds = [],
  favoriteError = null,
  onToggleFavorite,
  onBack,
}) => {
  const [searchText, setSearchText] = React.useState(searchQuery);
  const [prevSearchQuery, setPrevSearchQuery] = React.useState(searchQuery);
  const [summary, setSummary] = React.useState<ProviderSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = React.useState(true);
  const [summaryError, setSummaryError] = React.useState<string | null>(null);
  const [summaryRetryKey, setSummaryRetryKey] = React.useState(0);

  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    setSearchText(searchQuery);
  }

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
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.greetingText}>Assalam-o-Alaikum, {firstName}!</Text>
          <View style={styles.locationRow}>
            <BrandIcon icon={MapPin} variant="inline" size={14} color={BRAND.navy75} />
            <Text style={styles.locationText}>{location}</Text>
          </View>
        </View>
        <TouchableOpacity
          style={styles.aiBadge}
          onPress={() => onNavigate("ai_chat")}
        >
          <BrandIcon icon={Bot} variant="inline" size={20} color={BRAND.white} />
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
            <View style={styles.heroTag}>
              <BrandIcon icon={Zap} variant="inline" size={14} />
              <Text style={styles.heroTagText}>AI Multimodal Diagnosis</Text>
            </View>
          </View>
          <Text style={styles.heroTitle}>Koi masla hai home services mein?</Text>
          <Text style={styles.heroSubtitle}>
            Photo, Video ya Voice note bhejen — Ustaad G issue diagnose karke behtareen Ustad dhoond dega.
          </Text>

          <View style={styles.heroActions}>
            <View style={styles.mediaPill}>
              <Camera size={16} color={BRAND.navy} />
              <Text style={styles.mediaPillText}>Photo</Text>
            </View>
            <View style={styles.mediaPill}>
              <Mic size={16} color={BRAND.navy} />
              <Text style={styles.mediaPillText}>Voice</Text>
            </View>
            <View style={styles.heroCta}>
              <Text style={styles.heroCtaText}>Start Diagnosis</Text>
              <ChevronRight size={16} color={BRAND.navy} />
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* SEARCH BAR */}
      <View style={styles.searchBar}>
        <Search size={20} color={BRAND.navy58} />
        <TextInput
          value={searchText}
          onChangeText={setSearchText}
          onSubmitEditing={submitSearch}
          returnKeyType="search"
          placeholder={'Search "Plumber", "AC Service", "F-10"...'}
          placeholderTextColor={BRAND.navy58}
          style={styles.searchInput}
          accessibilityLabel="Search service providers"
        />
        <TouchableOpacity onPress={submitSearch} accessibilityLabel="Submit provider search">
          <Search size={18} color={BRAND.navy} />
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
              <BrandIcon icon={Icon} variant="badge" size={22} />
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
      {favoriteError ? <Text style={styles.favoriteError}>{favoriteError}</Text> : null}

      {summaryLoading ? (
        <HzCard style={styles.summaryState}>
          <ActivityIndicator color={BRAND.navy} />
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
        >
          <View style={styles.ustadRow}>
            <TouchableOpacity
              style={styles.ustadDetails}
              onPress={() => onViewProvider?.(ustad)}
              accessibilityRole="button"
              accessibilityLabel={`View ${ustad.fullName}'s profile`}
            >
              <ProviderAvatar
                name={ustad.fullName}
                avatarUrl={ustad.providerProfile?.avatarUrl}
                size={48}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Text style={styles.ustadName}>{ustad.fullName}</Text>
                  {ustad.providerProfile?.isVerified && <BrandIcon icon={ShieldCheck} variant="inline" size={16} />}
                </View>
                <Text style={styles.ustadTrade}>
                  {ustad.providerProfile?.trade} • {ustad.providerProfile?.sectorsCovered}
                </Text>

                <View style={styles.ratingRow}>
                  <BrandIcon icon={Star} variant="inline" size={14} />
                  <Text style={styles.ratingText}>
                    {ustad.reviewSummary?.averageRating?.toFixed(1) ?? "New"}
                  </Text>
                  <Text style={styles.reviewsText}>
                    ({ustad.reviewSummary?.reviewCount ?? 0} reviews)
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.ustadActions}>
              <Text style={styles.ustadPrice}>PKR {ustad.providerProfile?.hourlyRate}/hr</Text>
              <TouchableOpacity
                style={styles.bookButton}
                onPress={() => onBookProvider(ustad)}
              >
                <Text style={styles.bookButtonText}>Book</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onToggleFavorite?.(ustad.id)}
                disabled={favoriteMutatingIds.includes(ustad.id)}
                accessibilityRole="button"
                accessibilityLabel={
                  favoriteProviderIds.includes(ustad.id)
                    ? `Remove ${ustad.fullName} from favorites`
                    : `Save ${ustad.fullName} to favorites`
                }
                style={styles.favoriteButton}
              >
                <Heart
                  size={20}
                  color={BRAND.navy}
                  fill={favoriteProviderIds.includes(ustad.id) ? BRAND.navy : "transparent"}
                />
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
    backgroundColor: BRAND.white,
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
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  greetingText: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  locationText: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
  },
  aiBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: BRAND.navy,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  aiBadgeText: {
    color: BRAND.white,
    fontSize: 12,
    fontWeight: "600",
  },
  heroBanner: {
    backgroundColor: BRAND.navy,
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
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: BRAND.ice,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  heroTagText: {
    fontSize: 11,
    fontWeight: "600",
    color: BRAND.navy,
  },
  heroTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.white,
    lineHeight: 24,
  },
  heroSubtitle: {
    fontSize: 12,
    color: BRAND.white75,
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
    backgroundColor: BRAND.white,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
  },
  mediaPillText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  heroCta: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND.ice,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  heroCtaText: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "700",
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    marginBottom: 20,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 0,
    fontSize: 13,
    color: BRAND.navy,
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
    color: BRAND.navy,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 20,
  },
  categoryCard: {
    width: "30%",
    backgroundColor: BRAND.white,
    borderRadius: 16,
    padding: 12,
    alignItems: "center",
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginBottom: 6,
  },
  categoryName: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
    flexShrink: 1,
    textAlign: "center",
  },
  categoryCount: {
    fontSize: 10,
    color: BRAND.navy75,
    marginTop: 2,
  },
  summaryState: {
    marginBottom: 12,
    alignItems: "center",
    gap: 8,
  },
  summaryStateText: {
    fontSize: 12,
    color: BRAND.navy75,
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
  ustadDetails: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  ustadActions: { alignItems: "flex-end", gap: 6 },
  favoriteError: {
    color: BRAND.navy,
    backgroundColor: BRAND.ice,
    padding: 8,
    borderRadius: 10,
    fontSize: 12,
    marginBottom: 8,
  },
  favoriteButton: {
    minWidth: 40,
    minHeight: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  ustadName: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
    flexShrink: 1,
    minWidth: 0,
  },
  ustadTrade: {
    fontSize: 12,
    color: BRAND.navy75,
    marginTop: 2,
    flexShrink: 1,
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
    color: BRAND.navy,
  },
  reviewsText: {
    fontSize: 11,
    color: BRAND.navy75,
  },
  ustadPrice: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
    marginBottom: 6,
  },
  bookButton: {
    backgroundColor: BRAND.navy,
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 14,
  },
  bookButtonText: {
    color: BRAND.white,
    fontSize: 12,
    fontWeight: "600",
  },
});
