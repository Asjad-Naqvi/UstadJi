import { BRAND } from "../theme/brand";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { ArrowLeft, Star, ShieldCheck, MapPin, Clock, Award, Heart } from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { ProviderAvatar } from "../components/ProviderAvatar";
import { api, Provider, ProviderPublicReview } from "../services/api";
import { formatReviewTag } from "../services/review-tags";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatShiftTime(time: string): string {
  if (time === "24:00") return "12:00 AM";
  const [hours, minutes] = time.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${period}`;
}

function formatReviewDate(value?: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString();
}

interface HzProviderProfileScreenProps {
  provider?: Provider;
  refreshKey?: number;
  onBack: () => void;
  onBook: () => void;
  onReadReviews: () => void;
  isFavorite?: boolean;
  favoritePending?: boolean;
  favoriteError?: string | null;
  onToggleFavorite?: (providerId: string) => void;
}

export const HzProviderProfileScreen: React.FC<HzProviderProfileScreenProps> = ({
  provider,
  refreshKey = 0,
  onBack,
  onBook,
  onReadReviews,
  isFavorite = false,
  favoritePending = false,
  favoriteError = null,
  onToggleFavorite,
}) => {
  const [profile, setProfile] = useState<Provider | null>(provider ?? null);
  const [loading, setLoading] = useState(Boolean(provider?.id));
  const [loadError, setLoadError] = useState<string | null>(null);
  const providerId = provider?.id;
  const profileRequestId = useRef(0);

  const loadProfile = useCallback(async () => {
    if (!providerId) return;
    const requestId = ++profileRequestId.current;
    try {
      const details = await api.getProvider(providerId);
      if (profileRequestId.current !== requestId) return;
      setProfile(details);
      setLoadError(null);
    } catch (error) {
      if (profileRequestId.current !== requestId) return;
      setLoadError(error instanceof Error ? error.message : "Could not load provider details.");
    } finally {
      if (profileRequestId.current === requestId) setLoading(false);
    }
  }, [providerId]);

  useEffect(() => {
    if (!providerId) return;
    let active = true;
    const requestId = ++profileRequestId.current;
    void api
      .getProvider(providerId)
      .then((details) => {
        if (!active || profileRequestId.current !== requestId) return;
        setProfile(details);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active || profileRequestId.current !== requestId) return;
        setLoadError(error instanceof Error ? error.message : "Could not load provider details.");
      })
      .finally(() => {
        if (active && profileRequestId.current === requestId) setLoading(false);
      });
    return () => {
      active = false;
      profileRequestId.current += 1;
    };
  }, [providerId, refreshKey]);

  const p = profile?.id === providerId ? profile : provider ?? null;
  const providerProfile = p?.providerProfile;
  const averageRating =
    p?.reviewSummary?.averageRating ?? providerProfile?.rating ?? null;
  const reviewCount =
    p?.reviewSummary?.reviewCount ?? providerProfile?.reviewCount ?? 0;
  const activeHours = (Array.isArray(providerProfile?.workingHours)
    ? providerProfile.workingHours
    : []
  ).filter(
    (window) =>
      window?.isWorkingDay &&
      typeof window.dayOfWeek === "number" &&
      typeof window.startTime === "string" &&
      typeof window.endTime === "string"
  );
  const reviews = providerProfile?.reviews ?? providerProfile?.recentReviews;
  const recentReviews: ProviderPublicReview[] = Array.isArray(reviews)
    ? reviews.filter((review): review is ProviderPublicReview => Boolean(review))
    : [];
  const serviceAreas = typeof providerProfile?.sectorsCovered === "string"
    ? providerProfile.sectorsCovered
        .split(",")
        .map((sector) => sector.trim())
        .filter(Boolean)
        .join(", ")
    : "";
  const providerDetails = [
    typeof providerProfile?.trade === "string" && providerProfile.trade.trim()
      ? providerProfile.trade
      : null,
    typeof providerProfile?.experienceYears === "number"
      ? `${providerProfile.experienceYears} years experience`
      : null,
  ].filter(Boolean).join(" • ");
  const hourlyRateLabel =
    typeof providerProfile?.hourlyRate === "number"
      ? `PKR ${providerProfile.hourlyRate} / hr`
      : "Rate unavailable";
  const effectiveError = providerId
    ? loadError
    : "Provider details are unavailable.";

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Provider Profile</Text>
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={{ padding: 16, gap: 16 }}>
        {loading ? <ActivityIndicator color={BRAND.navy} /> : null}
        {effectiveError ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{effectiveError}</Text>
            {providerId ? (
              <TouchableOpacity
                style={styles.retryButton}
                onPress={() => {
                  setLoading(true);
                  void loadProfile();
                }}
              >
                <Text style={styles.retryText}>Retry</Text>
              </TouchableOpacity>
            ) : null}
            {favoriteError ? <Text style={styles.favoriteError}>{favoriteError}</Text> : null}
          </View>
        ) : null}

        {/* Profile Card */}
        <HzCard style={styles.profileCard}>
          <ProviderAvatar
            name={p?.fullName}
            avatarUrl={providerProfile?.avatarUrl}
            size={64}
          />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 8 }}>
            <Text style={styles.name}>{p?.fullName || "Provider details unavailable"}</Text>
            {providerProfile?.isVerified && <ShieldCheck size={18} color={BRAND.navy} />}
          </View>
          <Text style={styles.trade}>
            {providerDetails || "Provider information is not available"}
          </Text>

          <View style={styles.ratingBadge}>
            <Star size={16} color={BRAND.navy} fill={BRAND.navy} />
            <Text style={styles.ratingNum}>
              {typeof averageRating === "number" ? averageRating.toFixed(1) : "No ratings yet"}
            </Text>
            <Text style={styles.reviewsNum}>({reviewCount} reviews)</Text>
          </View>

          <View style={styles.rateBox}>
            <Text style={styles.rateLabel}>Hourly Base Rate</Text>
            <Text style={styles.rateVal}>{hourlyRateLabel}</Text>
          </View>
          <HzButton
            label="Read Reviews"
            variant="secondary"
            disabled={!p?.id}
            style={{ marginTop: 12, alignSelf: "stretch" }}
            onPress={onReadReviews}
          />
          {p?.id ? (
            <TouchableOpacity
              style={styles.favoriteButton}
              onPress={() => onToggleFavorite?.(p.id)}
              disabled={favoritePending}
              accessibilityRole="button"
              accessibilityLabel={
                isFavorite
                  ? `Remove ${p.fullName} from favorites`
                  : `Save ${p.fullName} to favorites`
              }
            >
              <Heart
                size={18}
                color={BRAND.navy}
                fill={isFavorite ? BRAND.navy : "transparent"}
              />
              <Text style={styles.favoriteText}>
                {isFavorite ? "Saved to favorites" : "Save provider"}
              </Text>
            </TouchableOpacity>
          ) : null}
        </HzCard>

        {/* Working Hours & Availability */}
        <HzCard>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Clock size={18} color={BRAND.navy} />
            <Text style={styles.sectionTitle}>Working Hours</Text>
          </View>
          {DAY_NAMES.map((day, dayOfWeek) => {
            const windows = activeHours.filter((window) => window.dayOfWeek === dayOfWeek);
            if (windows.length === 0) return null;
            return (
              <View key={day} style={styles.hoursRow}>
                <Text style={styles.bodyText}>{day}</Text>
                <Text style={styles.bodyText}>
                  {windows
                    .map(
                      (window) =>
                        `${formatShiftTime(window.startTime)} – ${formatShiftTime(window.endTime)}`
                    )
                    .join(", ")}
                </Text>
              </View>
            );
          })}
          {activeHours.length === 0 ? (
            <Text style={styles.bodyTextSub}>No active working hours are available.</Text>
          ) : null}
          {typeof providerProfile?.bufferMinutes === "number" ? (
            <Text style={styles.bodyTextSub}>
              {providerProfile.bufferMinutes}-minute buffer between appointments.
            </Text>
          ) : null}
        </HzCard>

        {/* Service Areas */}
        <HzCard>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <MapPin size={18} color={BRAND.navy} />
            <Text style={styles.sectionTitle}>Service Coverage Area</Text>
          </View>
          <Text style={styles.bodyText}>{serviceAreas || "Service areas are not provided."}</Text>
        </HzCard>

        <HzCard>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <Award size={18} color={BRAND.navy} />
            <Text style={styles.sectionTitle}>Recent Customer Reviews</Text>
          </View>
          {recentReviews.length === 0 ? (
            <Text style={styles.bodyTextSub}>No customer reviews yet.</Text>
          ) : (
            recentReviews.map((review) => (
              <View key={review.id} style={styles.reviewItem}>
                <View style={styles.reviewHeader}>
                  <Text style={styles.reviewName}>
                    {review.customerName || review.reviewer?.displayName || "Customer"}
                  </Text>
                  <View style={styles.reviewRating}>
                    <BrandIcon icon={Star} variant="inline" size={13} />
                    <Text style={styles.reviewRatingText}>{review.rating}</Text>
                  </View>
                </View>
                <Text style={styles.reviewDate}>{formatReviewDate(review.createdAt)}</Text>
                {review.comment ? <Text style={styles.bodyText}>{review.comment}</Text> : null}
                {Array.isArray(review.tags) && review.tags.length > 0 ? (
                  <View style={styles.reviewTags}>
                    {review.tags.map((tag) => (
                      <View key={tag} style={styles.reviewTag}>
                        <Text style={styles.reviewTagText}>{formatReviewTag(tag)}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            ))
          )}
        </HzCard>

        <View style={{ height: 60 }} />
      </ScrollView>

      {/* Sticky Bottom Bar */}
      <View style={styles.bottomBar}>
        <View>
          <Text style={styles.rateFooterLabel}>Total Estimate</Text>
          <Text style={styles.rateFooterVal}>
            {providerProfile ? `PKR ${providerProfile.hourlyRate}/hr` : "Rate unavailable"}
          </Text>
        </View>
        <HzButton
          label="Book Time Slot (M5) →"
          style={{ flex: 1 }}
          disabled={!p?.id || !providerProfile}
          onPress={onBook}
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
  },
  scroll: {
    flex: 1,
  },
  profileCard: {
    alignItems: "center",
    paddingVertical: 20,
  },
  favoriteButton: {
    minHeight: 42,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 12,
    alignSelf: "stretch",
  },
  favoriteText: { color: BRAND.navy, fontSize: 12, fontWeight: "700" },
  favoriteError: {
    color: BRAND.navy,
    backgroundColor: BRAND.ice,
    padding: 8,
    borderRadius: 10,
    fontSize: 11,
    textAlign: "center",
    marginTop: 6,
  },
  name: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  trade: {
    fontSize: 13,
    color: BRAND.navy58,
    marginTop: 2,
  },
  ratingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND.white,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    marginTop: 10,
  },
  ratingNum: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
  },
  reviewsNum: {
    fontSize: 12,
    color: BRAND.navy58,
  },
  rateBox: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    width: "100%",
    backgroundColor: BRAND.white,
    padding: 12,
    borderRadius: 12,
    marginTop: 14,
  },
  rateLabel: {
    fontSize: 12,
    color: BRAND.navy58,
  },
  rateVal: {
    fontSize: 16,
    fontWeight: "800",
    color: BRAND.navy,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  bodyText: {
    fontSize: 13,
    color: BRAND.navy,
    lineHeight: 18,
  },
  bodyTextSub: {
    fontSize: 12,
    color: BRAND.navy58,
    marginTop: 4,
  },
  hoursRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
    paddingVertical: 3,
  },
  reviewItem: {
    width: "100%",
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
    paddingTop: 10,
    marginTop: 8,
    gap: 4,
  },
  reviewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  reviewName: {
    color: BRAND.navy,
    fontSize: 13,
    fontWeight: "700",
  },
  reviewRating: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  reviewRatingText: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "700",
  },
  reviewDate: {
    color: BRAND.navy58,
    fontSize: 11,
  },
  reviewTags: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 2,
  },
  reviewTag: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  reviewTagText: {
    color: BRAND.navy75,
    fontSize: 10,
    fontWeight: "600",
  },
  errorBox: {
    alignItems: "center",
    gap: 8,
    backgroundColor: BRAND.ice50,
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 12,
    textAlign: "center",
  },
  retryButton: {
    backgroundColor: BRAND.white,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  retryText: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "700",
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
  },
  rateFooterLabel: {
    fontSize: 11,
    color: BRAND.navy58,
  },
  rateFooterVal: {
    fontSize: 17,
    fontWeight: "800",
    color: BRAND.navy,
  },
});
