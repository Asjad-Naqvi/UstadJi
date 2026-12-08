import React from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Check } from "lucide-react-native";
import { COLORS } from "../theme/theme";

interface HzServiceDetailsProps {
  diagnosisInspection: boolean;
  onDiagnosisInspectionChange: (selected: boolean) => void;
  description: string;
  onDescriptionChange: (description: string) => void;
}

export const HzServiceDetails: React.FC<HzServiceDetailsProps> = ({
  diagnosisInspection,
  onDiagnosisInspectionChange,
  description,
  onDescriptionChange,
}) => (
  <View style={styles.container}>
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: diagnosisInspection }}
      onPress={() => onDiagnosisInspectionChange(!diagnosisInspection)}
      style={styles.diagnosisOption}
    >
      <View style={[styles.checkbox, diagnosisInspection && styles.checkboxSelected]}>
        {diagnosisInspection && <Check size={14} color="#FFFFFF" />}
      </View>
      <View style={styles.optionText}>
        <Text style={styles.label}>Diagnosis / Inspection</Text>
        <Text style={styles.supportingText}>
          I want the service provider to visit, inspect the issue and identify what needs to be done.
        </Text>
      </View>
    </Pressable>

    <View style={styles.descriptionField}>
      <Text style={styles.label}>Describe the service you need</Text>
      <TextInput
        value={description}
        onChangeText={onDescriptionChange}
        placeholder="Explain the work you need or describe the issue..."
        placeholderTextColor={COLORS.textMuted}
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
  diagnosisOption: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    padding: 14,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  checkbox: {
    width: 21,
    height: 21,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: COLORS.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxSelected: {
    backgroundColor: "#161533",
  },
  optionText: {
    flex: 1,
    gap: 4,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: "#161533",
  },
  supportingText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textSecondary,
  },
  descriptionField: {
    gap: 8,
  },
  input: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    color: COLORS.textPrimary,
    fontSize: 14,
    backgroundColor: "#FFFFFF",
  },
});
