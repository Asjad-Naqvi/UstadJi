import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { BRAND } from "../theme/brand";

interface HzServiceDetailsProps {
  description: string;
  onDescriptionChange: (description: string) => void;
}

export const HzServiceDetails: React.FC<HzServiceDetailsProps> = ({
  description,
  onDescriptionChange,
}) => (
  <View style={styles.container}>
    <View style={styles.descriptionField}>
      <Text style={styles.label}>Describe the service you need (optional)</Text>
      <TextInput
        value={description}
        onChangeText={onDescriptionChange}
        placeholder="Explain the work you need or describe the issue..."
        placeholderTextColor={BRAND.navy58}
        multiline
        textAlignVertical="top"
        style={styles.input}
        maxLength={2000}
      />
    </View>
  </View>
);

const styles = StyleSheet.create({
  container: {
    gap: 14,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: BRAND.navy,
  },
  descriptionField: {
    gap: 8,
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    borderRadius: 12,
    padding: 12,
    color: BRAND.navy,
    fontSize: 14,
    backgroundColor: BRAND.white,
  },
});
