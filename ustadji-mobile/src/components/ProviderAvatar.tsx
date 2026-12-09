import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { BRAND } from "../theme/brand";

interface ProviderAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  size?: number;
}

const AvatarImage: React.FC<{ uri: string; size: number; onError: () => void }> = ({
  uri,
  size,
  onError,
}) => (
  <Image
    source={{ uri }}
    onError={onError}
    style={{ width: size, height: size, borderRadius: size / 2 }}
    accessibilityLabel="Provider profile photo"
  />
);

export const ProviderAvatar: React.FC<ProviderAvatarProps> = ({
  name,
  avatarUrl,
  size = 48,
}) => {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const initial = name?.trim().charAt(0).toUpperCase() || "?";
  const imageUri = avatarUrl?.trim();

  if (imageUri && failedUrl !== imageUri) {
    return (
      <AvatarImage
        key={imageUri}
        uri={imageUri}
        size={size}
        onError={() => setFailedUrl(imageUri)}
      />
    );
  }

  return (
    <View
      style={[
        styles.container,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
      accessibilityRole="image"
      accessibilityLabel={`${name?.trim() || "Provider"} avatar`}
    >
      <Text style={[styles.initial, { fontSize: Math.round(size * 0.46) }]}>{initial}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND.ice,
  },
  initial: {
    color: BRAND.navy,
    fontWeight: "800",
  },
});
