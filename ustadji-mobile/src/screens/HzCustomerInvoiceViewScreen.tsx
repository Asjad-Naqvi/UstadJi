import { BRAND } from "../theme/brand";
import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  ActivityIndicator,
} from "react-native";
import { ArrowLeft, CheckCircle2, Star } from "lucide-react-native";
import { HzButton, HzCard } from "../components/HzPrimitives";
import { api, Booking, Provider, Review } from "../services/api";
import { formatReviewTag } from "../services/review-tags";

interface HzCustomerInvoiceViewScreenProps {
  onBack: () => void;
  onDone: () => void;
  onBookingUpdated?: (booking: Booking) => void;
  onReviewSubmitted?: (payload: {
    booking: Booking;
    review: Review;
    provider?: Provider;
  }) => void;
  booking?: Booking;
}

const REVIEW_TAGS = [
  "professional",
  "on-time",
  "quality-work",
  "good-communication",
  "good-value",
  "clean-work",
];

export const HzCustomerInvoiceViewScreen: React.FC<HzCustomerInvoiceViewScreenProps> = ({
  onBack,
  onDone,
  onBookingUpdated,
  onReviewSubmitted,
  booking,
}) => {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [bookingData, setBookingData] = useState<Booking | undefined>(booking);
  const [prevBookingProp, setPrevBookingProp] = useState<Booking | undefined>(booking);
  const [submitting, setSubmitting] = useState(false);
  const [loadingBooking, setLoadingBooking] = useState(Boolean(booking?.id));
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  if (booking !== prevBookingProp) {
    setPrevBookingProp(booking);
    setBookingData(booking);
  }

  useEffect(() => {
    let active = true;
    const bookingId = booking?.id;
    if (!bookingId) return;
    void api
      .getBooking(bookingId)
      .then((freshBooking) => {
        if (active) {
          setBookingData(freshBooking);
          onBookingUpdated?.(freshBooking);
          setLoadError(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(error instanceof Error ? error.message : "Could not refresh booking");
        }
      })
      .finally(() => {
        if (active) setLoadingBooking(false);
      });

    return () => {
      active = false;
    };
  }, [booking?.id, onBookingUpdated]);

  const providerName = bookingData?.provider?.fullName || "Assigned Provider";
  const serviceCategory = bookingData?.serviceCategory || "Service";
  const bookingCode = bookingData?.bookingCode || "Not available";
  const estimatedPrice = bookingData?.estimatedPrice;
  const savedReview: Review | null = bookingData?.customerReview ?? bookingData?.review ?? null;
  const providerReview: Review | null = bookingData?.providerReview ?? null;
  const isCompleted = bookingData?.status === "COMPLETED";
  const paymentStatusLabel = isCompleted
    ? "Completed · payment not recorded"
    : bookingData?.status === "SCHEDULED" || bookingData?.status === "IN_PROGRESS"
      ? "Estimated total · cash on completion"
      : `Booking ${bookingData?.status || "status unavailable"} · estimate only`;
  const estimatedPriceLabel =
    typeof estimatedPrice === "number" ? `PKR ${estimatedPrice}` : "Price not provided";

  const toggleTag = (tag: string) => {
    setTags((current) =>
      current.includes(tag) ? current.filter((value) => value !== tag) : [...current, tag]
    );
  };

  const handleSubmitRating = async () => {
    if (!bookingData?.id || !isCompleted || savedReview || submitting) return;
    if (rating < 1 || rating > 5) {
      setReviewError("Please select a star rating from 1 to 5 before submitting.");
      return;
    }
    try {
      setSubmitting(true);
      setReviewError(null);
      const review = await api.createReview({
        bookingId: bookingData.id,
        rating,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
        tags,
      });
      const optimisticBooking: Booking = {
        ...bookingData,
        review,
        customerReview: review,
      };
      setBookingData(optimisticBooking);

      const [bookingResult, providerResult] = await Promise.allSettled([
        api.getBooking(bookingData.id),
        bookingData.providerId ? api.getProvider(bookingData.providerId) : Promise.resolve(undefined),
      ]);
      const syncedBooking =
        bookingResult.status === "fulfilled"
          ? {
              ...bookingResult.value,
              review: bookingResult.value.review ?? review,
              customerReview: bookingResult.value.customerReview ?? review,
            }
          : optimisticBooking;
      const refreshedProvider =
        providerResult.status === "fulfilled" ? providerResult.value : undefined;

      setBookingData(syncedBooking);
      onBookingUpdated?.(syncedBooking);
      onReviewSubmitted?.({
        booking: syncedBooking,
        review,
        provider: refreshedProvider,
      });
    } catch (error) {
      setReviewError(error instanceof Error ? error.message : "Could not submit your review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={BRAND.navy} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Booking Summary</Text>
      </View>

      <ScrollView style={styles.content} contentContainerStyle={{ padding: 16, gap: 14 }}>
        {/* Invoice Card */}
        <HzCard style={styles.card}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <View>
              <Text style={styles.invCode}>Booking reference: {bookingCode}</Text>
              <Text style={styles.invDate}>
                {bookingData?.status || "Booking status unavailable"}
              </Text>
            </View>
            <View style={styles.paidBadge}>
              <CheckCircle2 size={14} color={BRAND.navy} />
              <Text style={styles.paidText}>{paymentStatusLabel}</Text>
            </View>
          </View>

          <View style={styles.providerRow}>
            <Text style={styles.pName}>{providerName}</Text>
            <Text style={styles.pTrade}>{serviceCategory} Specialist</Text>
          </View>

          <View style={styles.divider} />

          <Text style={styles.breakdownHeading}>Estimated pricing</Text>

          <View style={styles.lineItem}>
            <Text style={styles.itemTitle}>{serviceCategory} booking estimate</Text>
            <Text style={styles.itemPrice}>{estimatedPriceLabel}</Text>
          </View>

          <View style={styles.divider} />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Estimated Total</Text>
            <Text style={styles.totalAmount}>{estimatedPriceLabel}</Text>
          </View>
        </HzCard>

        {isCompleted && providerReview ? (
          <HzCard style={styles.card}>
            <Text style={styles.rateHeading}>
              Provider rated you {providerReview.rating}/5
            </Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  size={24}
                  color={star <= providerReview.rating ? BRAND.navy : BRAND.navy14}
                  fill={star <= providerReview.rating ? BRAND.navy : "transparent"}
                />
              ))}
            </View>
            {rating === 0 ? (
              <Text style={styles.ratingHint}>Select 1–5 stars to enable submission.</Text>
            ) : null}
            {providerReview.comment ? (
              <Text style={styles.savedComment}>{providerReview.comment}</Text>
            ) : null}
            {providerReview.tags.length > 0 ? (
              <Text style={styles.savedTags}>
                {providerReview.tags.map(formatReviewTag).join(" · ")}
              </Text>
            ) : null}
          </HzCard>
        ) : null}

        {loadingBooking ? (
          <HzCard style={styles.card}>
            <ActivityIndicator color={BRAND.navy} />
            <Text style={styles.rateSub}>Checking saved review…</Text>
          </HzCard>
        ) : savedReview ? (
          <HzCard style={styles.card}>
            <Text style={styles.rateHeading}>Review Submitted</Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  size={28}
                  color={star <= savedReview.rating ? BRAND.navy : BRAND.navy14}
                  fill={star <= savedReview.rating ? BRAND.navy : "transparent"}
                />
              ))}
            </View>
            {savedReview.comment ? <Text style={styles.savedComment}>{savedReview.comment}</Text> : null}
            {savedReview.tags.length > 0 ? (
              <Text style={styles.savedTags}>
                {savedReview.tags.map(formatReviewTag).join(" · ")}
              </Text>
            ) : null}
          </HzCard>
        ) : isCompleted ? (
          <HzCard style={styles.card}>
            <Text style={styles.rateHeading}>Rate Your Experience</Text>
            <Text style={styles.rateSub}>How was {providerName}&apos;s {serviceCategory.toLowerCase()} service?</Text>

            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  accessibilityRole="button"
                  accessibilityLabel={`${star} star${star === 1 ? "" : "s"}`}
                  onPress={() => setRating(star)}
                  disabled={submitting}
                >
                  <Star
                    size={32}
                    color={star <= rating ? BRAND.navy : BRAND.navy14}
                    fill={star <= rating ? BRAND.navy : "transparent"}
                  />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={styles.commentInput}
              placeholder="Add an optional comment"
              value={comment}
              onChangeText={setComment}
              multiline
              maxLength={2000}
              editable={!submitting}
            />
            <View style={styles.tagsRow}>
              {REVIEW_TAGS.map((tag) => {
                const selected = tags.includes(tag);
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tagChip, selected && styles.tagChipSelected]}
                    onPress={() => toggleTag(tag)}
                    disabled={submitting || (!selected && tags.length >= 5)}
                  >
                    <Text style={[styles.tagText, selected && styles.tagTextSelected]}>
                      {formatReviewTag(tag)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}
            {reviewError ? <Text style={styles.errorText}>{reviewError}</Text> : null}
            <HzButton
              label={submitting ? "Submitting…" : "Submit Rating & Review"}
              disabled={submitting || !bookingData?.id || rating === 0}
              onPress={() => void handleSubmitRating()}
              style={{ marginTop: 14 }}
            />
          </HzCard>
        ) : (
          <HzCard style={styles.card}>
            <Text style={styles.rateHeading}>Rating unavailable</Text>
            <Text style={styles.rateSub}>You can review a service after its booking is completed.</Text>
            {loadError ? <Text style={styles.errorText}>{loadError}</Text> : null}
          </HzCard>
        )}

        <HzButton
          label="Return to Home Screen"
          variant="secondary"
          onPress={onDone}
        />

        <View style={{ height: 40 }} />
      </ScrollView>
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
  content: {
    flex: 1,
  },
  card: {
    padding: 16,
  },
  invCode: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
  },
  invDate: {
    fontSize: 11,
    color: BRAND.navy58,
    marginTop: 2,
  },
  paidBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: BRAND.ice50,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  paidText: {
    fontSize: 11,
    fontWeight: "700",
    color: BRAND.navy,
  },
  providerRow: {
    marginTop: 12,
  },
  pName: {
    fontSize: 14,
    fontWeight: "700",
    color: BRAND.navy,
  },
  pTrade: {
    fontSize: 12,
    color: BRAND.navy58,
  },
  divider: {
    height: 1,
    backgroundColor: BRAND.ice,
    marginVertical: 12,
  },
  breakdownHeading: {
    fontSize: 12,
    fontWeight: "700",
    color: BRAND.navy58,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  lineItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
  },
  itemTitle: {
    fontSize: 13,
    color: BRAND.navy75,
  },
  itemPrice: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
  },
  totalAmount: {
    fontSize: 20,
    fontWeight: "800",
    color: BRAND.navy,
  },
  rateHeading: {
    fontSize: 15,
    fontWeight: "700",
    color: BRAND.navy,
    textAlign: "center",
  },
  rateSub: {
    fontSize: 12,
    color: BRAND.navy58,
    textAlign: "center",
    marginTop: 2,
  },
  starsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    marginTop: 14,
  },
  ratingHint: {
    color: BRAND.navy58,
    fontSize: 11,
    textAlign: "center",
    marginTop: 6,
  },
  commentInput: {
    minHeight: 76,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 10,
    padding: 10,
    marginTop: 14,
    color: BRAND.navy,
    textAlignVertical: "top",
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  tagChip: {
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  tagChipSelected: {
    borderColor: BRAND.navy,
    backgroundColor: BRAND.ice35,
  },
  tagText: {
    color: BRAND.navy75,
    fontSize: 11,
    textTransform: "capitalize",
  },
  tagTextSelected: {
    color: BRAND.navy,
    fontWeight: "700",
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 12,
    marginTop: 10,
  },
  savedComment: {
    color: BRAND.navy75,
    fontSize: 13,
    marginTop: 12,
    textAlign: "center",
  },
  savedTags: {
    color: BRAND.navy58,
    fontSize: 11,
    marginTop: 8,
    textAlign: "center",
  },
});
