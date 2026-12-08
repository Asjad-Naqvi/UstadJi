import React from "react";
import { StyleSheet, View } from "react-native";
import type { LucideIcon } from "lucide-react-native";
import { BRAND } from "../theme/brand";
import type { BrandColor } from "../theme/brand";

type BrandIconVariant = "badge" | "inverse" | "inline";

interface BrandIconProps {
  icon: LucideIcon;
  size?: number;
  containerSize?: number;
  variant?: BrandIconVariant;
  color?: BrandColor;
}

export const BrandIcon: React.FC<BrandIconProps> = ({
  icon: Icon,
  size = 20,
  containerSize,
  variant = "badge",
  color,
}) => {
  const iconColor = color ?? (variant === "inverse" ? BRAND.white : BRAND.navy);
  const iconElement = <Icon size={size} color={iconColor} strokeWidth={2} />;

  if (variant === "inline") return iconElement;

  return (
    <View
      style={[
        styles.container,
        { width: containerSize ?? size + 24, height: containerSize ?? size + 24 },
        variant === "inverse" ? styles.inverse : styles.badge,
      ]}
    >
      {iconElement}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
  },
  badge: {
    backgroundColor: BRAND.ice,
  },
  inverse: {
    backgroundColor: BRAND.navy,
  },
});
