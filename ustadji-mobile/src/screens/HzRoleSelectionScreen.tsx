import React, { useState } from "react";
import { Image, View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { ShoppingBag, Wrench, ChevronRight, ArrowLeft } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { BRAND } from "../theme/brand";

interface HzRoleSelectionScreenProps {
  onSelect: (role: "consumer" | "provider") => void;
  onBack: () => void;
}

export const HzRoleSelectionScreen: React.FC<HzRoleSelectionScreenProps> = ({
  onSelect,
  onBack,
}) => {
  const [selected, setSelected] = useState<"consumer" | "provider" | null>(null);

  const CARDS = [
    {
      id: "consumer" as const,
      Icon: ShoppingBag,
      title: "I need a service",
      description: "Find trusted providers for home and cleaning services in Islamabad.",
    },
    {
      id: "provider" as const,
      Icon: Wrench,
      title: "I offer services",
      description: "Register as a provider and receive job requests from consumers.",
    },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Top back & logo mark */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={onBack} style={{ padding: 4 }}>
          <ArrowLeft size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <Image source={require("../../assets/brand-logo.png")} style={styles.brandLogo} resizeMode="contain" accessibilityLabel="Ustaad G" />
      </View>

      <Text style={styles.heading}>Let&apos;s get started</Text>
      <Text style={styles.subheading}>How will you be using Ustaad G?</Text>

      {/* Role Cards */}
      <View style={styles.cardsList}>
        {CARDS.map(({ id, Icon, title, description }) => {
          const isSelected = selected === id;
          return (
            <TouchableOpacity
              key={id}
              activeOpacity={0.85}
              onPress={() => setSelected(id)}
              style={[
                styles.card,
                isSelected ? styles.cardSelected : styles.cardUnselected,
              ]}
            >
              <View style={styles.cardHeader}>
                <BrandIcon icon={Icon} variant={isSelected ? "inverse" : "badge"} size={24} />
                <BrandIcon
                  icon={ChevronRight}
                  variant="inline"
                  size={20}
                  color={isSelected ? BRAND.white : BRAND.navy58}
                />
              </View>

              <Text style={[styles.cardTitle, isSelected && { color: BRAND.white }]}>{title}</Text>
              <Text style={[styles.cardDesc, isSelected && { color: BRAND.white75 }]}>{description}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <View style={{ marginTop: 32 }}>
        <HzButton
          label="Continue"
          disabled={!selected}
          onPress={() => {
            if (selected) onSelect(selected);
          }}
        />
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BRAND.white,
  },
  content: {
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 40,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  brandLogo: { width: 56, height: 42 },
  heading: {
    fontSize: 24,
    fontWeight: "700",
    color: BRAND.navy,
    lineHeight: 30,
  },
  subheading: {
    fontSize: 14,
    color: BRAND.navy75,
    marginTop: 4,
    lineHeight: 20,
  },
  cardsList: {
    gap: 14,
    marginTop: 24,
  },
  card: {
    borderRadius: 16,
    padding: 20,
    minHeight: 150,
  },
  cardUnselected: {
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  cardSelected: {
    backgroundColor: BRAND.navy,
    borderWidth: 2,
    borderColor: BRAND.navy,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: BRAND.navy,
  },
  cardDesc: {
    fontSize: 13,
    color: BRAND.navy75,
    marginTop: 6,
    lineHeight: 18,
  },
});
