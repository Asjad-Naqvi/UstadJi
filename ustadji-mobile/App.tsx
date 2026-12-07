import React, { useCallback, useEffect, useState } from "react";
import { clearAgentAuth, restoreAuthSession } from './src/services/api';
import {
  BackHandler,
  Platform,
  StatusBar,
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { COLORS } from "./src/theme/theme";
import { HzBottomNav } from "./src/components/HzBottomNav";
import { HzSplashScreen } from "./src/screens/HzSplashScreen";
import { HzWelcomeScreen } from "./src/screens/HzWelcomeScreen";
import { HzCustomerOnboardingScreen } from "./src/screens/HzCustomerOnboardingScreen";
import { HzProviderOnboardingScreen } from "./src/screens/HzProviderOnboardingScreen";
import { HzTimePreferenceScreen } from "./src/screens/HzTimePreferenceScreen";
import { HzMatchingPreferenceScreen } from "./src/screens/HzMatchingPreferenceScreen";
import { HzLoginScreen } from "./src/screens/HzLoginScreen";
import { HzRoleSelectionScreen } from "./src/screens/HzRoleSelectionScreen";
import { HzHomeScreen } from "./src/screens/HzHomeScreen";
import { HzBookingScheduleScreen } from "./src/screens/HzBookingScheduleScreen";
import { HzAiBookingChatScreen } from "./src/screens/HzAiBookingChatScreen";
import { AgentChatProvider } from './src/components/AgentChatProvider';
import { HzIssueCaptureScreen } from "./src/screens/HzIssueCaptureScreen";
import { HzIssueAnalyzingScreen } from "./src/screens/HzIssueAnalyzingScreen";
import { HzIssueSummaryScreen } from "./src/screens/HzIssueSummaryScreen";
import { HzProviderResultsScreen } from "./src/screens/HzProviderResultsScreen";
import { HzProviderProfileScreen } from "./src/screens/HzProviderProfileScreen";
import { HzProviderReviewsScreen } from "./src/screens/HzProviderReviewsScreen";
import { HzDateTimePickerScreen } from "./src/screens/HzDateTimePickerScreen";
import type { DateTimePickerCaller } from "./src/screens/HzDateTimePickerScreen";
import { HzBookingConfirmationScreen } from "./src/screens/HzBookingConfirmationScreen";
import { HzAwaitingScreen } from "./src/screens/HzAwaitingScreen";
import { HzJobStatusScreen } from "./src/screens/HzJobStatusScreen";
import { HzCustomerInvoiceViewScreen } from "./src/screens/HzCustomerInvoiceViewScreen";
import { HzProviderDashboardScreen } from "./src/screens/HzProviderDashboardScreen";
import { HzProviderServiceHistoryScreen } from "./src/screens/HzProviderServiceHistoryScreen";
import { HzProviderInboxScreen } from "./src/screens/HzProviderInboxScreen";
import { HzProviderActiveJobScreen } from "./src/screens/HzProviderActiveJobScreen";
import { HzAdminDashboardScreen } from "./src/screens/HzAdminDashboardScreen";
import { HzCard, HzButton } from "./src/components/HzPrimitives";
import { LogOut, Heart, User, Shield } from "lucide-react-native";
import type { AvailabilitySlot, Booking } from "./src/services/api";

export default function App() {
  const [currentScreen, setRoute] = useState<string>("splash");
  const [navigationHistory, setNavigationHistory] = useState<string[]>([]);
  const [signupOrigin, setSignupOrigin] = useState<"welcome" | "login">("welcome");
  const [userRole, setUserRole] = useState<"consumer" | "provider" | "admin">("consumer");
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<string>("explore");
  const [splashFinished, setSplashFinished] = useState(false);
  const [authRestoring, setAuthRestoring] = useState(true);
  const [initialNavigationDone, setInitialNavigationDone] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const resetNavigation = useCallback((screen: string, previousScreen?: string) => {
    setNavigationHistory(previousScreen ? [previousScreen] : []);
    setRoute(screen);
  }, []);

  const navigate = useCallback((screen: string) => {
    if (screen === currentScreen) return;

    if (screen === "main" || screen === "admin") {
      setNavigationHistory([]);
    } else if (navigationHistory[navigationHistory.length - 1] === screen) {
      setNavigationHistory((history) => history.slice(0, -1));
    } else {
      setNavigationHistory((history) => [...history, currentScreen]);
    }
    setRoute(screen);
  }, [currentScreen, navigationHistory]);

  const setCurrentScreen = navigate;

  const handleSignOut = useCallback(() => {
    setCurrentUser(null);
    setUserRole("consumer");
    setCurrentBooking(null);
    setSelectedProvider(null);
    setActiveTab("explore");
    setSessionError(null);
    resetNavigation("login");
    void clearAgentAuth().catch((error: unknown) => {
      setSessionError(
        error instanceof Error ? error.message : "Could not clear the saved login session."
      );
    });
  }, [resetNavigation]);

  const goBack = useCallback((fallbackScreen?: string): boolean => {
    if (navigationHistory.length > 0) {
      const previousScreen = navigationHistory[navigationHistory.length - 1];
      setNavigationHistory((history) => history.slice(0, -1));
      setRoute(previousScreen);
      return true;
    }
    if (fallbackScreen) {
      resetNavigation(fallbackScreen);
      return true;
    }
    if (currentUser) {
      handleSignOut();
      return true;
    }
    if (currentScreen !== "welcome") {
      resetNavigation("welcome");
      return true;
    }
    return false;
  }, [currentScreen, currentUser, handleSignOut, navigationHistory, resetNavigation]);

  useEffect(() => {
    let active = true;
    void restoreAuthSession()
      .then((user) => {
        if (!active || !user) return;
        const role =
          user.role === "ADMIN" ? "admin" : user.role === "PROVIDER" ? "provider" : "consumer";
        setUserRole(role);
        setCurrentUser(user);
        setActiveTab(role === "provider" ? "dashboard" : "explore");
      })
      .catch((error: unknown) => {
        if (active) {
          setSessionError(
            error instanceof Error
              ? `Could not restore your session: ${error.message}`
              : "Could not restore your session. Please sign in again."
          );
        }
      })
      .finally(() => {
        if (active) setAuthRestoring(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!splashFinished || authRestoring || initialNavigationDone) return;
    resetNavigation(
      sessionError ? "login" : currentUser ? (userRole === "admin" ? "admin" : "main") : "welcome"
    );
    setInitialNavigationDone(true);
  }, [
    authRestoring,
    currentUser,
    initialNavigationDone,
    resetNavigation,
    sessionError,
    splashFinished,
    userRole,
  ]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => goBack());
    return () => subscription.remove();
  }, [goBack]);

  // Flow State
  const [selectedProvider, setSelectedProvider] = useState<any>(null);
  const [providerReviewsReturnScreen, setProviderReviewsReturnScreen] = useState<
    "provider-results" | "provider-profile"
  >("provider-profile");
  const [bookingDate, setBookingDate] = useState("");
  const [bookingSlot, setBookingSlot] = useState<AvailabilitySlot | null>(null);
  const [dateTimeMode, setDateTimeMode] = useState<"booking" | "reschedule">("booking");
  const [dateTimeCaller, setDateTimeCaller] = useState<DateTimePickerCaller>("provider-results");
  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [currentBooking, setCurrentBooking] = useState<Booking | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<string | null>(null);

  const openDateTimePicker = (
    provider: any,
    caller: DateTimePickerCaller,
    booking?: Booking
  ) => {
    setSelectedProvider(provider);
    setDateTimeCaller(caller);
    setDateTimeMode(booking ? "reschedule" : "booking");
    setReschedulingBooking(booking || null);
    setBookingDate("");
    setBookingSlot(null);
    setCurrentScreen("date-time-picker");
  };

  const handleLoginSuccess = (role: "consumer" | "provider" | "admin", user?: any) => {
    setSessionError(null);
    setUserRole(role);
    setCurrentUser(user);
    if (role === "consumer") {
      setActiveTab("explore");
      setCurrentScreen("main");
    } else if (role === "provider") {
      setActiveTab("dashboard");
      setCurrentScreen("main");
    } else {
      setCurrentScreen("admin");
    }
  };

  const renderScreen = () => {
    switch (currentScreen) {
      case "splash":
        return (
          <HzSplashScreen
            onFinish={() => setSplashFinished(true)}
          />
        );

      case "welcome":
        return (
          <HzWelcomeScreen
            onGetStarted={() => {
              setSignupOrigin("welcome");
              setCurrentScreen("role-select");
            }}
            onLogin={() => setCurrentScreen("login")}
            onSkip={() => setCurrentScreen("login")}
          />
        );

      case "login":
        return (
          <HzLoginScreen
            onLoginSuccess={handleLoginSuccess}
            onRegister={() => {
              setSignupOrigin("login");
              setCurrentScreen("role-select");
            }}
            onRoleSelect={() => {
              setSignupOrigin("login");
              setCurrentScreen("role-select");
            }}
          />
        );

      case "role-select":
        return (
          <HzRoleSelectionScreen
            onSelect={(role) => {
              setUserRole(role);
              if (role === "consumer") {
                setCurrentScreen("customer-onboarding");
              } else {
                setCurrentScreen("provider-onboarding");
              }
            }}
            onBack={() => goBack(signupOrigin)}
          />
        );

      case "customer-onboarding":
        return (
          <HzCustomerOnboardingScreen
            onBack={() => setCurrentScreen("role-select")}
            onSuccess={(role, user) => {
              setUserRole(role);
              setCurrentUser(user);
              setCurrentScreen("time-preference");
            }}
          />
        );

      case "provider-onboarding":
        return (
          <HzProviderOnboardingScreen
            onBack={() => setCurrentScreen("role-select")}
            onSuccess={(role, user) => {
              setUserRole(role);
              setCurrentUser(user);
              setCurrentScreen("time-preference");
            }}
          />
        );

      case "time-preference":
        return (
          <HzTimePreferenceScreen
            role={userRole === "provider" ? "provider" : "consumer"}
            user={currentUser}
            onBack={() =>
              setCurrentScreen(
                userRole === "provider" ? "provider-onboarding" : "customer-onboarding"
              )
            }
            onContinue={(timePrefs) => {
              setCurrentUser((prev: any) => (prev ? { ...prev, ...timePrefs } : prev));
              setCurrentScreen("matching-preference");
            }}
          />
        );

      case "matching-preference":
        return (
          <HzMatchingPreferenceScreen
            role={userRole === "provider" ? "provider" : "consumer"}
            onBack={() => setCurrentScreen("time-preference")}
            onContinue={(matchingPreferences) => {
              const updatedUser = currentUser
                ? { ...currentUser, matchingPreferences }
                : currentUser;
              handleLoginSuccess(userRole, updatedUser);
            }}
          />
        );

      case "admin":
        return (
          <View style={{ flex: 1 }}>
            <View style={styles.adminTopBar}>
              <Text style={styles.adminTitle}>Admin Portal</Text>
              <TouchableOpacity onPress={handleSignOut} style={styles.signOutBtn}>
                <LogOut size={16} color="#DC2626" />
                <Text style={styles.signOutText}>Sign Out</Text>
              </TouchableOpacity>
            </View>
            <HzAdminDashboardScreen onNavigate={handleSignOut} />
          </View>
        );

      // CONSUMER & PROVIDER SUB-FLOW SCREENS (Full Screen Flow)
      case "chat":
        return (
          <HzAiBookingChatScreen
            user={currentUser}
            onNavigate={() => { setActiveTab("explore"); setCurrentScreen("main"); }}
          />
        );

      case "ai-booking-chat":
        return (
          <HzAiBookingChatScreen
            user={currentUser}
            onNavigate={(s) => {
              if (s === "home") setCurrentScreen("main");
              else if (s === "issue_capture") setCurrentScreen("issue-capture");
              else setCurrentScreen("provider-results");
            }}
          />
        );

      case "issue-capture":
        return (
          <HzIssueCaptureScreen
            onNavigate={(s) => {
              if (s === "home") setCurrentScreen("main");
              else setCurrentScreen("issue-analyzing");
            }}
          />
        );

      case "issue-analyzing":
        return (
          <HzIssueAnalyzingScreen
            onNavigate={() => setCurrentScreen("issue-summary")}
          />
        );

      case "issue-summary":
        return (
          <HzIssueSummaryScreen
            selectedTrade={selectedTrade}
            onSelectTrade={setSelectedTrade}
            onNavigate={(s) => {
              if (s === "issue_capture") setCurrentScreen("issue-capture");
              else setCurrentScreen("provider-results");
            }}
          />
        );

      case "provider-results":
        return (
          <HzProviderResultsScreen
            currentUser={currentUser}
            selectedTrade={selectedTrade}
            onBack={() => setCurrentScreen("main")}
            onViewProfile={(p) => {
              setSelectedProvider(p);
              setCurrentScreen("provider-profile");
            }}
            onBookProvider={(p) => {
              openDateTimePicker(p, "provider-results");
            }}
            onReadReviews={(p) => {
              setSelectedProvider(p);
              setProviderReviewsReturnScreen("provider-results");
              setCurrentScreen("provider-reviews");
            }}
          />
        );

      case "provider-profile":
        return (
          <HzProviderProfileScreen
            key={selectedProvider?.id}
            provider={selectedProvider}
            onBack={() => setCurrentScreen("provider-results")}
            onBook={() => openDateTimePicker(selectedProvider, "provider-profile")}
            onReadReviews={() => {
              setProviderReviewsReturnScreen("provider-profile");
              setCurrentScreen("provider-reviews");
            }}
          />
        );

      case "provider-reviews":
        return (
          <HzProviderReviewsScreen
            key={selectedProvider?.id}
            providerId={selectedProvider?.id}
            providerName={selectedProvider?.name || selectedProvider?.fullName}
            onBack={() => setCurrentScreen(providerReviewsReturnScreen)}
          />
        );

      case "provider-service-history":
        return (
          <HzProviderServiceHistoryScreen
            key={currentUser?.id}
            providerId={currentUser?.id}
            onBack={() => setCurrentScreen("main")}
          />
        );

      case "date-time-picker":
        return (
          <HzDateTimePickerScreen
            providerId={dateTimeMode === "reschedule"
              ? reschedulingBooking?.providerId
              : selectedProvider?.id}
            mode={dateTimeMode}
            bookingId={reschedulingBooking?.id}
            callerScreen={dateTimeCaller}
            onBack={(callerScreen) => setCurrentScreen(callerScreen)}
            onConfirm={(d, slot) => {
              setBookingDate(d);
              setBookingSlot(slot);
              setCurrentScreen("booking-confirm");
            }}
          />
        );

      case "booking-confirm":
        return (
          <HzBookingConfirmationScreen
            selectedDate={bookingDate}
            selectedSlot={bookingSlot}
            selectedProvider={dateTimeMode === "reschedule" && reschedulingBooking
              ? {
                  id: reschedulingBooking.providerId,
                  name: reschedulingBooking.provider?.fullName,
                  trade: reschedulingBooking.serviceCategory,
                  rate: reschedulingBooking.estimatedPrice,
                }
              : selectedProvider}
            currentUser={currentUser}
            mode={dateTimeMode}
            existingBooking={reschedulingBooking || undefined}
            onBack={() => setCurrentScreen("date-time-picker")}
            onConfirm={(b) => {
              if (!b) return;
              setCurrentBooking(b);
              resetNavigation(
                dateTimeMode === "reschedule" || b.status === "SCHEDULED"
                  ? "job-status"
                  : "awaiting",
                "main"
              );
            }}
          />
        );

      case "awaiting":
        return (
          <HzAwaitingScreen
            booking={currentBooking || undefined}
            onBack={() => {
              setActiveTab("bookings");
              setCurrentScreen("main");
            }}
            onCancel={(booking) => {
              setCurrentBooking(booking);
              setActiveTab("bookings");
              setCurrentScreen("main");
            }}
            onTerminal={(booking) => {
              setCurrentBooking(booking);
              setActiveTab("bookings");
              setCurrentScreen("main");
            }}
            onAccepted={() => resetNavigation("job-status", "main")}
          />
        );

      case "job-status":
        return (
          <HzJobStatusScreen
            booking={currentBooking || undefined}
            onBack={() => setCurrentScreen("main")}
            onReschedule={() =>
              currentBooking &&
              openDateTimePicker(null, "job-status", currentBooking)
            }
            onViewInvoice={(booking) => {
              if (booking) setCurrentBooking(booking);
              setCurrentScreen("invoice-view");
            }}
            onCancel={(booking) => {
              setCurrentBooking(booking);
              setActiveTab("bookings");
              setCurrentScreen("main");
            }}
          />
        );

      case "invoice-view":
        return (
          <HzCustomerInvoiceViewScreen
            key={currentBooking?.id}
            booking={currentBooking || undefined}
            onBack={() => setCurrentScreen("job-status")}
            onDone={() => setCurrentScreen("main")}
          />
        );

      case "provider-active-job":
        return (
          <HzProviderActiveJobScreen
            booking={currentBooking || undefined}
            onBack={() => setCurrentScreen("main")}
            onFinishJob={() => setCurrentScreen("main")}
          />
        );

      // MAIN TAB NAVIGATION (CONSUMER & PROVIDER)
      case "main":
      default:
        return (
          <View style={{ flex: 1 }}>
            {/* Consumer Tab Views */}
            {userRole === "consumer" && (
              <>
                {activeTab === "explore" && (
                  <HzHomeScreen
                    user={currentUser}
                    onSelectTrade={setSelectedTrade}
                    onBack={goBack}
                    onNavigate={(screen) => {
                      if (screen === "ai_chat") setCurrentScreen("chat");
                      else if (screen === "issue_capture") setCurrentScreen("issue-capture");
                      else if (screen === "explore") setCurrentScreen("provider-results");
                      else if (screen === "provider_profile") setCurrentScreen("provider-results");
                      else if (screen === "role_selection") handleSignOut();
                    }}
                  />
                )}
                {activeTab === "chat" && (
                  <HzAiBookingChatScreen
                    user={currentUser}
                    onNavigate={() => setActiveTab("explore")}
                  />
                )}
                {activeTab === "bookings" && (
                  <HzBookingScheduleScreen
                    currentUser={currentUser}
                    selectedTrade={selectedTrade}
                    onNavigate={(screen) => {
                      if (screen === "home" || screen === "explore") setActiveTab("explore");
                      else if (screen === "bookings") setActiveTab("bookings");
                      else setCurrentScreen(screen);
                    }}
                    onSelectBooking={(b, screenName) => {
                      if (b) setCurrentBooking(b);
                      setCurrentScreen(screenName);
                    }}
                  />
                )}
                {activeTab === "favourites" && (
                  <ScrollView style={styles.tabContent}>
                    <Text style={styles.tabHeading}>Saved Favourite Ustads</Text>
                    <HzCard style={{ padding: 16 }}>
                      <Text style={{ fontSize: 15, fontWeight: "700", color: "#161533" }}>
                        Ustad Tariq Mehmood
                      </Text>
                      <Text style={{ fontSize: 12, color: "#9B9B9B", marginTop: 2 }}>
                        Master Plumber • 4.9 ★ • F-7/2 Islamabad
                      </Text>
                      <HzButton
                        label="Book Again"
                        style={{ marginTop: 12, height: 40 }}
                        onPress={() => setCurrentScreen("provider-results")}
                      />
                    </HzCard>
                  </ScrollView>
                )}
                {activeTab === "profile" && (
                  <ScrollView style={styles.tabContent}>
                    <Text style={styles.tabHeading}>Consumer Profile</Text>
                    <HzCard style={styles.profileCard}>
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>
                          {currentUser?.fullName ? currentUser.fullName.charAt(0) : "Z"}
                        </Text>
                      </View>
                      <Text style={styles.profileName}>{currentUser?.fullName || "Zain Khan"}</Text>
                      <Text style={styles.profileMeta}>{currentUser?.email || "zain@ustadji.pk"} • {currentUser?.phone || "+92 300 5551234"}</Text>
                      <Text style={styles.profileSector}>📍 Sector F-7/2, Islamabad</Text>

                      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
                        <LogOut size={16} color="#DC2626" />
                        <Text style={styles.signOutButtonText}>Sign Out (Back to Login)</Text>
                      </TouchableOpacity>
                    </HzCard>
                  </ScrollView>
                )}
              </>
            )}

            {/* Provider Tab Views */}
            {userRole === "provider" && (
              <>
                {activeTab === "dashboard" && (
                  <HzProviderDashboardScreen
                    key={currentUser?.id}
                    currentUser={currentUser}
                    onBack={goBack}
                    onViewJob={(b) => {
                      if (b) setCurrentBooking(b);
                      setCurrentScreen("provider-active-job");
                    }}
                    onViewInbox={() => setActiveTab("inbox")}
                    onViewDemandMap={() => {}}
                    onViewServiceHistory={() => setCurrentScreen("provider-service-history")}
                  />
                )}
                {activeTab === "inbox" && (
                  <HzProviderInboxScreen
                    providerId={currentUser?.id}
                    onBack={() => setActiveTab("dashboard")}
                    onJobAccepted={(b) => {
                      if (b) setCurrentBooking(b);
                      setCurrentScreen("provider-active-job");
                    }}
                  />
                )}
                {activeTab === "profile" && (
                  <ScrollView style={styles.tabContent}>
                    <Text style={styles.tabHeading}>Service Provider Profile</Text>
                    <HzCard style={styles.profileCard}>
                      <View style={[styles.avatar, { backgroundColor: COLORS.navy }]}>
                        <Text style={styles.avatarText}>T</Text>
                      </View>
                      <Text style={styles.profileName}>Ustad Tariq Mehmood</Text>
                      <Text style={styles.profileMeta}>Master Plumber • 12 yrs exp</Text>
                      <Text style={styles.profileSector}>PKR 800/hr • Verified CNIC ✓</Text>

                      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
                        <LogOut size={16} color="#DC2626" />
                        <Text style={styles.signOutButtonText}>Sign Out (Back to Login)</Text>
                      </TouchableOpacity>
                    </HzCard>
                  </ScrollView>
                )}
              </>
            )}

            {/* Fixed Bottom Navigation */}
            <HzBottomNav
              role={userRole}
              activeTab={activeTab}
              onTabChange={(tab) => setActiveTab(tab)}
            />
          </View>
        );
    }
  };

  return (
    <SafeAreaProvider>
      <AgentChatProvider key={currentUser?.id || 'signed-out'}>
      <SafeAreaView style={styles.safeArea}>
        <ExpoStatusBar style="dark" />
        <View style={Platform.OS === "web" ? styles.webViewport : styles.mobileViewport}>
          {sessionError ? <Text style={styles.sessionError}>{sessionError}</Text> : null}
          {renderScreen()}
        </View>
      </SafeAreaView>
      </AgentChatProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: Platform.OS === "web" ? "#EFEDE8" : "#FAF8F5",
    paddingTop: StatusBar.currentHeight || 0,
  },
  mobileViewport: {
    flex: 1,
  },
  webViewport: {
    flex: 1,
    width: "100%",
    maxWidth: 520,
    alignSelf: "center",
    backgroundColor: "#FAF8F5",
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: "#E8E3DB",
    shadowColor: "#161533",
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 2 },
  },
  sessionError: {
    backgroundColor: "#FEE2E2",
    color: "#B91C1C",
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontSize: 12,
    textAlign: "center",
  },
  adminTopBar: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E3DB",
  },
  adminTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#161533",
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  signOutText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#DC2626",
  },
  tabContent: {
    flex: 1,
    backgroundColor: "#FAF8F5",
    padding: 16,
  },
  tabHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: "#161533",
    marginBottom: 16,
  },
  profileCard: {
    alignItems: "center",
    paddingVertical: 24,
    gap: 6,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: "#161533",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  profileName: {
    fontSize: 18,
    fontWeight: "700",
    color: "#161533",
  },
  profileMeta: {
    fontSize: 13,
    color: "#9B9B9B",
  },
  profileSector: {
    fontSize: 13,
    color: COLORS.green,
    fontWeight: "600",
    marginTop: 4,
  },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 20,
  },
  signOutButtonText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "600",
  },
});
