const REVIEW_TAG_LABELS: Record<string, string> = {
  professional: "Professional",
  "on-time": "On Time",
  "quality-work": "Quality Work",
  "good-communication": "Good Communication",
  "good-value": "Good Value",
  "clean-work": "Clean Work",
  punctual: "Punctual",
  "clear-instructions": "Clear Instructions",
  respectful: "Respectful",
  "smooth-payment": "Smooth Payment",
};

export function formatReviewTag(tag: string): string {
  return (
    REVIEW_TAG_LABELS[tag.toLowerCase()] ??
    tag.replace(/-/g, " ").replace(/\b\w/g, (character) => character.toUpperCase())
  );
}
