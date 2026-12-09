import React, { useState } from "react";
import {
  Image, View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
} from "react-native";
import { Phone, Lock, Eye, EyeOff } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { BrandIcon } from "../components/BrandIcon";
import { BRAND } from "../theme/brand";
import { api } from "../services/api";
import { normalizePakistanPhone } from "../services/phone";

interface HzLoginScreenProps {
  onLoginSuccess: (role: "consumer" | "provider" | "admin", user?: any) => void;
  onRegister: () => void;
  onRoleSelect: () => void;
}

const CONSUMER_PROFILES = [
  { name: "Zain Khan", phone: "+92 300 5551234", email: "zain@ustadji.pk", sector: "F-7/2" },
  { name: "Ayesha Malik", phone: "+92 300 5555678", email: "ayesha@ustadji.pk", sector: "G-11/1" },
  { name: "Hamza Abbasi", phone: "+92 300 5559900", email: "hamza@ustadji.pk", sector: "E-11/3" },
  { name: "Fatima Zahra", phone: "+92 300 5557788", email: "fatima@ustadji.pk", sector: "F-10/2" },
];

const PROVIDER_PROFILES = [
  { name: "Ustad Tariq Mehmood", trade: "Plumber (Manual 30m)", phone: "+92 333 1112233", email: "tariq@ustadji.pk" },
  { name: "Ustad Rashid Ali", trade: "HVAC (Auto-Confirm)", phone: "+92 333 4445566", email: "rashid@ustadji.pk" },
  { name: "Ustad Bilal Ahmad", trade: "Electrician (Manual 30m)", phone: "+92 333 7778899", email: "bilal@ustadji.pk" },
  { name: "Ustad Muhammad Aslam", trade: "Carpenter (Manual 30m)", phone: "+92 333 2221100", email: "aslam@ustadji.pk" },
  { name: "Ustad Noman Qureshi", trade: "Painter (Auto-Confirm)", phone: "+92 333 8884422", email: "noman@ustadji.pk" },
];

