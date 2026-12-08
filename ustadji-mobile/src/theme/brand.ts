export const BRAND = {
  navy: "#0A192F",
  ice: "#DCEBFF",
  white: "#FFFFFF",
  navy75: "rgba(10, 25, 47, 0.75)",
  navy58: "rgba(10, 25, 47, 0.58)",
  navy14: "rgba(10, 25, 47, 0.14)",
  navy08: "rgba(10, 25, 47, 0.08)",
  white75: "rgba(255, 255, 255, 0.75)",
  white58: "rgba(255, 255, 255, 0.58)",
  white20: "rgba(255, 255, 255, 0.2)",
  ice50: "rgba(220, 235, 255, 0.5)",
  ice35: "rgba(220, 235, 255, 0.35)",
} as const;

export type BrandColor = (typeof BRAND)[keyof typeof BRAND];
