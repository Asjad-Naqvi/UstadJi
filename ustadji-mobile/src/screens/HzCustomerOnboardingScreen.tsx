import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { ArrowLeft, User, Mail, Phone, Lock, Eye, EyeOff, MapPin } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { api } from "../services/api";
import { normalizePakistanPhone } from "../services/phone";
import { BRAND } from "../theme/brand";

const NAVY = BRAND.navy;
const BG = BRAND.white;
const BORDER = BRAND.navy14;
const MUTED = BRAND.navy58;

const NAME_RE = /^[a-zA-Z\s'\-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+923[0-9]{9}$/;

const SECTORS = [
  "F-6", "F-7", "F-8", "F-10", "F-11",
  "G-6", "G-7", "G-8", "G-9", "G-10", "G-11", "G-13",
  "E-7", "E-11", "I-8", "I-10", "I-14",
  "DHA Phase 1", "DHA Phase 2", "Bahria Town",
];

interface HzCustomerOnboardingScreenProps {
  onBack: () => void;
  onSuccess: (role: "consumer" | "provider" | "admin", user?: any) => void;
}

export const HzCustomerOnboardingScreen: React.FC<HzCustomerOnboardingScreenProps> = ({
  onBack,
  onSuccess,
}) => {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [city, setCity] = useState("Islamabad");
  const [sector, setSector] = useState("");
  const [address, setAddress] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const e: Record<string, string> = {};

    if (!fullName.trim()) {
      e.fullName = "Full name is required";
    } else if (fullName.trim().length < 2) {
      e.fullName = "Name must be at least 2 characters";
    } else if (fullName.trim().length > 60) {
      e.fullName = "Name must be at most 60 characters";
    } else if (!NAME_RE.test(fullName.trim())) {
      e.fullName = "Name can only contain letters, spaces, hyphens, and apostrophes";
    }

    if (!email.trim()) {
      e.email = "Email is required";
    } else if (!EMAIL_RE.test(email.trim())) {
      e.email = "Please enter a valid email address";
    }

    const normalizedPhone = normalizePakistanPhone(phone);
    if (!phone.trim()) {
      e.phone = "Phone number is required";
    } else if (!PHONE_RE.test(normalizedPhone)) {
      e.phone = "Enter a valid Pakistani mobile number (e.g. 03001234567)";
    }

    if (!password) {
      e.password = "Password is required";
    } else if (password.length < 6) {
      e.password = "Password must be at least 6 characters";
    }

    if (password !== confirmPassword) {
      e.confirmPassword = "Passwords do not match";
    }

    if (!city.trim()) {
      e.city = "City is required";
    }

    if (!sector) {
      e.sector = "Please select your sector";
    }

    if (!address.trim()) {
      e.address = "Address is required";
    } else if (address.trim().length < 5) {
      e.address = "Please enter a complete street/house address";
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) return;
    try {
      setLoading(true);
      setErrors({});
      const res = await api.signup({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: normalizePakistanPhone(phone),
        role: "CUSTOMER",
        city: city.trim(),
        sector,
        address: address.trim(),
      });
      onSuccess("consumer", res.user);
    } catch (err: any) {
      setErrors({ submit: err.message || "Registration failed. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity onPress={onBack} style={styles.backBtn}>
            <ArrowLeft size={22} color={BRAND.navy} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Customer Registration</Text>
          <View style={{ width: 48 }} />
        </View>

        {/* Progress bar -- step 1 of 1 */}
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: "100%" }]} />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.heading}>Create your account</Text>
          <Text style={styles.subheading}>
            Fill in your details to get started with Ustaad G.
          </Text>

          {/* Full Name */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Full Name</Text>
            <View style={[styles.fieldBox, errors.fullName ? styles.fieldError : null]}>
              <User size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="e.g. Sana Malik"
                placeholderTextColor={MUTED}
                value={fullName}
                onChangeText={setFullName}
                autoCapitalize="words"
                autoComplete="name"
              />
            </View>
            {errors.fullName ? <Text style={styles.errorText}>{errors.fullName}</Text> : null}
          </View>

          {/* Email */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Email</Text>
            <View style={[styles.fieldBox, errors.email ? styles.fieldError : null]}>
              <Mail size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="you@example.com"
                placeholderTextColor={MUTED}
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
              />
            </View>
            {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
          </View>

          {/* Phone */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Phone Number</Text>
            <View style={[styles.fieldBox, errors.phone ? styles.fieldError : null]}>
              <Phone size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="+92 3XX XXXXXXX"
                placeholderTextColor={MUTED}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                autoComplete="tel"
              />
            </View>
            {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
          </View>

          {/* Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Password</Text>
            <View style={[styles.fieldBox, errors.password ? styles.fieldError : null]}>
              <Lock size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="Min 6 characters"
                placeholderTextColor={MUTED}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)}>
                {showPassword ? <EyeOff size={20} color={MUTED} /> : <Eye size={20} color={MUTED} />}
              </TouchableOpacity>
            </View>
            {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
          </View>

          {/* Confirm Password */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Confirm Password</Text>
            <View style={[styles.fieldBox, errors.confirmPassword ? styles.fieldError : null]}>
              <Lock size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="Re-enter password"
                placeholderTextColor={MUTED}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
              />
            </View>
            {errors.confirmPassword ? <Text style={styles.errorText}>{errors.confirmPassword}</Text> : null}
          </View>

          {/* City */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>City</Text>
            <View style={[styles.fieldBox, errors.city ? styles.fieldError : null]}>
              <MapPin size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="e.g. Islamabad"
                placeholderTextColor={MUTED}
                value={city}
                onChangeText={setCity}
                autoCapitalize="words"
              />
            </View>
            {errors.city ? <Text style={styles.errorText}>{errors.city}</Text> : null}
          </View>

          {/* Sector picker */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Sector (Islamabad)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
              <View style={styles.chipRow}>
                {SECTORS.map((s) => (
                  <TouchableOpacity
                    key={s}
                    onPress={() => setSector(s)}
                    style={[
                      styles.chip,
                      sector === s ? styles.chipActive : styles.chipInactive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sector === s ? styles.chipTextActive : styles.chipTextInactive,
                      ]}
                    >
                      {s}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
            {errors.sector ? <Text style={styles.errorText}>{errors.sector}</Text> : null}
          </View>

          {/* Address */}
          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Street / House Address</Text>
            <View style={[styles.fieldBox, errors.address ? styles.fieldError : null]}>
              <MapPin size={20} color={MUTED} />
              <TextInput
                style={styles.input}
                placeholder="e.g. House 14, Street 6, F-7/2"
                placeholderTextColor={MUTED}
                value={address}
                onChangeText={setAddress}
                autoCapitalize="sentences"
              />
            </View>
            {errors.address ? <Text style={styles.errorText}>{errors.address}</Text> : null}
          </View>

          {/* Submit error */}
          {errors.submit ? (
            <View style={styles.submitError}>
              <Text style={styles.submitErrorText}>{errors.submit}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* CTA */}
        <View style={styles.ctaBar}>
          <HzButton
            label={loading ? "Creating account..." : "Create Account"}
            onPress={handleSubmit}
            disabled={loading}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: BG },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: BRAND.white,
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  backBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: 17,
    fontWeight: "600",
    color: BRAND.navy,
  },
  progressTrack: { height: 3, backgroundColor: BRAND.ice },
  progressFill: { height: "100%", backgroundColor: NAVY, borderRadius: 2 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  heading: { fontSize: 22, fontWeight: "700", color: BRAND.navy, lineHeight: 28 },
  subheading: { fontSize: 14, color: MUTED, marginTop: 4, lineHeight: 20, marginBottom: 20 },
  fieldGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "600", color: BRAND.navy, marginBottom: 6 },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 52,
    borderRadius: 12,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    gap: 10,
  },
  fieldError: { borderColor: BRAND.navy, backgroundColor: BRAND.ice },
  input: { flex: 1, fontSize: 15, color: BRAND.navy },
  errorText: { fontSize: 12, color: BRAND.navy, marginTop: 4 },
  chipRow: { flexDirection: "row", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipActive: { backgroundColor: NAVY, borderColor: NAVY },
  chipInactive: { backgroundColor: BRAND.white, borderColor: BORDER },
  chipText: { fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: BRAND.white },
  chipTextInactive: { color: NAVY },
  submitError: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  submitErrorText: { fontSize: 13, color: BRAND.navy, textAlign: "center" },
  ctaBar: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12, backgroundColor: BRAND.white, borderTopWidth: 1, borderTopColor: BORDER },
});
