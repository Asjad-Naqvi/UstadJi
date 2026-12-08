import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ArrowLeft, Star } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { api, ProviderReviewSummary, Review } from "../services/api";
import { formatReviewTag } from "../services/review-tags";

interface HzProviderReviewsScreenProps {
  providerId?: string;
  providerName?: string;
  onBack: () => void;
}

const PAGE_SIZE = 10;

export const HzProviderReviewsScreen: React.FC<HzProviderReviewsScreenProps> = ({
  providerId,
  providerName,
  onBack,
}) => {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [summary, setSummary] = useState<ProviderReviewSummary | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(Boolean(providerId));
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(
    providerId ? null : "Provider information is unavailable."
  );
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!providerId) return;

    void api
      .getProviderReviews(providerId, { limit: PAGE_SIZE })
      .then((page) => {
        if (!active) return;
        setReviews(page.reviews);
        setSummary(page.summary);
        setNextCursor(page.nextCursor);
        setError(null);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load reviews.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [providerId, reloadKey]);

  const effectiveReviews = providerId ? reviews : [];
  const effectiveSummary = providerId ? summary : null;
  const effectiveNextCursor = providerId ? nextCursor : null;
  const effectiveLoading = Boolean(providerId) && loading;
  const effectiveError = providerId ? error : "Provider information is unavailable.";

  const loadMore = async () => {
    if (!providerId || !nextCursor || loadingMore) return;
    try {
      setLoadingMore(true);
      setError(null);
      const page = await api.getProviderReviews(providerId, {
        limit: PAGE_SIZE,
        cursor: nextCursor,
      });
      setReviews((current) => [...current, ...page.reviews]);
      setSummary(page.summary);
      setNextCursor(page.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load more reviews.");
    } finally {
      setLoadingMore(false);
    }
  };

  const retry = () => {
    if (!providerId) {
      setLoading(false);
      setError("Provider information is unavailable.");
      return;
    }
    setReviews([]);
    setSummary(null);
    setNextCursor(null);
    setError(null);
    setLoading(true);
    setReloadKey((value) => value + 1);
  };

  const maxRatingCount = Math.max(
    1,
    ...(effectiveSummary?.histogram.map((item) => item.count) ?? [0])
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Provider Reviews</Text>
          <Text style={styles.subtitle}>{providerName || "Service Provider"}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {effectiveLoading ? (
          <ActivityIndicator color={BRAND.navy} style={{ marginTop: 24 }} />
        ) : (
          <>
            {effectiveSummary && (
              <HzCard style={styles.summaryCard}>
                <View style={styles.averageRow}>
                  <Star size={20} color={BRAND.navy} fill={BRAND.navy} />
                  <Text style={styles.average}>
                    {effectiveSummary.averageRating === null
                      ? "—"
                      : effectiveSummary.averageRating.toFixed(2)}
                  </Text>
                  <Text style={styles.count}>({effectiveSummary.reviewCount} reviews)</Text>
                </View>
                {[5, 4, 3, 2, 1].map((rating) => {
                  const count =
                    effectiveSummary.histogram.find((item) => item.rating === rating)?.count ?? 0;
                  return (
                    <View key={rating} style={styles.histogramRow}>
                      <Text style={styles.histogramLabel}>{rating} / 5</Text>
                      <View style={styles.histogramTrack}>
                        <View
                          style={[
                            styles.histogramFill,
                            { width: `${(count / maxRatingCount) * 100}%` },
                          ]}
                        />
                      </View>
                      <Text style={styles.histogramCount}>{count}</Text>
                    </View>
                  );
                })}
              </HzCard>
            )}

            {effectiveError && (
              <HzCard style={styles.messageCard}>
                <Text style={styles.errorText}>{effectiveError}</Text>
                {providerId ? (
                  <HzButton
                    label="Retry"
                    variant="secondary"
                    style={{ marginTop: 10 }}
                    onPress={retry}
                  />
                ) : null}
              </HzCard>
            )}

            {!effectiveError && effectiveReviews.length === 0 && (
              <HzCard style={styles.messageCard}>
                <Text style={styles.emptyText}>No reviews yet.</Text>
              </HzCard>
            )}

            {effectiveReviews.map((review) => (
              <HzCard key={review.id} style={styles.reviewCard}>
                <View style={styles.reviewTop}>
                  <Text style={styles.reviewer}>
                    {review.reviewer?.displayName || "Customer"}
                  </Text>
                  <Text style={styles.date}>
                    {new Date(review.createdAt).toLocaleDateString()}
                  </Text>
                </View>
                <View style={styles.stars}>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Star
                      key={star}
                      size={16}
                      color={star <= review.rating ? BRAND.navy : BRAND.navy14}
                      fill={star <= review.rating ? BRAND.navy : "transparent"}
                    />
                  ))}
                </View>
                {review.comment ? <Text style={styles.comment}>{review.comment}</Text> : null}
                {review.tags.length > 0 ? (
                  <Text style={styles.tags}>{review.tags.map(formatReviewTag).join(" · ")}</Text>
                ) : null}
              </HzCard>
            ))}

            {effectiveNextCursor && (
              <HzButton
                label={loadingMore ? "Loading…" : "Load More Reviews"}
                variant="secondary"
                disabled={loadingMore}
                onPress={() => void loadMore()}
              />
            )}
          </>
        )}
      </ScrollView>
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
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
    gap: 12,
  },
  backButton: { padding: 4 },
  title: { fontSize: 16, fontWeight: "700", color: BRAND.navy },
  subtitle: { fontSize: 11, color: BRAND.navy58 },
  content: { padding: 16, gap: 12 },
  summaryCard: { padding: 16 },
  averageRow: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 12 },
  average: { fontSize: 20, fontWeight: "800", color: BRAND.navy },
  count: { fontSize: 12, color: BRAND.navy75 },
  histogramRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 5 },
  histogramLabel: { width: 34, color: BRAND.navy75, fontSize: 12 },
  histogramTrack: { flex: 1, height: 8, backgroundColor: BRAND.ice, borderRadius: 4 },
  histogramFill: { height: 8, backgroundColor: BRAND.navy, borderRadius: 4 },
  histogramCount: { width: 26, color: BRAND.navy58, fontSize: 11, textAlign: "right" },
  messageCard: { padding: 16, alignItems: "center" },
  errorText: { color: BRAND.navy, fontSize: 13, textAlign: "center" },
  emptyText: { color: BRAND.navy75, fontSize: 13 },
  reviewCard: { padding: 14 },
  reviewTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  reviewer: { color: BRAND.navy, fontSize: 13, fontWeight: "700" },
  date: { color: BRAND.navy58, fontSize: 11 },
  stars: { flexDirection: "row", gap: 3, marginTop: 8 },
  comment: { color: BRAND.navy75, fontSize: 13, marginTop: 8, lineHeight: 18 },
  tags: { color: BRAND.navy, fontSize: 11, marginTop: 8, textTransform: "capitalize" },
});
