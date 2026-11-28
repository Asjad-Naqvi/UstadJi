import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { ArrowLeft, User, Mail, Phone, Lock, Eye, EyeOff } from "lucide-react-native";
import { COLORS } from "../theme/theme";
import { HzButton, HzChip } from "../components/HzPrimitives";
import { api } from "../services/api";

const NAVY = "#161533";
const GREEN = "#4CAF84";
const BG = "#FAF8F5";
const BORDER = "#E8E3DB";
const MUTED = "#9B9B9B";

const NAME_RE = /^[a-zA-Z\s'\-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^((\+92)|(0092)|(0))?3[0-9]{9}$/;

const TRADES = [
  "Plumber", "Electrician", "HVAC / AC Repair", "Carpenter",
  "Painter", "Cleaner", "Mason", "General Handyman",
];

const SECTORS = [
  "F-6", "F-7", "F-8", "F-10", "F-11",
  "G-6", "G-7", "G-8", "G-9", "G-10", "G-11", "G-13",
  "E-7", "E-11", "I-8", "I-10", "I-14",
  "DHA Phase 1", "DHA Phase 2", "Bahria Town",
];

const BOOKING_PREFS = [
  { id: "AUTO_CONFIRM" as const, label: "Auto-Confirm", desc: "Bookings confirmed automatically" },
  { id: "MANUAL_APPROVAL" as const, label: "Manual Approval", desc: "You review and approve each booking" },
];

interface HzProviderOnboardingScreenProps {
  onBack: () => void;
  onSuccess: (role: "consumer" | "provider" | "admin", user?: any) => void;
}

export const HzProviderOnboardingScreen: React.FC<HzProviderOnboardingScreenProps> = ({
  onBack,
  onSuccess,
}) => {
  // Step 1: Account info
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // Step 2: Professional info
  const [trade, setTrade] = useState("");
  const [experienceYears, setExperienceYears] = useState("");
  const [hourlyRate, setHourlyRate] = useState("");
  const [sectorsCovered, setSectorsCovered] = useState<string[]>([]);
  const [bookingPreference, setBookingPreference] = useState<"AUTO_CONFIRM" | "MANUAL_APPROVAL">("MANUAL_APPROVAL");

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const toggleSector = (s: string) => {
    setSectorsCovered((prev) =>
      prev.includes(s) ? prev.filter((x) => x !== s) : [...prev, s]
    );
  };

  const validateStep1 = (): boolean => {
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

    const rawPhone = phone.replace(/[\s\-()]/g, "");
    if (!rawPhone) {
      e.phone = "Phone number is required";
    } else if (!PHONE_RE.test(rawPhone)) {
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

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = (): boolean => {
    const e: Record<string, string> = {};

    if (!trade) {
      e.trade = "Please select your trade";
    }

    const expNum = parseInt(experienceYears, 10);
    if (!experienceYears.trim()) {
      e.experienceYears = "Experience is required";
    } else if (isNaN(expNum) || expNum < 0 || expNum > 50) {
      e.experienceYears = "Experience must be between 0 and 50 years";
    }

    const rateNum = parseFloat(hourlyRate);
    if (!hourlyRate.trim()) {
      e.hourlyRate = "Hourly rate is required";
    } else if (isNaN(rateNum) || rateNum < 200 || rateNum > 50000) {
      e.hourlyRate = "Rate must be between PKR 200 and 50,000";
    }

    if (sectorsCovered.length === 0) {
      e.sectorsCovered = "Select at least one sector you serve";
    }

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleSubmit = async () => {
    if (!validateStep2()) return;
    try {
      setLoading(true);
      setErrors({});
      const rawPhone = phone.replace(/[\s\-()]/g, "");
      const res = await api.signup({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password,
        phone: rawPhone.startsWith("+92") ? rawPhone : `+92${rawPhone.replace(/^0/, "")}`,
        role: "PROVIDER",
        trade,
        hourlyRate: parseFloat(hourlyRate),
        experienceYears: parseInt(experienceYears, 10),
        sectorsCovered: sectorsCovered.join(","),
        bookingPreference,
      });
      onSuccess("provider", res.user);
    } catch (err: any) {
      setErrors({ submit: err.message || "Registration failed. Please try again." });
    } finally {
      setLoading(false);
    }
  };

  const stepProgress = step === 1 ? "50%" : "100%";

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => { if (step === 2) setStep(1); else onBack(); }}
            style={styles.backBtn}
          >
            <ArrowLeft size={22} color="#1A1A1A" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Provider Registration</Text>
          <View style={{ width: 48 }} />
        </View>

        {/* Progress bar */}
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: stepProgress }]} />
        </View>
        <Text style={styles.stepLabel}>Step {step} of 2 -- {step === 1 ? "Account details" : "Professional info"}</Text>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {step === 1 && (
            <>
              <Text style={styles.heading}>Your Basic Info</Text>
              <Text style={styles.subheading}>Apna naam aur contact details darj karein.</Text>

              {/* Full Name */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Full Name</Text>
                <View style={[styles.fieldBox, errors.fullName ? styles.fieldError : null]}>
                  <User size={20} color={MUTED} />
                  <TextInput style={styles.input} placeholder="e.g. Ustad Tariq Mehmood" placeholderTextColor={MUTED} value={fullName} onChangeText={setFullName} autoCapitalize="words" autoComplete="name" />
                </View>
                {errors.fullName ? <Text style={styles.errorText}>{errors.fullName}</Text> : null}
              </View>

              {/* Email */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Email</Text>
                <View style={[styles.fieldBox, errors.email ? styles.fieldError : null]}>
                  <Mail size={20} color={MUTED} />
                  <TextInput style={styles.input} placeholder="you@example.com" placeholderTextColor={MUTED} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
                </View>
                {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
              </View>

              {/* Phone */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>WhatsApp Number</Text>
                <View style={[styles.fieldBox, errors.phone ? styles.fieldError : null]}>
                  <Phone size={20} color={MUTED} />
                  <TextInput style={styles.input} placeholder="+92 3XX XXXXXXX" placeholderTextColor={MUTED} value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" />
                </View>
                {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
                <Text style={styles.hint}>Customers may contact you on this number.</Text>
              </View>

              {/* Password */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Password</Text>
                <View style={[styles.fieldBox, errors.password ? styles.fieldError : null]}>
                  <Lock size={20} color={MUTED} />
                  <TextInput style={styles.input} placeholder="Min 6 characters" placeholderTextColor={MUTED} value={password} onChangeText={setPassword} secureTextEntry={!showPassword} autoComplete="new-password" />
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
                  <TextInput style={styles.input} placeholder="Re-enter password" placeholderTextColor={MUTED} value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry={!showPassword} />
                </View>
                {errors.confirmPassword ? <Text style={styles.errorText}>{errors.confirmPassword}</Text> : null}
              </View>
            </>
          )}

          {step === 2 && (
            <>
              <Text style={styles.heading}>Professional Details</Text>
              <Text style={styles.subheading}>Apni trade aur service details batayen.</Text>

              {/* Trade */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Trade / Skill</Text>
                <View style={styles.chipWrap}>
                  {TRADES.map((t) => (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setTrade(t)}
                      style={[styles.chip, trade === t ? styles.chipActive : styles.chipInactive]}
                    >
                      <Text style={[styles.chipText, trade === t ? styles.chipTextActive : styles.chipTextInactive]}>{t}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {errors.trade ? <Text style={styles.errorText}>{errors.trade}</Text> : null}
              </View>

              {/* Experience */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Years of Experience</Text>
                <View style={[styles.fieldBox, errors.experienceYears ? styles.fieldError : null]}>
                  <TextInput style={styles.input} placeholder="e.g. 5" placeholderTextColor={MUTED} value={experienceYears} onChangeText={setExperienceYears} keyboardType="number-pad" />
                </View>
                {errors.experienceYears ? <Text style={styles.errorText}>{errors.experienceYears}</Text> : null}
              </View>

              {/* Hourly Rate */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Hourly Rate (PKR)</Text>
                <View style={[styles.fieldBox, errors.hourlyRate ? styles.fieldError : null]}>
                  <Text style={{ fontSize: 15, color: MUTED }}>PKR</Text>
                  <TextInput style={styles.input} placeholder="e.g. 800" placeholderTextColor={MUTED} value={hourlyRate} onChangeText={setHourlyRate} keyboardType="number-pad" />
                </View>
                {errors.hourlyRate ? <Text style={styles.errorText}>{errors.hourlyRate}</Text> : null}
              </View>

              {/* Sectors Covered */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Sectors You Serve</Text>
                <View style={styles.chipWrap}>
                  {SECTORS.map((s) => (
                    <TouchableOpacity
                      key={s}
                      onPress={() => toggleSector(s)}
                      style={[styles.chip, sectorsCovered.includes(s) ? styles.chipActive : styles.chipInactive]}
                    >
                      <Text style={[styles.chipText, sectorsCovered.includes(s) ? styles.chipTextActive : styles.chipTextInactive]}>{s}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                {sectorsCovered.length > 0 && (
                  <Text style={styles.chipCount}>{sectorsCovered.length} sector{sectorsCovered.length !== 1 ? "s" : ""} selected</Text>
                )}
                {errors.sectorsCovered ? <Text style={styles.errorText}>{errors.sectorsCovered}</Text> : null}
              </View>

              {/* Booking Preference */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Booking Preference</Text>
                {BOOKING_PREFS.map((bp) => (
                  <TouchableOpacity
                    key={bp.id}
                    onPress={() => setBookingPreference(bp.id)}
                    style={[
                      styles.prefCard,
                      bookingPreference === bp.id ? styles.prefCardActive : styles.prefCardInactive,
                    ]}
                  >
                    <Text style={[styles.prefLabel, bookingPreference === bp.id && { color: "#FFFFFF" }]}>
                      {bp.label}
                    </Text>
                    <Text style={[styles.prefDesc, bookingPreference === bp.id && { color: "rgba(255,255,255,0.65)" }]}>
                      {bp.desc}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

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
            label={step === 1 ? "Next" : loading ? "Creating account..." : "Create Provider Account"}
            onPress={step === 1 ? handleNext : handleSubmit}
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
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: BORDER,
  },
  backBtn: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  headerTitle: { flex: 1, textAlign: "center", fontSize: 17, fontWeight: "600", color: "#1A1A1A" },
  progressTrack: { height: 4, backgroundColor: "#F0EDE8", flexDirection: "row" },
  progressFill: { height: "100%", backgroundColor: NAVY, borderRadius: 2 },
  stepLabel: { fontSize: 11, color: MUTED, paddingHorizontal: 16, paddingTop: 8 },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  heading: { fontSize: 22, fontWeight: "700", color: "#1A1A1A", lineHeight: 28 },
  subheading: { fontSize: 14, color: MUTED, marginTop: 4, lineHeight: 20, marginBottom: 20 },
  fieldGroup: { marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "600", color: "#1A1A1A", marginBottom: 6 },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 52,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: BORDER,
    paddingHorizontal: 14,
    gap: 10,
  },
  fieldError: { borderColor: "#DC2626" },
  input: { flex: 1, fontSize: 15, color: "#1A1A1A" },
  hint: { fontSize: 11, color: MUTED, marginTop: 4 },
  errorText: { fontSize: 12, color: "#DC2626", marginTop: 4 },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    borderWidth: 1,
  },
  chipActive: { backgroundColor: NAVY, borderColor: NAVY },
  chipInactive: { backgroundColor: "#FFFFFF", borderColor: BORDER },
  chipText: { fontSize: 13, fontWeight: "600" },
  chipTextActive: { color: "#FFFFFF" },
  chipTextInactive: { color: NAVY },
  chipCount: { fontSize: 12, color: GREEN, fontWeight: "500", marginTop: 6 },
  prefCard: {
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1.5,
  },
  prefCardActive: { backgroundColor: NAVY, borderColor: NAVY },
  prefCardInactive: { backgroundColor: "#FFFFFF", borderColor: BORDER },
  prefLabel: { fontSize: 15, fontWeight: "600", color: "#1A1A1A" },
  prefDesc: { fontSize: 12, color: MUTED, marginTop: 2 },
  submitError: { backgroundColor: "#FEE2E2", borderRadius: 12, padding: 12, marginTop: 8 },
  submitErrorText: { fontSize: 13, color: "#DC2626", textAlign: "center" },
  ctaBar: { paddingHorizontal: 20, paddingBottom: 24, paddingTop: 12, backgroundColor: "#FFFFFF", borderTopWidth: 1, borderTopColor: BORDER },
});
