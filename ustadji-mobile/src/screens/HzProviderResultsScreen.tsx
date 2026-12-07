import React, { useMemo, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Image,
  ActivityIndicator,
} from "react-native";
import { ArrowLeft, ArrowUpDown, Star, ShieldCheck, MapPin, Zap, Clock, Info, User } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton, HzCard } from "../components/HzPrimitives";

import { api, BookingAlternativeProvider } from "../services/api";

interface HzProviderResultsScreenProps {
  currentUser?: any;
  selectedTrade?: string | null;
  navigationParams?: { bookingId: string; excludeProviderId: string };
  onBack: () => void;
  onViewProfile: (provider: any) => void;
  onBookProvider: (provider: any) => void;
  onSelectAlternativeProvider: (provider: any, bookingId: string) => void;
  onReadReviews: (provider: any) => void;
}

type RefinementFilter = "All Matching" | "Top Rated";
type SortOption = "best-match" | "top-rated" | "lowest-rate" | "most-reviews";

const SORT_OPTIONS: { id: SortOption; label: string }[] = [
  { id: "best-match", label: "Best Match" },
  { id: "top-rated", label: "Top Rated" },
  { id: "lowest-rate", label: "Lowest Rate" },
  { id: "most-reviews", label: "Most Reviews" },
];

const TRADE_LABELS: Record<string, string> = {
  Plumber: "Plumber",
  HVAC: "AC & HVAC",
  Electrician: "Electrician",
  Carpenter: "Carpenter",
  Painter: "Painter",
  Cleaner: "Cleaner",
  Appliance: "Appliance Repair",
};

const DEFAULT_AVATARS: Record<string, string> = {
  "tariq@ustadji.pk": "https://images.unsplash.com/photo-1540569014015-19a7be504e3a?w=150&auto=format&fit=crop&q=80",
  "rashid@ustadji.pk": "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80",
  "bilal@ustadji.pk": "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80",
  "aslam@ustadji.pk": "https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80",
  "noman@ustadji.pk": "https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80",
};