export const HzLoginScreen: React.FC<HzLoginScreenProps> = ({
  onLoginSuccess,
  onRegister,
  onRoleSelect,
}) => {
  const [selectedRole, setSelectedRole] = useState<"consumer" | "provider" | "admin">("consumer");
  const [selectedConsumerIndex, setSelectedConsumerIndex] = useState(0);
  const [selectedProviderIndex, setSelectedProviderIndex] = useState(0);
  const [phone, setPhone] = useState(CONSUMER_PROFILES[0].phone);
  const [password, setPassword] = useState("password123");
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resetVisible, setResetVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [resetCode, setResetCode] = useState("");
  const [resetNewPassword, setResetNewPassword] = useState("");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  const handleRoleChange = (role: "consumer" | "provider" | "admin") => {
    setSelectedRole(role);
    setErrorMsg(null);
    if (role === "consumer") {
      setPhone(CONSUMER_PROFILES[selectedConsumerIndex].phone);
      setPassword("password123");
    } else if (role === "provider") {
      setPhone(PROVIDER_PROFILES[selectedProviderIndex].phone);
      setPassword("password123");
    } else {
      setPhone("admin@ustadji.pk");
      setPassword("adminpassword");
    }
  };

  const handleSelectConsumer = (index: number) => {
    setSelectedConsumerIndex(index);
    setPhone(CONSUMER_PROFILES[index].phone);
    setPassword("password123");
  };

  const handleSelectProvider = (index: number) => {
    setSelectedProviderIndex(index);
    setPhone(PROVIDER_PROFILES[index].phone);
    setPassword("password123");
  };

  const handleLogin = async () => {
    setErrorMsg(null);
    const identifier = phone.trim();

    if (!identifier) {
      setErrorMsg("Please enter your email or phone number.");
      return;
    }

    if (!password) {
      setErrorMsg("Please enter your password.");
      return;
    }

    if (password.length < 6) {
      setErrorMsg("Password must be at least 6 characters.");
      return;
    }

    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const strippedPhone = identifier.replace(/[\s\-()]/g, "");
    let loginEmail = "";
    if (identifier.includes("@")) {
      if (!emailRe.test(identifier)) {
        setErrorMsg("Please enter a valid email address.");
        return;
      }
      loginEmail = identifier.toLowerCase();
    } else if (/^\+923[0-9]{9}$/.test(normalizePakistanPhone(strippedPhone))) {
      const normalizedPhone = normalizePakistanPhone(strippedPhone);
      const consumer = CONSUMER_PROFILES.find(
        (profile) => normalizePakistanPhone(profile.phone) === normalizedPhone
      );
      const provider = PROVIDER_PROFILES.find(
        (profile) => normalizePakistanPhone(profile.phone) === normalizedPhone
      );
      if (consumer) loginEmail = consumer.email;
      else if (provider) loginEmail = provider.email;
      else {
        setErrorMsg("No account was found for that phone number. Enter your registered email address instead.");
        return;
      }
    } else {
      setErrorMsg("Enter a valid email address or Pakistani mobile number (e.g. +92 300 1234567).");
      return;
    }

    try {
      setLoading(true);
      const res = await api.login(loginEmail, password);
      const role = res.user?.role === "ADMIN" ? "admin" : res.user?.role === "PROVIDER" ? "provider" : "consumer";
      onLoginSuccess(role, res.user);
    } catch (err: any) {
      setErrorMsg(err?.message || "Invalid email or password. Please check your credentials and connection.");
    } finally {
      setLoading(false);
    }
  };

  const openPasswordReset = () => {
    setResetEmail("");
    setCodeSent(false);
    setResetCode("");
    setResetNewPassword("");
    setResetError(null);
    setResetSuccess(null);
    setResetVisible(true);
  };

  const closePasswordReset = () => {
    setResetVisible(false);
    setResetError(null);
    setResetSuccess(null);
  };

  const handlePasswordReset = async () => {
    setResetError(null);
    setResetSuccess(null);
    const email = resetEmail.trim().toLowerCase();


    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setResetError("Enter the email address registered to your account.");
      return;
    }
    if (codeSent && !/^[0-9]{6}$/.test(resetCode)) {
      setResetError("Enter the six-digit code sent to your email.");
      return;
    }
    if (codeSent && resetNewPassword.length < 8) {
      setResetError("Your new password must be at least 8 characters.");
      return;
    }

    try {
      setResetLoading(true);
      if (!codeSent) {
        await api.requestPasswordReset(email);
        setCodeSent(true);
        return;
      }
      const result = await api.resetPassword({
        email,
        code: resetCode,
        newPassword: resetNewPassword,
      });
      setPhone(email);
      setResetCode("");
      setResetNewPassword("");
      setPassword("");
      setResetSuccess(result.message || "Password reset successfully. You can now sign in.");
    } catch (error) {
      setResetError(
        error instanceof Error ? error.message : "Could not reset your password. Please try again."
      );
    } finally {
      setResetLoading(false);
    }
  };

  const subtitle =
    selectedRole === "consumer"
      ? "Sign in to book services and track your requests."
      : selectedRole === "provider"
        ? "Sign in to manage your jobs, schedule, and dashboard."
        : "Sign in to monitor platform operations and users.";

  return (
    <>
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Image
          source={require("../../assets/brand-logo.png")}
          style={styles.brandLogo}
          resizeMode="contain"
          accessibilityLabel="Ustaad G"
        />
        <Text style={styles.brandTitle}>Ustaad G</Text>
      </View>

      {/* Heading */}
      <Text style={styles.heading}>Welcome Back</Text>
      <Text style={styles.subheading}>{subtitle}</Text>

      {/* ROLE SELECTION TABS */}
      <View style={styles.roleGroup}>
        <TouchableOpacity
          style={[styles.roleTab, selectedRole === "consumer" && styles.roleTabActive]}
          onPress={() => handleRoleChange("consumer")}
          activeOpacity={0.8}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.roleTabText, selectedRole === "consumer" && styles.roleTabTextActive]}
          >
            Consumer
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.roleTab, selectedRole === "provider" && styles.roleTabActive]}
          onPress={() => handleRoleChange("provider")}
          activeOpacity={0.8}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.roleTabText, selectedRole === "provider" && styles.roleTabTextActive]}
          >
            Service Provider
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.roleTab, selectedRole === "admin" && styles.roleTabActive]}
          onPress={() => handleRoleChange("admin")}
          activeOpacity={0.8}
        >
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            style={[styles.roleTabText, selectedRole === "admin" && styles.roleTabTextActive]}
          >
            Admin
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.fields}>
        <View style={styles.field}>
          <Text style={styles.inputLabel}>Email or phone number</Text>
          <View style={styles.fieldBox}>
            <BrandIcon icon={Phone} variant="inline" size={20} color={BRAND.navy58} />
            <TextInput
              style={styles.textInput}
              placeholder="Email or +92 3XX XXXXXXX"
              placeholderTextColor={BRAND.navy58}
              value={phone}
              onChangeText={(v) => { setPhone(v); setErrorMsg(null); }}
              keyboardType="email-address"
              autoCapitalize="none"
            />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.inputLabel}>Password</Text>
          <View style={styles.fieldBox}>
            <BrandIcon icon={Lock} variant="inline" size={20} color={BRAND.navy58} />
            <TextInput
              style={styles.textInput}
              placeholder="Password"
              placeholderTextColor={BRAND.navy58}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              <BrandIcon
                icon={showPassword ? EyeOff : Eye}
                variant="inline"
                size={20}
                color={BRAND.navy58}
              />
            </TouchableOpacity>
          </View>
        </View>

        {/* Forgot password */}
        <TouchableOpacity style={styles.forgotBtn} onPress={openPasswordReset}>
          <Text style={styles.forgotText}>Forgot password?</Text>
        </TouchableOpacity>
      </View>

      {errorMsg && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {/* CTA Button */}
      <View style={{ marginTop: 20 }}>
        <HzButton
          label={loading ? "Logging in..." : `Log In as ${selectedRole === "consumer" ? "Consumer" : selectedRole === "provider" ? "Provider" : "Admin"}`}
          onPress={handleLogin}
          disabled={loading}
          style={styles.loginButton}
        />
      </View>

      {/* Footer link */}
      <View style={styles.footerRow}>
        <Text style={styles.footerText}>New to Ustaad G? </Text>
        <TouchableOpacity onPress={onRoleSelect}>
          <Text style={styles.footerLink}>Select Role & Register</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.demoSection}>
        <TouchableOpacity
          style={styles.demoToggle}
          onPress={() => setShowDemoAccounts((visible) => !visible)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityState={{ expanded: showDemoAccounts }}
        >
          <Text style={styles.demoToggleText}>
            Demo Accounts {showDemoAccounts ? "▴" : "▾"}
          </Text>
        </TouchableOpacity>

        {showDemoAccounts && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.demoChips}
          >
            {selectedRole === "consumer" &&
              CONSUMER_PROFILES.map((profile, index) => (
                <TouchableOpacity
                  key={profile.email}
                  onPress={() => handleSelectConsumer(index)}
                  style={[
                    styles.demoChip,
                    selectedConsumerIndex === index && styles.demoChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.demoChipText,
                      selectedConsumerIndex === index && styles.demoChipTextActive,
                    ]}
                  >
                    {profile.name} ({profile.sector})
                  </Text>
                </TouchableOpacity>
              ))}

            {selectedRole === "provider" &&
              PROVIDER_PROFILES.map((profile, index) => (
                <TouchableOpacity
                  key={profile.email}
                  onPress={() => handleSelectProvider(index)}
                  style={[
                    styles.demoChip,
                    selectedProviderIndex === index && styles.demoChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.demoChipText,
                      selectedProviderIndex === index && styles.demoChipTextActive,
                    ]}
                  >
                    {profile.name.split(" ")[1]} • {profile.trade.split(" ")[0]}
                  </Text>
                </TouchableOpacity>
              ))}

            {selectedRole === "admin" && (
              <View style={[styles.demoChip, styles.demoChipActive]}>
                <Text style={styles.demoChipTextActive}>Ustaad G Admin Portal</Text>
              </View>
            )}
          </ScrollView>
        )}
      </View>

    </ScrollView>
    <Modal
      visible={resetVisible}
      transparent
      animationType="fade"
      onRequestClose={closePasswordReset}
    >
      <View style={styles.resetOverlay}>
        <View style={styles.resetCard}>
          <Text style={styles.resetTitle}>Reset password</Text>
          <Text style={styles.resetDescription}>
            {codeSent
              ? "If your account is eligible, check your email for a six-digit code. It expires in 10 minutes."
              : "Enter your registered email to request a reset code."}
          </Text>
          {!resetSuccess ? (
            <View style={styles.resetFields}>
              <View style={styles.field}>
                <Text style={styles.inputLabel}>Registered email</Text>
                <TextInput
                  style={styles.resetInput}
                  editable={!resetLoading && !codeSent}
                  value={resetEmail}
                  onChangeText={setResetEmail}
                  placeholder="name@domain.com"
                  placeholderTextColor={BRAND.navy58}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                />
              </View>
              {codeSent && (
                <>
                  <View style={styles.field}>
                    <Text style={styles.inputLabel}>Email code</Text>
                    <TextInput
                      style={styles.resetInput}
                      value={resetCode}
                      onChangeText={setResetCode}
                      keyboardType="number-pad"
                      autoComplete="one-time-code"
                      maxLength={6}
                      placeholder="Six-digit code"
                      placeholderTextColor={BRAND.navy58}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.inputLabel}>New password</Text>
                    <TextInput
                      style={styles.resetInput}
                      value={resetNewPassword}
                      onChangeText={setResetNewPassword}
                      placeholder="At least 8 characters"
                      placeholderTextColor={BRAND.navy58}
                      secureTextEntry
                      maxLength={72}
                    />
                  </View>
                  <TouchableOpacity disabled={resetLoading} onPress={openPasswordReset}>
                    <Text style={styles.forgotText}>Change email or request another code</Text>
                  </TouchableOpacity>
                </>
              )}
              {resetError ? (
                <View style={styles.errorBanner}>
                  <Text style={styles.errorText}>{resetError}</Text>
                </View>
              ) : null}
              <TouchableOpacity
                style={styles.resetSubmit}
                onPress={handlePasswordReset}
                disabled={resetLoading}
              >
                {resetLoading ? (
                  <ActivityIndicator color={BRAND.white} />
                ) : (
                  <Text style={styles.resetSubmitText}>{codeSent ? "Reset password" : "Send code"}</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.resetSuccess}>
              <Text style={styles.resetSuccessText}>{resetSuccess}</Text>
            </View>
          )}
          <TouchableOpacity
            style={styles.resetClose}
            onPress={closePasswordReset}
            disabled={resetLoading}
          >
            <Text style={styles.resetCloseText}>
              {resetSuccess ? "Back to Login" : "Cancel"}
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    maxWidth: 430,
    alignSelf: "center",
    backgroundColor: BRAND.white,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 24,
  },
  topBar: {
    height: 72,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  brandLogo: { width: 64, height: 45 },
  brandTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  heading: {
    fontSize: 24,
    fontWeight: "700",
    color: BRAND.navy,
    lineHeight: 30,
  },
  subheading: {
    fontSize: 13,
    color: BRAND.navy75,
    marginTop: 4,
    lineHeight: 18,
  },
  roleGroup: {
    flexDirection: "row",
    backgroundColor: BRAND.ice,
    padding: 4,
    borderRadius: 12,
    marginTop: 20,
    marginBottom: 16,
  },
  roleTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
    borderRadius: 9,
    paddingHorizontal: 3,
  },
  roleTabActive: {
    backgroundColor: BRAND.navy,
  },
  roleTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy75,
    textAlign: "center",
  },
  roleTabTextActive: {
    color: BRAND.white,
  },
  fields: {
    gap: 12,
  },
  field: {
    gap: 6,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: 12,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    paddingHorizontal: 16,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: BRAND.navy,
  },
  eyeBtn: {
    padding: 4,
  },
  forgotBtn: {
    alignSelf: "flex-end",
    paddingVertical: 4,
  },
  forgotText: {
    fontSize: 13,
    fontWeight: "500",
    color: BRAND.navy,
  },
  resetOverlay: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: BRAND.navy75,
    padding: 20,
  },
  resetCard: {
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    padding: 20,
    borderRadius: 18,
    backgroundColor: BRAND.white,
  },
  resetTitle: {
    color: BRAND.navy,
    fontSize: 20,
    fontWeight: "700",
  },
  resetDescription: {
    color: BRAND.navy75,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
    marginBottom: 16,
  },
  resetFields: {
    gap: 12,
  },
  resetInput: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
    paddingHorizontal: 14,
    color: BRAND.navy,
    fontSize: 14,
  },
  resetSubmit: {
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND.navy,
    borderRadius: 12,
    marginTop: 2,
  },
  resetSubmitText: {
    color: BRAND.white,
    fontSize: 14,
    fontWeight: "700",
  },
  resetSuccess: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    padding: 12,
  },
  resetSuccessText: {
    color: BRAND.navy,
    fontSize: 13,
    lineHeight: 19,
  },
  resetClose: {
    alignSelf: "center",
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  resetCloseText: {
    color: BRAND.navy75,
    fontSize: 13,
    fontWeight: "600",
  },
  errorBanner: {
    backgroundColor: BRAND.ice,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  errorText: {
    color: BRAND.navy,
    fontSize: 13,
    fontWeight: "500",
    textAlign: "center",
  },
  loginButton: {
    height: 50,
    borderRadius: 12,
  },
  footerRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 20,
  },
  footerText: {
    fontSize: 14,
    color: BRAND.navy75,
  },
  footerLink: {
    fontSize: 14,
    fontWeight: "600",
    color: BRAND.navy,
  },
  demoSection: {
    alignItems: "center",
    marginTop: 14,
  },
  demoToggle: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: BRAND.ice,
  },
  demoToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  demoChips: {
    gap: 8,
    paddingTop: 8,
  },
  demoChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: BRAND.white,
    borderWidth: 1,
    borderColor: BRAND.navy14,
  },
  demoChipActive: {
    backgroundColor: BRAND.navy,
    borderColor: BRAND.navy,
  },
  demoChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: BRAND.navy,
  },
  demoChipTextActive: {
    color: BRAND.white,
  },
});
