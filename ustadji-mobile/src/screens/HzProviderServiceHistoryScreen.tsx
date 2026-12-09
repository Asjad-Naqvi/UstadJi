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
import { HzProviderCustomerReview } from "../components/HzProviderCustomerReview";
import { api, Booking, Review } from "../services/api";
import { formatReviewTag } from "../services/review-tags";

interface HzProviderServiceHistoryScreenProps {
  providerId?: string;
  onBack: () => void;
  onReviewSubmitted?: (booking: Booking, review: Review) => void;
}

const HISTORY_STATUSES = new Set([
  "COMPLETED",
  "CANCELLED",
  "DISPUTED",
  "REJECTED",
  "EXPIRED",
]);

export const HzProviderServiceHistoryScreen: React.FC<HzProviderServiceHistoryScreenProps> = ({
  providerId,
  onBack,
  onReviewSubmitted,
}) => {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(Boolean(providerId));
  const [error, setError] = useState<string | null>(
    providerId ? null : "Provider account is unavailable."
  );
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    if (!providerId) return;

    void api
      .getBookings(undefined, providerId)
      .then((data) => {
        if (!active) return;
        setError(null);
        setBookings(
          data
            .filter((booking) => HISTORY_STATUSES.has(booking.status))
            .sort(
              (left, right) =>
                new Date(right.appointmentDate).getTime() -
                new Date(left.appointmentDate).getTime()
            )
        );
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Could not load service history.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [providerId, reloadKey]);

  const effectiveBookings = providerId ? bookings : [];
  const effectiveLoading = Boolean(providerId) && loading;
  const effectiveError = providerId ? error : "Provider account is unavailable.";

  const retry = () => {
    if (!providerId) {
      setLoading(false);
      setError("Provider account is unavailable.");
      return;
    }
    setError(null);
    setLoading(true);
    setReloadKey((value) => value + 1);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={styles.backButton}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <View>
          <Text style={styles.title}>Service History</Text>
          <Text style={styles.subtitle}>Past bookings and customer reviews</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {effectiveLoading ? (
          <ActivityIndicator color={BRAND.navy} style={{ marginTop: 24 }} />
        ) : effectiveError ? (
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
        ) : effectiveBookings.length === 0 ? (
          <HzCard style={styles.messageCard}>
            <Text style={styles.emptyText}>No past bookings yet.</Text>
          </HzCard>
        ) : (
          effectiveBookings.map((booking) => {
            const customerReview = booking.customerReview ?? booking.review;
            return (
              <HzCard key={booking.id} style={styles.bookingCard}>
                <View style={styles.bookingHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bookingTitle}>
                      {booking.serviceCategory} • {booking.bookingCode}
                    </Text>
                    <Text style={styles.meta}>
                      {booking.customer?.fullName || "Customer"} •{" "}
                      {new Date(booking.appointmentDate).toLocaleDateString()}
                    </Text>
                  </View>
                  <Text style={styles.status}>{booking.status}</Text>
                </View>
                <Text style={styles.description}>{booking.issueDescription}</Text>

                {customerReview ? (
                  <View style={styles.review}>
                    <Text style={styles.reviewHeading}>Customer review</Text>
                    <View style={styles.stars}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          size={16}
                          color={star <= customerReview.rating ? BRAND.navy : BRAND.navy14}
                          fill={star <= customerReview.rating ? BRAND.navy : "transparent"}
                        />
                      ))}
                      <Text style={styles.ratingText}>{customerReview.rating}/5</Text>
                    </View>
                    {customerReview.comment ? (
                      <Text style={styles.comment}>{customerReview.comment}</Text>
                    ) : null}
                    {customerReview.tags.length > 0 ? (
                      <Text style={styles.tags}>
                        {customerReview.tags.map(formatReviewTag).join(" · ")}
                      </Text>
                    ) : null}
                  </View>
                ) : booking.status === "COMPLETED" ? (
                  <Text style={styles.noReview}>No review received for this booking.</Text>
                ) : null}

                {booking.status === "COMPLETED" ? (
                  <HzProviderCustomerReview
                    bookingId={booking.id}
                    review={booking.providerReview}
                    onSubmitted={(review) => {
                      const updatedBooking = { ...booking, providerReview: review };
                      setBookings((current) =>
                        current.map((item) =>
                          item.id === booking.id ? { ...item, providerReview: review } : item
                        )
                      );
                      onReviewSubmitted?.(updatedBooking, review);
                      if (providerId) {
                        void api
                          .getBookings(undefined, providerId)
                          .then((data) => {
                            setBookings(
                              data
                                .filter((item) => HISTORY_STATUSES.has(item.status))
                                .sort(
                                  (left, right) =>
                                    new Date(right.appointmentDate).getTime() -
                                    new Date(left.appointmentDate).getTime()
                                )
                            );
                          })
                          .catch(() => undefined);
                      }
                    }}
                  />
                ) : null}
              </HzCard>
            );
          })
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
  messageCard: { padding: 16, alignItems: "center" },
  errorText: { color: BRAND.navy, fontSize: 13, textAlign: "center" },
  emptyText: { color: BRAND.navy75, fontSize: 13 },
  bookingCard: { padding: 14 },
  bookingHeader: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  bookingTitle: { color: BRAND.navy, fontSize: 14, fontWeight: "700" },
  meta: { color: BRAND.navy58, fontSize: 11, marginTop: 4 },
  status: { color: BRAND.navy, fontSize: 10, fontWeight: "700" },
  description: { color: BRAND.navy75, fontSize: 12, marginTop: 8 },
  review: {
    borderTopWidth: 1,
    borderTopColor: BRAND.navy14,
    marginTop: 12,
    paddingTop: 10,
  },
  reviewHeading: { color: BRAND.navy, fontSize: 12, fontWeight: "700" },
  stars: { flexDirection: "row", alignItems: "center", gap: 3, marginTop: 7 },
  ratingText: { color: BRAND.navy, fontSize: 12, fontWeight: "700", marginLeft: 5 },
  comment: { color: BRAND.navy75, fontSize: 12, marginTop: 7, lineHeight: 17 },
  tags: { color: BRAND.navy, fontSize: 11, marginTop: 7, textTransform: "capitalize" },
  noReview: { color: BRAND.navy58, fontSize: 11, marginTop: 10 },
});