export const HzProviderResultsScreen: React.FC<HzProviderResultsScreenProps> = ({
  currentUser,
  selectedTrade,
  navigationParams,
  onBack,
  onViewProfile,
  onBookProvider,
  onSelectAlternativeProvider,
  onReadReviews,
}) => {
  const [activeFilter, setActiveFilter] = useState<RefinementFilter>("All Matching");
  const [sortBy, setSortBy] = useState<SortOption>("best-match");
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [providers, setProviders] = useState<any[]>([]);
  const [sectorFallback, setSectorFallback] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  const userSector = currentUser?.customerProfile?.sector || currentUser?.sector;
  const bookingId = navigationParams?.bookingId;
  const isAlternativeFlow = Boolean(bookingId);

  React.useEffect(() => {
    if (bookingId) return;
    let cancelled = false;

    void (async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const preferredTime = currentUser?.preferredTime;
        const userPrefs: string[] = Array.isArray(currentUser?.matchingPreferences)
          ? currentUser.matchingPreferences
          : [];

        const prefs =
          activeFilter === "Top Rated"
            ? Array.from(new Set(["best-rated", ...userPrefs])).slice(0, 2)
            : userPrefs;

        const data = await api.getProviders({
          trade: selectedTrade || undefined,
          sector: userSector,
          preferredTime,
          prefs,
        });

        if (cancelled) return;

        if (Array.isArray(data) && data.length > 0) {
          setSectorFallback(Boolean(data[0]?.matching?.sectorFallback));
          const formatted = data.map((p) => ({
            id: p.id,
            name: p.fullName,
            trade: p.providerProfile?.trade || "Service Professional",
            rating:
              p.reviewSummary?.reviewCount > 0
                ? p.reviewSummary.averageRating
                : null,
            bayesianRating: p.matching?.breakdown?.rating ?? 0,
            reviews: p.reviewSummary?.reviewCount ?? p.providerProfile?.reviewCount ?? 0,
            rate: p.providerProfile?.hourlyRate || 800,
            sector: p.providerProfile?.sectorsCovered || "Islamabad",
            experience: `${p.providerProfile?.experienceYears || 8} yrs exp`,
            preference: p.providerProfile?.bookingPreference || "MANUAL_APPROVAL",
            matchPercent: p.matching?.matchPercent,
            matchScore: p.matching?.matchScore ?? 0,
            avatar: DEFAULT_AVATARS[p.email || ""] || "https://images.unsplash.com/photo-1540569014015-19a7be504e3a?w=150&auto=format&fit=crop&q=80",
            verified: p.providerProfile?.isVerified === true,
          }));
          setProviders(formatted);
        } else {
          setProviders([]);
          setSectorFallback(false);
        }
      } catch (e) {
        if (!cancelled) {
          setLoadError(e instanceof Error ? e.message : "Could not load providers");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [activeFilter, bookingId, selectedTrade, currentUser, userSector, retryKey]);

  React.useEffect(() => {
    if (!bookingId) return;
    let cancelled = false;

    void (async () => {
      try {
        setLoading(true);
        setLoadError(null);
        setProviders([]);
        setSectorFallback(false);
        const result = await api.getBookingAlternatives(bookingId);
        if (cancelled) return;
        if (!Array.isArray(result.providers)) {
          throw new Error("Alternative provider results were unavailable.");
        }
        const formatted = result.providers.map((provider: BookingAlternativeProvider) => ({
          id: provider.id,
          name: provider.fullName,
          trade: provider.providerProfile?.trade,
          experienceYears: provider.providerProfile?.experienceYears,
          rating: provider.providerProfile?.rating,
          reviews: provider.providerProfile?.reviewCount,
          rate: provider.providerProfile?.hourlyRate,
          isAvailable: provider.providerProfile?.isAvailable,
          availableForRequestedSlot: provider.availableForRequestedSlot,
          matching: provider.matching,
          rawProvider: provider,
        }));
        setProviders(formatted);
      } catch (error) {
        if (!cancelled) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load alternative providers"
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [bookingId, retryKey]);

  const retry = () => {
    setLoadError(null);
    setLoading(true);
    setRetryKey((value) => value + 1);
  };

  const displayedProviders = useMemo(() => {
    const list = providers.filter(
      (provider) => provider.id !== navigationParams?.excludeProviderId
    );
    if (isAlternativeFlow) return list;
    if (sortBy === "top-rated") {
      list.sort(
        (a, b) =>
          b.bayesianRating - a.bayesianRating ||
          (b.rating ?? 0) - (a.rating ?? 0) ||
          b.reviews - a.reviews
      );
    } else if (sortBy === "lowest-rate") {
      list.sort((a, b) => (a.rate - b.rate) || (b.matchScore - a.matchScore));
    } else if (sortBy === "most-reviews") {
      list.sort((a, b) => (b.reviews - a.reviews) || (b.matchScore - a.matchScore));
    }
    return list;
  }, [isAlternativeFlow, navigationParams?.excludeProviderId, providers, sortBy]);

  const filters: RefinementFilter[] = ["All Matching", "Top Rated"];
  const activeSortLabel = SORT_OPTIONS.find((s) => s.id === sortBy)?.label || "Best Match";
  const tradeLabel = selectedTrade ? TRADE_LABELS[selectedTrade] || selectedTrade : null;

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>
            {isAlternativeFlow ? "Alternative Ustads" : "Matched Ustads"}
          </Text>
          <Text style={styles.headerSubtitle}>
            {isAlternativeFlow
              ? tradeLabel || "For your booking"
              : tradeLabel
              ? `${tradeLabel} • ${userSector || "Islamabad"}`
              : `All verified trades • ${userSector || "Islamabad"}`}
          </Text>
        </View>
        {tradeLabel && (
          <View style={styles.tradeContextPill}>
            <Text style={styles.tradeContextText}>{tradeLabel}</Text>
          </View>
        )}
      </View>

      {/* Refinement Chips & Sort Control */}
      {!isAlternativeFlow && (
        <View style={styles.filterRow}>
          <View style={styles.controlsHeaderRow}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {filters.map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
                  onPress={() => setActiveFilter(f)}
                >
                  <Text style={[styles.filterText, activeFilter === f && styles.filterTextActive]}>
                    {f}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={[styles.sortTrigger, sortMenuOpen && styles.sortTriggerActive]}
              onPress={() => setSortMenuOpen((prev) => !prev)}
            >
              <ArrowUpDown size={13} color={sortMenuOpen ? "#FFFFFF" : COLORS.navy} />
              <Text style={[styles.sortTriggerText, sortMenuOpen && { color: "#FFFFFF" }]}>
                {activeSortLabel}
              </Text>
            </TouchableOpacity>
          </View>

          {sortMenuOpen && (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.sortOptionsRow}
            >
              {SORT_OPTIONS.map((opt) => {
                const isSelected = sortBy === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[styles.sortChip, isSelected && styles.sortChipActive]}
                    onPress={() => {
                      setSortBy(opt.id);
                      setSortMenuOpen(false);
                    }}
                  >
                    <Text style={[styles.sortChipText, isSelected && styles.sortChipTextActive]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      )}

      {/* Provider List */}
      <ScrollView style={styles.list} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Ranking explanation banner */}
        <View style={styles.rankingBanner}>
          <Info size={16} color={COLORS.navy} />
          <Text style={styles.rankingText}>
            {sectorFallback
              ? "No providers found in your exact sector; showing nearby Islamabad matches ranked by score."
              : isAlternativeFlow
                ? "Recommendations are shown in match order."
                : "Ranked by rating, proximity, reliability, pricing, and your preferences."}
          </Text>
        </View>

        {loading ? (
          <HzCard style={styles.statusCard}>
            <ActivityIndicator color={COLORS.navy} />
            <Text style={styles.statusText}>
              {isAlternativeFlow ? "Loading alternative providers…" : "Loading matching providers…"}
            </Text>
          </HzCard>
        ) : loadError ? (
          <HzCard style={styles.statusCard}>
            <Text style={styles.errorTitle}>
              {isAlternativeFlow ? "Could not load alternative providers" : "Could not load providers"}
            </Text>
            <Text style={styles.statusText}>{loadError}</Text>
            <HzButton label="Retry" variant="secondary" onPress={retry} />
          </HzCard>
        ) : displayedProviders.length === 0 ? (
          <HzCard style={{ padding: 20, alignItems: "center", gap: 6 }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: COLORS.navy }}>
              {bookingId || navigationParams?.excludeProviderId
                ? "No other matching providers found"
                : "No matching providers found"}
            </Text>
            <Text style={{ fontSize: 12, color: "#9B9B9B", textAlign: "center" }}>
              {bookingId
                ? "No alternative providers are available for this booking right now."
                : navigationParams?.excludeProviderId
                  ? `No other ${tradeLabel || "service"} providers are available right now.`
                : `Try switching back to "All Matching" to view all available ${tradeLabel || "service"} providers.`}
            </Text>
          </HzCard>
        ) : null}

        {!loading && !loadError && displayedProviders.map((p) => {
          const isAuto = p.preference === "AUTO_CONFIRM";

          return (
            <HzCard key={p.id} style={styles.pCard}>
              <View style={styles.pTop}>
                {isAlternativeFlow ? (
                  <View style={[styles.pAvatar, styles.recommendationAvatar]}>
                    <User size={22} color={COLORS.navy} />
                  </View>
                ) : (
                  <Image source={{ uri: p.avatar }} style={styles.pAvatar} />
                )}
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Text style={styles.pName}>
                      {p.name || (isAlternativeFlow ? "Name not provided" : "Service Provider")}
                    </Text>
                    {p.verified && <ShieldCheck size={16} color={COLORS.green} />}
                  </View>
                  <Text style={styles.pTrade}>
                    {isAlternativeFlow
                      ? `${p.trade || "Service not provided"} • ${
                          typeof p.experienceYears === "number"
                            ? `${p.experienceYears} yrs exp`
                            : "Experience not provided"
                        }`
                      : `${p.trade} • ${p.experience}`}
                  </Text>
                  <View style={styles.metaRow}>
                    {isAlternativeFlow ? (
                      <>
                        {typeof p.rating === "number" ? (
                          <>
                            <Star size={14} color="#FFC107" fill="#FFC107" />
                            <Text style={styles.pRating}>{p.rating.toFixed(1)}</Text>
                          </>
                        ) : (
                          <Text style={styles.pReviews}>Rating not provided</Text>
                        )}
                        {typeof p.reviews === "number" && (
                          <Text style={styles.pReviews}>({p.reviews} reviews)</Text>
                        )}
                      </>
                    ) : (
                      <>
                        <Star size={14} color="#FFC107" fill="#FFC107" />
                        <Text style={styles.pRating}>
                          {typeof p.rating === "number" ? p.rating.toFixed(1) : "No ratings yet"}
                        </Text>
                        <Text style={styles.pReviews}>({p.reviews} reviews)</Text>
                      </>
                    )}
                  </View>
                </View>

                <View style={{ alignItems: "flex-end" }}>
                  {(isAlternativeFlow
                    ? typeof p.matching?.matchPercent === "number"
                    : typeof p.matchPercent === "number") && (
                    <View style={styles.matchBadge}>
                      <Text style={styles.matchBadgeText}>
                        {isAlternativeFlow ? p.matching?.matchPercent : p.matchPercent}% Match
                      </Text>
                    </View>
                  )}
                  {typeof p.rate === "number" ? (
                    <>
                      <Text style={styles.pRate}>PKR {p.rate}</Text>
                      <Text style={styles.pRateUnit}>/ hour</Text>
                    </>
                  ) : isAlternativeFlow ? (
                    <Text style={styles.pRateUnit}>Price not provided</Text>
                  ) : null}
                </View>
              </View>

              {isAlternativeFlow ? (
                <View style={styles.locationRow}>
                  <Text style={styles.locationText}>
                    {p.availableForRequestedSlot === true
                      ? "Available for requested slot"
                      : p.availableForRequestedSlot === false
                        ? "Not available for requested slot"
                      : p.isAvailable === true
                        ? "Provider is available; slot availability not provided"
                        : "Availability not provided"}
                  </Text>
                </View>
              ) : (
                <View style={styles.locationRow}>
                  <MapPin size={13} color="#9B9B9B" />
                  <Text style={styles.locationText}>{p.sector}</Text>
                  {isAuto ? (
                    <View style={styles.instantPill}>
                      <Zap size={11} color="#FFFFFF" />
                      <Text style={styles.instantText}>Instant Auto-Confirm</Text>
                    </View>
                  ) : (
                    <View style={styles.manualPill}>
                      <Clock size={11} color="#FFFFFF" />
                      <Text style={styles.manualText}>30m Manual Approval</Text>
                    </View>
                  )}
                </View>
              )}

              {isAlternativeFlow ? (
                <HzButton
                  label="Select provider"
                  style={{ height: 42, marginTop: 10 }}
                  onPress={() => {
                    if (bookingId) onSelectAlternativeProvider(p.rawProvider, bookingId);
                  }}
                />
              ) : (
                <>
                  <View style={styles.btnRow}>
                    <HzButton
                      label="View Profile"
                      variant="secondary"
                      style={{ flex: 1, height: 42 }}
                      onPress={() => onViewProfile(p)}
                    />
                    <HzButton
                      label="Book Now"
                      style={{ flex: 1, height: 42 }}
                      onPress={() => onBookProvider(p)}
                    />
                  </View>
                  <HzButton
                    label="Read Reviews"
                    variant="secondary"
                    style={{ height: 38, marginTop: 8 }}
                    onPress={() => onReadReviews(p)}
                  />
                </>
              )}
            </HzCard>
          );
        })}

        <View style={{ height: 30 }} />
      </ScrollView>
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
  headerSubtitle: {
    fontSize: 11,
    color: "#9B9B9B",
  },
  filterRow: {
    backgroundColor: "#FFFFFF",
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E3DB",
    gap: 8,
  },
  controlsHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  tradeContextPill: {
    backgroundColor: "rgba(22, 21, 51, 0.08)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  tradeContextText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#161533",
  },
  sortTrigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#FAF8F5",
    borderWidth: 1,
    borderColor: "#161533",
  },
  sortTriggerActive: {
    backgroundColor: "#161533",
  },
  sortTriggerText: {
    fontSize: 11,
    fontWeight: "700",
    color: "#161533",
  },
  sortOptionsRow: {
    gap: 8,
    paddingTop: 2,
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: "#FAF8F5",
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  sortChipActive: {
    backgroundColor: COLORS.green,
    borderColor: COLORS.green,
  },
  sortChipText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#161533",
  },
  sortChipTextActive: {
    color: "#FFFFFF",
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: "#FAF8F5",
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  filterChipActive: {
    backgroundColor: "#161533",
    borderColor: "#161533",
  },
  filterText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#161533",
  },
  filterTextActive: {
    color: "#FFFFFF",
  },
  list: {
    flex: 1,
  },
  rankingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(22, 21, 51, 0.06)",
    padding: 10,
    borderRadius: 12,
  },
  rankingText: {
    flex: 1,
    fontSize: 11,
    color: "#161533",
  },
  statusCard: {
    alignItems: "center",
    padding: 20,
    gap: 10,
  },
  statusText: {
    color: "#555555",
    fontSize: 12,
    textAlign: "center",
  },
  errorTitle: {
    color: "#B91C1C",
    fontSize: 14,
    fontWeight: "700",
  },
  pCard: {
    padding: 16,
  },
  pTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  pAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  recommendationAvatar: {
    backgroundColor: "#F3F0E9",
    alignItems: "center",
    justifyContent: "center",
  },
  pName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#161533",
  },
  pTrade: {
    fontSize: 12,
    color: "#9B9B9B",
    marginTop: 2,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 4,
  },
  pRating: {
    fontSize: 12,
    fontWeight: "700",
    color: "#161533",
  },
  pReviews: {
    fontSize: 11,
    color: "#9B9B9B",
  },
  pRate: {
    fontSize: 16,
    fontWeight: "800",
    color: "#161533",
  },
  pRateUnit: {
    fontSize: 10,
    color: "#9B9B9B",
  },
  matchBadge: {
    backgroundColor: "rgba(76, 175, 132, 0.14)",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    marginBottom: 4,
  },
  matchBadgeText: {
    fontSize: 10,
    fontWeight: "700",
    color: COLORS.green,
  },
  locationRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#F5F3EF",
    gap: 6,
  },
  locationText: {
    fontSize: 11,
    color: "#9B9B9B",
    flex: 1,
  },
  instantPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.green,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  instantText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  manualPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: COLORS.orange,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  manualText: {
    fontSize: 10,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  btnRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
  },
});
