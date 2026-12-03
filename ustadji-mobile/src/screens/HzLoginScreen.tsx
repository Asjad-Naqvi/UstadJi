import React, { useState } from "react";
import {
  Image, View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { Phone, Lock, Eye, EyeOff } from "lucide-react-native";
import { HzButton } from "../components/HzPrimitives";
import { api } from "../services/api";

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
  const [currentEmail, setCurrentEmail] = useState(CONSUMER_PROFILES[0].email);
  const [showPassword, setShowPassword] = useState(false);
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRoleChange = (role: "consumer" | "provider" | "admin") => {
    setSelectedRole(role);
    setErrorMsg(null);
    if (role === "consumer") {
      const p = CONSUMER_PROFILES[selectedConsumerIndex];
      setPhone(p.phone);
      setCurrentEmail(p.email);
      setPassword("password123");
    } else if (role === "provider") {
      const p = PROVIDER_PROFILES[selectedProviderIndex];
      setPhone(p.phone);
      setCurrentEmail(p.email);
      setPassword("password123");
    } else {
      setPhone("admin@ustadji.pk");
      setCurrentEmail("admin@ustadji.pk");
      setPassword("adminpassword");
    }
  };

  const handleSelectConsumer = (index: number) => {
    setSelectedConsumerIndex(index);
    const p = CONSUMER_PROFILES[index];
    setPhone(p.phone);
    setCurrentEmail(p.email);
    setPassword("password123");
  };

  const handleSelectProvider = (index: number) => {
    setSelectedProviderIndex(index);
    const p = PROVIDER_PROFILES[index];
    setPhone(p.phone);
    setCurrentEmail(p.email);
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

    // Determine email to use
    let email = "";
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const phoneRe = /^((\+92)|(0092)|(0))?3[0-9]{9}$/;
    const strippedPhone = identifier.replace(/[\s\-()]/g, "");

    if (identifier.includes("@")) {
      if (!emailRe.test(identifier)) {
        setErrorMsg("Please enter a valid email address.");
        return;
      }
      email = identifier.toLowerCase();
    } else if (phoneRe.test(strippedPhone)) {
      const cMatch = CONSUMER_PROFILES.find((c) => c.phone.replace(/\s+/g, "") === strippedPhone);
      const pMatch = PROVIDER_PROFILES.find((p) => p.phone.replace(/\s+/g, "") === strippedPhone);
      if (cMatch) email = cMatch.email;
      else if (pMatch) email = pMatch.email;
      else if (currentEmail) email = currentEmail;
      else {
        setErrorMsg("Please enter your registered email address to log in.");
        return;
      }
    } else {
      setErrorMsg("Enter a valid email address or Pakistani mobile number (e.g. +92 300 1234567).");
      return;
    }

    try {
      setLoading(true);
      const res = await api.login(email, password);
      const role = res.user?.role === "ADMIN" ? "admin" : res.user?.role === "PROVIDER" ? "provider" : "consumer";
      onLoginSuccess(role, res.user);
    } catch (err: any) {
      setErrorMsg(err?.message || "Invalid email or password. Please check your credentials and connection.");
    } finally {
      setLoading(false);
    }
  };

  const subtitle =
    selectedRole === "consumer"
      ? "Sign in to book services and track your requests."
      : selectedRole === "provider"
        ? "Sign in to manage your jobs, schedule, and dashboard."
        : "Sign in to monitor platform operations and users.";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <Image
          source={require("../../assets/brand-logo.png")}
          style={styles.brandLogo}
          resizeMode="contain"
          accessibilityLabel="UstaadG"
        />
        <Text style={styles.brandTitle}>UstaadG</Text>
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
          <Text style={styles.inputLabel}>Phone Number</Text>
          <View style={styles.fieldBox}>
            <Phone size={20} color="#9B9B9B" />
            <TextInput
              style={styles.textInput}
              placeholder="Email or +92 3XX XXXXXXX"
              placeholderTextColor="#9B9B9B"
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
            <Lock size={20} color="#9B9B9B" />
            <TextInput
              style={styles.textInput}
              placeholder="Password"
              placeholderTextColor="#9B9B9B"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
            />
            <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.eyeBtn}>
              {showPassword ? <EyeOff size={20} color="#9B9B9B" /> : <Eye size={20} color="#9B9B9B" />}
            </TouchableOpacity>
          </View>
        </View>

        {/* Forgot password */}
        <TouchableOpacity style={styles.forgotBtn}>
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
        <Text style={styles.footerText}>New to UstaadG? </Text>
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
              CONSUMER_PROFILES.map((c, i) => (
                <TouchableOpacity
                  key={c.email}
                  onPress={() => handleSelectConsumer(i)}
                  style={[
                    styles.demoChip,
                    selectedConsumerIndex === i && styles.demoChipActive,
                  ]}
                >
                  <Text style={[styles.demoChipText, selectedConsumerIndex === i && styles.demoChipTextActive]}>
                    {c.name} ({c.sector})
                  </Text>
                </TouchableOpacity>
              ))}

            {selectedRole === "provider" &&
              PROVIDER_PROFILES.map((p, i) => (
                <TouchableOpacity
                  key={p.email}
                  onPress={() => handleSelectProvider(i)}
                  style={[
                    styles.demoChip,
                    selectedProviderIndex === i && styles.demoChipActive,
                  ]}
                >
                  <Text style={[styles.demoChipText, selectedProviderIndex === i && styles.demoChipTextActive]}>
                    {p.name.split(" ")[1]} • {p.trade.split(" ")[0]}
                  </Text>
                </TouchableOpacity>
              ))}

            {selectedRole === "admin" && (
              <View style={[styles.demoChip, styles.demoChipActive]}>
                <Text style={styles.demoChipTextActive}>UstadJi Admin Portal</Text>
              </View>
            )}
          </ScrollView>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: "100%",
    maxWidth: 430,
    alignSelf: "center",
    backgroundColor: "#FAF8F5",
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
    color: "#161533",
  },
  heading: {
    fontSize: 24,
    fontWeight: "700",
    color: "#1A1A1A",
    lineHeight: 30,
  },
  subheading: {
    fontSize: 13,
    color: "#9B9B9B",
    marginTop: 4,
    lineHeight: 18,
  },
  roleGroup: {
    flexDirection: "row",
    backgroundColor: "#f1f5f9",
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
    backgroundColor: "#0f172a",
  },
  roleTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#475569",
    textAlign: "center",
  },
  roleTabTextActive: {
    color: "#FFFFFF",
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
    color: "#161533",
  },
  fieldBox: {
    flexDirection: "row",
    alignItems: "center",
    height: 50,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8E3DB",
    paddingHorizontal: 16,
    gap: 10,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: "#1A1A1A",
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
    color: "#161533",
  },
  errorBanner: {
    backgroundColor: "#FEE2E2",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#FECACA",
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  errorText: {
    color: "#DC2626",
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
    color: "#9B9B9B",
  },
  footerLink: {
    fontSize: 14,
    fontWeight: "600",
    color: "#161533",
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
    backgroundColor: "#f1f5f9",
  },
  demoToggleText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0f172a",
  },
  demoChips: {
    gap: 8,
    paddingTop: 8,
  },
  demoChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E8E3DB",
  },
  demoChipActive: {
    backgroundColor: "#161533",
    borderColor: "#161533",
  },
  demoChipText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#161533",
  },
  demoChipTextActive: {
    color: "#FFFFFF",
  },
});
