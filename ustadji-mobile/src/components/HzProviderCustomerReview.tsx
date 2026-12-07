import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Star } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton } from "./HzPrimitives";
import { api, Review } from "../services/api";
import { formatReviewTag } from "../services/review-tags";

interface HzProviderCustomerReviewProps {
  bookingId: string;
  review?: Review | null;
  onSubmitted?: (review: Review) => void;
}

const CUSTOMER_REVIEW_TAGS = [
  { label: "Punctual", value: "punctual" },
  { label: "Clear Instructions", value: "clear-instructions" },
  { label: "Respectful", value: "respectful" },
  { label: "Smooth Payment", value: "smooth-payment" },
];

export const HzProviderCustomerReview: React.FC<HzProviderCustomerReviewProps> = ({
  bookingId,
  review,
  onSubmitted,
}) => {
  const [submittedReview, setSubmittedReview] = useState<{
    bookingId: string;
    review: Review;
  } | null>(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savedReview =
    review ?? (submittedReview?.bookingId === bookingId ? submittedReview.review : null);

  const toggleTag = (tag: string) => {
    setTags((current) =>
      current.includes(tag) ? current.filter((value) => value !== tag) : [...current, tag]
    );
  };

  const submitReview = async () => {
    if (submitting || savedReview) return;
    if (rating < 1 || rating > 5) {
      setError("Please select a star rating from 1 to 5 before submitting.");
      return;
    }
    try {
      setSubmitting(true);
      setError(null);
      const createdReview = await api.createReview({
        bookingId,
        rating,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
        tags,
      });
      setSubmittedReview({ bookingId, review: createdReview });
      onSubmitted?.(createdReview);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit your review");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Your Rating for Customer</Text>
      {savedReview ? (
        <>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                size={18}
                color={star <= savedReview.rating ? "#FFC107" : "#E8E3DB"}
                fill={star <= savedReview.rating ? "#FFC107" : "transparent"}
              />
            ))}
            <Text style={styles.ratingText}>{savedReview.rating}/5</Text>
          </View>
          {savedReview.comment ? <Text style={styles.comment}>{savedReview.comment}</Text> : null}
          {savedReview.tags.length > 0 ? (
            <Text style={styles.tags}>{savedReview.tags.map(formatReviewTag).join(" · ")}</Text>
          ) : null}
        </>
      ) : (
        <>
          <Text style={styles.subtitle}>Share how the booking went.</Text>
          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                accessibilityRole="button"
                accessibilityLabel={`${star} star${star === 1 ? "" : "s"}`}
                disabled={submitting}
                onPress={() => setRating(star)}
              >
                <Star
                  size={24}
                  color={star <= rating ? "#FFC107" : "#E8E3DB"}
                  fill={star <= rating ? "#FFC107" : "transparent"}
                />
              </TouchableOpacity>
            ))}
          </View>
          {rating === 0 ? (
            <Text style={styles.ratingHint}>Select 1–5 stars to enable submission.</Text>
          ) : null}
          <TextInput
            style={styles.input}
            placeholder="Optional comment"
            value={comment}
            onChangeText={setComment}
            multiline
            maxLength={2000}
            editable={!submitting}
          />
          <View style={styles.tagList}>
            {CUSTOMER_REVIEW_TAGS.map((tag) => {
              const selected = tags.includes(tag.value);
              return (
                <TouchableOpacity
                  key={tag.value}
                  style={[styles.tag, selected && styles.selectedTag]}
                  disabled={submitting || rating === 0}
                  onPress={() => toggleTag(tag.value)}
                >
                  <Text style={[styles.tagText, selected && styles.selectedTagText]}>
                    {tag.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <HzButton
            label={submitting ? "Submitting…" : "Submit Customer Rating"}
            disabled={submitting}
            onPress={() => void submitReview()}
            style={styles.submitButton}
          />
        </>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    borderTopWidth: 1,
    borderTopColor: "#EEEAE3",
    marginTop: 12,
    paddingTop: 10,
  },
  heading: { color: COLORS.navy, fontSize: 12, fontWeight: "700" },
  subtitle: { color: "#777777", fontSize: 11, marginTop: 4 },
  ratingHint: { color: "#777777", fontSize: 11, marginTop: 5 },
  stars: { flexDirection: "row", alignItems: "center", gap: 5, marginTop: 8 },
  ratingText: { color: COLORS.navy, fontSize: 12, fontWeight: "700", marginLeft: 3 },
  comment: { color: "#444444", fontSize: 12, marginTop: 7, lineHeight: 17 },
  tags: { color: COLORS.green, fontSize: 11, marginTop: 7 },
  input: {
    minHeight: 64,
    borderWidth: 1,
    borderColor: "#E8E3DB",
    borderRadius: 8,
    padding: 9,
    marginTop: 10,
    color: COLORS.navy,
    textAlignVertical: "top",
  },
  tagList: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 9 },
  tag: {
    borderWidth: 1,
    borderColor: "#E8E3DB",
    borderRadius: 16,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  selectedTag: { borderColor: COLORS.green, backgroundColor: "rgba(76, 175, 132, 0.12)" },
  tagText: { color: "#555555", fontSize: 11 },
  selectedTagText: { color: COLORS.green, fontWeight: "700" },
  error: { color: "#DC2626", fontSize: 12, marginTop: 8 },
  submitButton: { marginTop: 10 },
});
