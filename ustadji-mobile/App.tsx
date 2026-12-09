import React, { useCallback, useEffect, useRef, useState } from "react";
import { api, clearAgentAuth, restoreAuthSession } from './src/services/api';
import {
  ActivityIndicator,
  BackHandler,
  Platform,
  StatusBar,
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
} from "react-native";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar as ExpoStatusBar } from "expo-status-bar";
import { COLORS } from "./src/theme/theme";
import { BRAND } from "./src/theme/brand";
import { BrandIcon } from "./src/components/BrandIcon";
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
import { HzChatScreen } from "./src/screens/HzChatScreen";
import { HzAwaitingScreen } from "./src/screens/HzAwaitingScreen";
import { HzJobStatusScreen } from "./src/screens/HzJobStatusScreen";
import { HzCustomerInvoiceViewScreen } from "./src/screens/HzCustomerInvoiceViewScreen";
import { HzProviderDashboardScreen } from "./src/screens/HzProviderDashboardScreen";
import { HzProviderServiceHistoryScreen } from "./src/screens/HzProviderServiceHistoryScreen";
import { HzProviderInboxScreen } from "./src/screens/HzProviderInboxScreen";
import { HzProviderActiveJobScreen } from "./src/screens/HzProviderActiveJobScreen";
import { HzProviderSchedulePreferencesScreen } from "./src/screens/HzProviderSchedulePreferencesScreen";
import { HzAdminDashboardScreen } from "./src/screens/HzAdminDashboardScreen";
import { HzCard, HzButton } from "./src/components/HzPrimitives";
import { ProviderAvatar } from "./src/components/ProviderAvatar";
import { LogOut, Clock, Heart, Pencil, Check, X } from "lucide-react-native";
import type {
  AvailabilitySlot,
  Booking,
  BookingAlternativeProvider,
  Provider,
  Review,
} from "./src/services/api";
import { normalizePakistanPhone } from "./src/services/phone";

type ConsumerProfileForm = {
  fullName: string;
  phone: string;
  address: string;
  sector: string;
  city: string;
};

const CUSTOMER_PROFILE_FIELDS: Array<{
  key: keyof ConsumerProfileForm;
  label: string;
  placeholder: string;
}> = [
  { key: "fullName", label: "Full name", placeholder: "Your full name" },
  { key: "phone", label: "Phone number", placeholder: "+92 3XX XXXXXXX" },
  { key: "address", label: "Street address", placeholder: "House / street address" },
  { key: "sector", label: "Sector", placeholder: "Your sector" },
  { key: "city", label: "City", placeholder: "Your city" },
];

type ProviderProfileForm = {
  fullName: string;
  phone: string;
  trade: string;
  experienceYears: string;
  hourlyRate: string;
  sectorsCovered: string;
};

const PROVIDER_PROFILE_FIELDS: Array<{
  key: keyof ProviderProfileForm;
  label: string;
  placeholder: string;
}> = [
  { key: "fullName", label: "Full name", placeholder: "Your full name" },
  { key: "phone", label: "Phone number", placeholder: "+92 3XX XXXXXXX" },
  { key: "trade", label: "Trade / service", placeholder: "Plumber, electrician, etc." },
  { key: "experienceYears", label: "Experience (years)", placeholder: "Years of experience" },
  { key: "hourlyRate", label: "Hourly rate (PKR)", placeholder: "Hourly rate" },
  { key: "sectorsCovered", label: "Service sectors", placeholder: "F-7, G-11, Islamabad" },
];

const WEEKDAY_LABELS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function formatProviderShiftTime(time: string): string {
  const [hours, minutes] = time.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hour = hours % 12 || 12;
  return `${hour}:${String(minutes).padStart(2, "0")} ${period}`;
}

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
  const [profileEditingField, setProfileEditingField] = useState<keyof ConsumerProfileForm | null>(null);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [preferencesSaveError, setPreferencesSaveError] = useState<string | null>(null);
  const [profileForm, setProfileForm] = useState<ConsumerProfileForm>({
    fullName: "",
    phone: "",
    address: "",
    sector: "",
    city: "",
  });
  const [ownProviderProfile, setOwnProviderProfile] = useState<Provider | null>(null);
  const [ownProviderProfileLoadError, setOwnProviderProfileLoadError] = useState<{
    providerId: string;
    message: string;
  } | null>(null);
  const [ownProviderProfileRefreshing, setOwnProviderProfileRefreshing] = useState(false);
  const [ownProviderProfileEditingField, setOwnProviderProfileEditingField] =
    useState<keyof ProviderProfileForm | null>(null);
  const [ownProviderProfileSaving, setOwnProviderProfileSaving] = useState(false);
  const [ownProviderProfileSaveError, setOwnProviderProfileSaveError] = useState<string | null>(null);
  const [ownProviderProfileSuccess, setOwnProviderProfileSuccess] = useState<string | null>(null);
  const [ownProviderProfileForm, setOwnProviderProfileForm] = useState<ProviderProfileForm>({
    fullName: "",
    phone: "",
    trade: "",
    experienceYears: "",
    hourlyRate: "",
    sectorsCovered: "",
  });
  const ownProviderProfileRequestId = useRef(0);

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
    ownProviderProfileRequestId.current += 1;
    setCurrentUser(null);
    setUserRole("consumer");
    setCurrentBooking(null);
    setSelectedProvider(null);
    setActiveTab("explore");
    setSessionError(null);
    setProfileEditingField(null);
    setProfileError(null);
    setProfileSuccess(null);
    setOwnProviderProfile(null);
    setOwnProviderProfileLoadError(null);
    setOwnProviderProfileRefreshing(false);
    setOwnProviderProfileEditingField(null);
    setOwnProviderProfileSaveError(null);
    setOwnProviderProfileSuccess(null);
    resetNavigation("login");
    void clearAgentAuth().catch((error: unknown) => {
      setSessionError(
        error instanceof Error ? error.message : "Could not clear the saved login session."
      );
    });
  }, [resetNavigation]);

  const beginProfileFieldEdit = (field: keyof ConsumerProfileForm) => {
    setProfileForm({
      fullName: currentUser?.fullName || "",
      phone: currentUser?.phone || "",
      address: currentUser?.customerProfile?.address || "",
      sector: currentUser?.customerProfile?.sector || "",
      city: currentUser?.customerProfile?.city || "",
    });
    setProfileError(null);
    setProfileSuccess(null);
    setProfileEditingField(field);
  };

  const saveProfileField = async () => {
    const field = profileEditingField;
    if (!field) return;
    const rawValue = profileForm[field].trim();
    const normalizedPhone = field === "phone" ? normalizePakistanPhone(rawValue) : rawValue;
    if (field === "phone" && !/^\+923[0-9]{9}$/.test(normalizedPhone)) {
      setProfileError("Enter a valid Pakistani mobile number, such as +923001234567.");
      return;
    }
    if (field === "fullName" && !rawValue) {
      setProfileError("Full name cannot be empty.");
      return;
    }

    try {
      setProfileSaving(true);
      setProfileError(null);
      const fieldValue = field === "phone" ? normalizedPhone : rawValue;
      const updatedUser = await api.updateProfile(
        field === "address"
          ? { address: rawValue || null }
          : { [field]: fieldValue }
      );
      setCurrentUser(updatedUser);
      setProfileEditingField(null);
      setProfileSuccess(`${CUSTOMER_PROFILE_FIELDS.find((item) => item.key === field)?.label} updated.`);
    } catch (error) {
      setProfileError(
        error instanceof Error ? error.message : "Could not update your profile. Please try again."
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const loadOwnProviderProfile = useCallback(async (providerId: string) => {
    const requestId = ++ownProviderProfileRequestId.current;
    try {
      const details = await api.getProvider(providerId);
      if (currentUser?.id !== providerId || ownProviderProfileRequestId.current !== requestId) return;
      setOwnProviderProfile(details);
      setOwnProviderProfileLoadError(null);
    } catch (error) {
      if (currentUser?.id !== providerId || ownProviderProfileRequestId.current !== requestId) return;
      setOwnProviderProfileLoadError({
        providerId,
        message: error instanceof Error ? error.message : "Could not load provider profile.",
      });
    }
  }, [currentUser?.id]);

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
    const providerId = currentUser?.id;
    if (userRole !== "provider" || activeTab !== "profile" || !providerId) return;
    void loadOwnProviderProfile(providerId);
    return () => {
      ownProviderProfileRequestId.current += 1;
    };
  }, [activeTab, currentUser?.id, loadOwnProviderProfile, userRole]);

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
  const [dateTimeMode, setDateTimeMode] = useState<
    "booking" | "reschedule" | "reschedule-counter"
  >("booking");
  const [dateTimeCaller, setDateTimeCaller] = useState<DateTimePickerCaller>("provider-results");
  const [reschedulingBooking, setReschedulingBooking] = useState<Booking | null>(null);
  const [currentBooking, setCurrentBooking] = useState<Booking | null>(null);
  const [selectedTrade, setSelectedTrade] = useState<string | null>(null);
  const [providerResultsParams, setProviderResultsParams] = useState<
    { bookingId: string; excludeProviderId: string } | undefined
  >();
  const [alternativeBookingContext, setAlternativeBookingContext] = useState<{
    bookingId: string;
    provider: BookingAlternativeProvider;
  } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [providerProfileReturnScreen, setProviderProfileReturnScreen] = useState<
    "main" | "provider-results"
  >("provider-results");
  const [bookingsRefreshKey, setBookingsRefreshKey] = useState(0);
  const [providerRefreshKey, setProviderRefreshKey] = useState(0);
  const [favoriteProviders, setFavoriteProviders] = useState<Provider[]>([]);
  const [favoritesLoading, setFavoritesLoading] = useState(false);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);
  const [favoriteMutatingIds, setFavoriteMutatingIds] = useState<string[]>([]);
  const favoritesRequestId = useRef(0);
  const [favoritesRefreshKey, setFavoritesRefreshKey] = useState(0);

  React.useEffect(() => {
    if (currentScreen !== "date-time-picker" && currentScreen !== "booking-confirm") {
      setAlternativeBookingContext(null);
    }
  }, [currentScreen]);

  const refreshFavorites = useCallback(async () => {
    if (userRole !== "consumer" || !currentUser?.id) {
      favoritesRequestId.current += 1;
      setFavoriteProviders([]);
      setFavoritesLoading(false);
      setFavoritesError(null);
      return;
    }

    const requestId = ++favoritesRequestId.current;
    try {
      setFavoritesLoading(true);
      setFavoritesError(null);
      const providers = await api.getFavorites();
      if (favoritesRequestId.current === requestId) setFavoriteProviders(providers);
    } catch (error) {
      if (favoritesRequestId.current === requestId) {
        setFavoritesError(
          error instanceof Error ? error.message : "Could not load saved providers."
        );
      }
    } finally {
      if (favoritesRequestId.current === requestId) setFavoritesLoading(false);
    }
  }, [currentUser?.id, userRole]);

  useEffect(() => {
    void refreshFavorites();
  }, [activeTab, favoritesRefreshKey, refreshFavorites]);

  const toggleFavorite = useCallback(async (providerId: string) => {
    if (favoriteMutatingIds.includes(providerId)) return;
    const wasFavorite = favoriteProviders.some((provider) => provider.id === providerId);
    setFavoriteMutatingIds((current) => [...current, providerId]);
    setFavoritesError(null);
    favoritesRequestId.current += 1;
    try {
      if (wasFavorite) {
        await api.removeFavorite(providerId);
        setFavoriteProviders((current) =>
          current.filter((provider) => provider.id !== providerId)
        );
      } else {
        const provider = await api.addFavorite(providerId);
        setFavoriteProviders((current) => [
          provider,
          ...current.filter((item) => item.id !== providerId),
        ]);
      }
      setFavoritesRefreshKey((value) => value + 1);
    } catch (error) {
      setFavoritesError(
        error instanceof Error ? error.message : "Could not update saved providers."
      );
    } finally {
      setFavoriteMutatingIds((current) => current.filter((id) => id !== providerId));
    }
  }, [favoriteMutatingIds, favoriteProviders]);

  const handleBookingUpdated = useCallback((updatedBooking: Booking) => {
    setCurrentBooking((previous) =>
      previous?.id === updatedBooking.id ? updatedBooking : previous
    );
    setBookingsRefreshKey((value) => value + 1);
  }, []);

  const handleReviewSubmitted = useCallback(
    ({
      booking,
      review,
      provider,
    }: {
      booking: Booking;
      review: Review;
      provider?: Provider;
    }) => {
      const mergedBooking: Booking =
        review.direction === "CUSTOMER_TO_PROVIDER"
          ? {
              ...booking,
              review: booking.review ?? review,
              customerReview: booking.customerReview ?? review,
            }
          : {
              ...booking,
              providerReview: booking.providerReview ?? review,
            };

      setCurrentBooking((previous) =>
        previous?.id === mergedBooking.id ? mergedBooking : previous
      );
      if (provider) {
        setSelectedProvider((previous: any) =>
          previous?.id === provider.id
            ? {
                ...previous,
                ...provider,
                rating:
                  provider.reviewSummary?.averageRating ??
                  provider.providerProfile?.rating ??
                  previous.rating,
                reviews:
                  provider.reviewSummary?.reviewCount ??
                  provider.providerProfile?.reviewCount ??
                  previous.reviews,
              }
            : previous
        );
        setOwnProviderProfile((previous) =>
          previous?.id === provider.id ? provider : previous
        );
      }
      setBookingsRefreshKey((value) => value + 1);
      setProviderRefreshKey((value) => value + 1);
    },
    []
  );

  const handleProviderPreferencesSaved = useCallback((updatedProvider: Provider) => {
    setOwnProviderProfile(updatedProvider);
    setOwnProviderProfileLoadError(null);
    setCurrentUser((user: any) =>
      user?.id === updatedProvider.id
        ? {
            ...user,
            fullName: updatedProvider.fullName,
            phone: updatedProvider.phone,
            providerProfile: updatedProvider.providerProfile,
          }
        : user
    );
    setOwnProviderProfileSuccess("Working hours and buffer updated.");
    setProviderRefreshKey((value) => value + 1);
  }, []);

  useEffect(() => {
    const providerSearchFlowScreens = [
      "provider-results",
      "provider-profile",
      "provider-reviews",
      "date-time-picker",
    ];
    if (!providerSearchFlowScreens.includes(currentScreen)) {
      setProviderResultsParams(undefined);
    }
  }, [currentScreen]);

  const visibleOwnProviderProfile =
    ownProviderProfile?.id === currentUser?.id ? ownProviderProfile : null;
  const ownProviderProfileError = !currentUser?.id
    ? "Provider profile is unavailable for this account."
    : ownProviderProfileLoadError && ownProviderProfileLoadError.providerId === currentUser.id
      ? ownProviderProfileLoadError.message
      : null;
  const ownProviderProfileLoading = Boolean(
    currentUser?.id &&
    !visibleOwnProviderProfile &&
    !ownProviderProfileError
  ) || ownProviderProfileRefreshing;
  const ownProviderProfileData = visibleOwnProviderProfile?.providerProfile;
  const ownProviderRating =
    visibleOwnProviderProfile?.reviewSummary.averageRating ?? ownProviderProfileData?.rating;

  const beginOwnProviderProfileFieldEdit = (field: keyof ProviderProfileForm) => {
    const details = visibleOwnProviderProfile;
    if (!details?.providerProfile) return;
    setOwnProviderProfileForm({
      fullName: details.fullName,
      phone: details.phone || "",
      trade: details.providerProfile.trade,
      experienceYears: String(details.providerProfile.experienceYears),
      hourlyRate: String(details.providerProfile.hourlyRate),
      sectorsCovered: details.providerProfile.sectorsCovered,
    });
    setOwnProviderProfileSaveError(null);
    setOwnProviderProfileSuccess(null);
    setOwnProviderProfileEditingField(field);
  };

  const saveOwnProviderProfileField = async () => {
    const field = ownProviderProfileEditingField;
    if (!field) return;
    const providerId = currentUser?.id;
    const rawValue = ownProviderProfileForm[field].trim();
    const normalizedPhone = field === "phone" ? normalizePakistanPhone(rawValue) : rawValue;

    if (!providerId) {
      setOwnProviderProfileSaveError("Provider profile is unavailable.");
      return;
    }
    if (field === "phone" && !/^\+923[0-9]{9}$/.test(normalizedPhone)) {
      setOwnProviderProfileSaveError("Enter a valid Pakistani mobile number.");
      return;
    }
    if (field === "experienceYears" &&
      (!Number.isInteger(Number(rawValue)) || Number(rawValue) < 0 || Number(rawValue) > 50)) {
      setOwnProviderProfileSaveError("Experience must be a whole number from 0 to 50.");
      return;
    }
    if (field === "hourlyRate" &&
      (!Number.isFinite(Number(rawValue)) || Number(rawValue) < 200 || Number(rawValue) > 50000)) {
      setOwnProviderProfileSaveError("Hourly rate must be between PKR 200 and PKR 50,000.");
      return;
    }
    if (["fullName", "trade", "sectorsCovered"].includes(field) && !rawValue) {
      setOwnProviderProfileSaveError("This profile field cannot be empty.");
      return;
    }

    try {
      setOwnProviderProfileSaving(true);
      setOwnProviderProfileSaveError(null);
      const data: Parameters<typeof api.updateProviderProfile>[1] = {};
      if (field === "fullName") data.fullName = rawValue;
      else if (field === "phone") data.phone = normalizedPhone;
      else if (field === "trade") data.trade = rawValue;
      else if (field === "experienceYears") data.experienceYears = Number(rawValue);
      else if (field === "hourlyRate") data.hourlyRate = Number(rawValue);
      else if (field === "sectorsCovered") data.sectorsCovered = rawValue;
      const updated = await api.updateProviderProfile(providerId, data);
      setOwnProviderProfile(updated);
      setCurrentUser((user: any) =>
        user?.id === updated.id
          ? { ...user, fullName: updated.fullName, phone: updated.phone, providerProfile: updated.providerProfile }
          : user
      );
      setOwnProviderProfileEditingField(null);
      setOwnProviderProfileSuccess(
        `${PROVIDER_PROFILE_FIELDS.find((item) => item.key === field)?.label} updated.`
      );
    } catch (error) {
      setOwnProviderProfileSaveError(
        error instanceof Error ? error.message : "Could not save your profile. Please try again."
      );
    } finally {
      setOwnProviderProfileSaving(false);
    }
  };

  const retryOwnProviderProfile = () => {
    const providerId = currentUser?.id;
    if (!providerId) return;
    setOwnProviderProfileLoadError(null);
    setOwnProviderProfileRefreshing(true);
    void loadOwnProviderProfile(providerId).finally(() => setOwnProviderProfileRefreshing(false));
  };

  const openDateTimePicker = (
    provider: any,
    caller: DateTimePickerCaller,
    booking?: Booking,
    proposalMode: "reschedule" | "reschedule-counter" = "reschedule",
    preserveAlternativeBookingContext = false
  ) => {
    if (!preserveAlternativeBookingContext) setAlternativeBookingContext(null);
    setSelectedProvider(provider);
    setDateTimeCaller(caller);
    setDateTimeMode(booking ? proposalMode : "booking");
    setReschedulingBooking(booking || null);
    setBookingDate("");
    setBookingSlot(null);
    setCurrentScreen("date-time-picker");
  };

  const openProviderBooking = (provider: Provider) => {
    const selected = {
      ...provider,
      name: provider.fullName,
      trade: provider.providerProfile?.trade,
      rate: provider.providerProfile?.hourlyRate,
    };
    setSelectedTrade(provider.providerProfile?.trade || null);
    openDateTimePicker(selected, "main");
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

  const handleMatchingPreferencesContinue = async (matchingPreferences: string[]) => {
    if (userRole !== "consumer") {
      handleLoginSuccess(userRole, currentUser ? { ...currentUser, matchingPreferences } : currentUser);
      return;
    }

    setPreferencesSaving(true);
    setPreferencesSaveError(null);
    try {
      const updatedUser = await api.updateProfile({
        preferredTime:
          currentUser?.preferredTime !== undefined
            ? currentUser.preferredTime
            : currentUser?.customerProfile?.preferredTime ?? null,
        matchingPreferences,
      });
      handleLoginSuccess("consumer", updatedUser);
    } catch (error) {
      setPreferencesSaveError(
        error instanceof Error ? error.message : "Could not save your preferences. Please retry."
      );
    } finally {
      setPreferencesSaving(false);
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
            initialSelected={currentUser?.customerProfile?.matchingPreferences ?? []}
            saving={preferencesSaving}
            saveError={preferencesSaveError}
            onBack={() => setCurrentScreen("time-preference")}
            onContinue={(matchingPreferences) => void handleMatchingPreferencesContinue(matchingPreferences)}
          />
        );

      case "admin":
        return (
          <View style={{ flex: 1 }}>
            <View style={styles.adminTopBar}>
              <Text style={styles.adminTitle}>Admin Portal</Text>
              <TouchableOpacity onPress={handleSignOut} style={styles.signOutBtn}>
                <BrandIcon icon={LogOut} variant="inline" size={16} />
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

      case "booking-chat":
        return currentBooking ? (
          <HzChatScreen
            bookingId={currentBooking.id}
            bookingCode={currentBooking.bookingCode}
            currentUserId={currentUser?.id || ""}
            onBack={goBack}
          />
        ) : (
          <View style={styles.tabContent}>
            <Text style={styles.profileError}>Select a booking before opening its chat.</Text>
            <HzButton label="Back to bookings" onPress={() => setCurrentScreen("main")} />
          </View>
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
            navigationParams={providerResultsParams}
            searchQuery={searchQuery}
            refreshKey={providerRefreshKey}
            favoriteProviderIds={favoriteProviders.map((provider) => provider.id)}
            favoriteMutatingIds={favoriteMutatingIds}
            favoriteError={favoritesError}
            onToggleFavorite={(providerId) => void toggleFavorite(providerId)}
            onSearchChange={setSearchQuery}
            onBack={() => setCurrentScreen("main")}
            onViewProfile={(p) => {
              setSelectedProvider(p);
              setProviderProfileReturnScreen("provider-results");
              setCurrentScreen("provider-profile");
            }}
            onBookProvider={(p) => {
              openDateTimePicker(p, "provider-results");
            }}
            onSelectAlternativeProvider={(provider, bookingId) => {
              const selectedProvider = {
                ...provider,
                name: provider.fullName,
                trade: provider.providerProfile?.trade,
                rate: provider.providerProfile?.hourlyRate,
              };
              setAlternativeBookingContext({ bookingId, provider });
              openDateTimePicker(
                selectedProvider,
                "provider-results",
                undefined,
                "reschedule",
                true
              );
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
            refreshKey={providerRefreshKey}
            isFavorite={favoriteProviders.some((provider) => provider.id === selectedProvider?.id)}
            favoritePending={Boolean(selectedProvider?.id && favoriteMutatingIds.includes(selectedProvider.id))}
            favoriteError={favoritesError}
            onToggleFavorite={(providerId) => void toggleFavorite(providerId)}
            onBack={() => setCurrentScreen(providerProfileReturnScreen)}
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
            onReviewSubmitted={(booking, review) =>
              handleReviewSubmitted({ booking, review })
            }
          />
        );

      case "provider-preferences":
        return (
          <HzProviderSchedulePreferencesScreen
            key={currentUser?.id}
            providerId={currentUser?.id}
            initialProvider={visibleOwnProviderProfile}
            onBack={() => setCurrentScreen("main")}
            onSaved={handleProviderPreferencesSaved}
          />
        );

      case "date-time-picker":
        return (
          <HzDateTimePickerScreen
            providerId={dateTimeMode !== "booking"
              ? reschedulingBooking?.providerId
              : selectedProvider?.id}
            mode={dateTimeMode === "booking" ? "booking" : "reschedule"}
            bookingId={reschedulingBooking?.id}
            alternativeBookingContext={alternativeBookingContext || undefined}
            callerScreen={dateTimeCaller}
            onBack={(callerScreen) => {
              setAlternativeBookingContext(null);
              setCurrentScreen(callerScreen);
            }}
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
            selectedProvider={dateTimeMode !== "booking" && reschedulingBooking
              ? {
                  id: reschedulingBooking.providerId,
                  name: reschedulingBooking.provider?.fullName,
                  trade: reschedulingBooking.serviceCategory,
                  rate: reschedulingBooking.estimatedPrice,
                }
              : selectedProvider}
            currentUser={currentUser}
            customerProfile={currentUser?.customerProfile}
            mode={dateTimeMode}
            existingBooking={reschedulingBooking || undefined}
            alternativeBookingContext={alternativeBookingContext || undefined}
            onBack={() => setCurrentScreen("date-time-picker")}
            onConfirm={(b) => {
              if (!b) return;
              setCurrentBooking(b);
              setAlternativeBookingContext(null);
              if (dateTimeMode !== "booking") {
                handleBookingUpdated(b);
                resetNavigation(
                  dateTimeCaller,
                  dateTimeCaller === "main" ? undefined : "main"
                );
              } else {
                resetNavigation(
                  b.status === "SCHEDULED" ? "job-status" : "awaiting",
                  "main"
                );
              }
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
            onReschedule={(booking, proposalMode) =>
              openDateTimePicker(null, "awaiting", booking, proposalMode)
            }
            onBookingUpdated={handleBookingUpdated}
            onChat={(booking) => {
              setCurrentBooking(booking);
              setCurrentScreen("booking-chat");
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
            onFindAlternatives={(params) => {
              setProviderResultsParams(params);
              setSelectedTrade(currentBooking?.serviceCategory || selectedTrade);
              setCurrentScreen("provider-results");
            }}
            onGoHome={() => {
              setActiveTab("explore");
              setCurrentScreen("main");
            }}
          />
        );

      case "job-status":
        return (
          <HzJobStatusScreen
            booking={currentBooking || undefined}
            onBack={() => setCurrentScreen("main")}
            onBookingUpdated={handleBookingUpdated}
            onReschedule={(booking, proposalMode) => {
              setCurrentBooking(booking);
              openDateTimePicker(null, "job-status", booking, proposalMode);
            }}
            onChat={(booking) => {
              setCurrentBooking(booking);
              setCurrentScreen("booking-chat");
            }}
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
            onBookingUpdated={handleBookingUpdated}
            onReviewSubmitted={handleReviewSubmitted}
          />
        );

      case "provider-active-job":
        return (
          <HzProviderActiveJobScreen
            booking={currentBooking || undefined}
            onBack={() => setCurrentScreen("main")}
            onFinishJob={() => setCurrentScreen("main")}
            onBookingUpdated={handleBookingUpdated}
            onReviewSubmitted={(booking, review) =>
              handleReviewSubmitted({ booking, review })
            }
            onReschedule={(booking, proposalMode) =>
              openDateTimePicker(null, "provider-active-job", booking, proposalMode)
            }
            onChat={(booking) => {
              setCurrentBooking(booking);
              setCurrentScreen("booking-chat");
            }}
          />
        );

      // MAIN TAB NAVIGATION (CONSUMER & PROVIDER)
      case "main":
      default:
        return (
          <View style={{ flex: 1 }}>
            {userRole === "consumer" &&
            activeTab !== "favourites" &&
            favoritesError ? (
              <TouchableOpacity
                onPress={() => void refreshFavorites()}
                style={{
                  marginHorizontal: 12,
                  marginTop: 8,
                  padding: 10,
                  borderRadius: 10,
                  backgroundColor: BRAND.ice,
                }}
                accessibilityRole="button"
              >
                <Text style={{ color: BRAND.navy, fontSize: 12, textAlign: "center" }}>
                  {favoritesError} Tap to retry.
                </Text>
              </TouchableOpacity>
            ) : null}
            {/* Consumer Tab Views */}
            {userRole === "consumer" && (
              <>
                {activeTab === "explore" && (
                  <HzHomeScreen
                    user={currentUser}
                    searchQuery={searchQuery}
                    onSearchChange={setSearchQuery}
                    onSelectTrade={setSelectedTrade}
                    onBookProvider={openProviderBooking}
                    favoriteProviderIds={favoriteProviders.map((provider) => provider.id)}
                    favoriteMutatingIds={favoriteMutatingIds}
                    favoriteError={favoritesError}
                    onToggleFavorite={(providerId) => void toggleFavorite(providerId)}
                    onViewProvider={(provider) => {
                      setSelectedProvider(provider);
                      setProviderProfileReturnScreen("main");
                      setCurrentScreen("provider-profile");
                    }}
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
                    refreshKey={bookingsRefreshKey}
                    onFindAlternatives={(params) => {
                      setProviderResultsParams(params);
                      setCurrentScreen("provider-results");
                    }}
                    onReschedule={(booking, proposalMode) =>
                      openDateTimePicker(null, "main", booking, proposalMode)
                    }
                    onChat={(booking) => {
                      setCurrentBooking(booking);
                      setCurrentScreen("booking-chat");
                    }}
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
                  <ScrollView style={styles.tabContent} contentContainerStyle={{ gap: 12 }}>
                    <Text style={styles.tabHeading}>Saved Providers</Text>
                    {favoritesLoading ? (
                      <ActivityIndicator color={BRAND.navy} />
                    ) : favoritesError ? (
                      <HzCard style={{ padding: 16, gap: 10 }}>
                        <Text style={{ color: BRAND.navy, textAlign: "center" }}>
                          {favoritesError}
                        </Text>
                        <HzButton
                          label="Retry"
                          variant="secondary"
                          onPress={() => void refreshFavorites()}
                        />
                      </HzCard>
                    ) : favoriteProviders.length === 0 ? (
                      <HzCard style={{ padding: 20, alignItems: "center", gap: 8 }}>
                        <BrandIcon icon={Heart} variant="badge" size={20} />
                        <Text style={{ color: BRAND.navy, fontWeight: "700" }}>
                          No saved providers yet
                        </Text>
                        <Text style={{ color: BRAND.navy75, textAlign: "center", fontSize: 12 }}>
                          Save a provider from Explore, search results, or their profile.
                        </Text>
                      </HzCard>
                    ) : (
                      favoriteProviders.map((provider) => {
                        const profile = provider.providerProfile;
                        const pending = favoriteMutatingIds.includes(provider.id);
                        return (
                          <HzCard key={provider.id} style={{ padding: 14 }}>
                            <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                              <ProviderAvatar
                                name={provider.fullName}
                                avatarUrl={profile?.avatarUrl}
                                size={48}
                              />
                              <TouchableOpacity
                                style={{ flex: 1 }}
                                onPress={() => {
                                  setSelectedProvider(provider);
                                  setProviderProfileReturnScreen("main");
                                  setCurrentScreen("provider-profile");
                                }}
                                accessibilityRole="button"
                              >
                                <Text style={{ color: BRAND.navy, fontWeight: "700" }}>
                                  {provider.fullName}
                                </Text>
                                <Text style={{ color: BRAND.navy75, fontSize: 12, marginTop: 2 }}>
                                  {profile?.trade || "Service provider"} •{" "}
                                  {profile?.sectorsCovered || "Islamabad"}
                                </Text>
                                <Text style={{ color: BRAND.navy75, fontSize: 11, marginTop: 2 }}>
                                  {provider.reviewSummary?.averageRating?.toFixed(1) ?? "No rating"}{" "}
                                  ({provider.reviewSummary?.reviewCount ?? 0} reviews)
                                </Text>
                              </TouchableOpacity>
                            </View>
                            <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
                              <HzButton
                                label="Book"
                                style={{ flex: 1, height: 40 }}
                                onPress={() => openProviderBooking(provider)}
                              />
                              <HzButton
                                label={pending ? "Removing…" : "Remove"}
                                variant="secondary"
                                disabled={pending}
                                style={{ flex: 1, height: 40 }}
                                onPress={() => void toggleFavorite(provider.id)}
                              />
                            </View>
                          </HzCard>
                        );
                      })
                    )}
                  </ScrollView>
                )}
                {activeTab === "profile" && (
                  <ScrollView style={styles.tabContent}>
                    <Text style={styles.tabHeading}>Consumer Profile</Text>
                    <HzCard style={styles.profileCard}>
                      <View style={styles.profileHero}>
                        <View style={styles.heroAvatar}>
                          <Text style={styles.heroAvatarText}>
                            {currentUser?.fullName ? currentUser.fullName.charAt(0) : "?"}
                          </Text>
                        </View>
                        <Text style={styles.heroName}>{currentUser?.fullName || "Name not provided"}</Text>
                        <Text style={styles.heroMeta}>{currentUser?.email || "Email not provided"}</Text>
                      </View>
                      {CUSTOMER_PROFILE_FIELDS.map((field) => {
                        const value = field.key === "fullName"
                          ? currentUser?.fullName || ""
                          : field.key === "phone"
                            ? currentUser?.phone || ""
                            : currentUser?.customerProfile?.[field.key] || "";
                        const isEditing = profileEditingField === field.key;
                        return (
                          <View key={field.key} style={styles.inlineProfileField}>
                            <Text style={styles.profileFormLabel}>{field.label}</Text>
                            <View style={styles.inlineProfileRow}>
                              {isEditing ? (
                                <>
                                  <TextInput
                                    autoFocus
                                    style={[styles.profileInput, styles.inlineProfileInput]}
                                    value={profileForm[field.key]}
                                    placeholder={field.placeholder}
                                    placeholderTextColor={BRAND.navy58}
                                    keyboardType={field.key === "phone" ? "phone-pad" : "default"}
                                    autoCapitalize={field.key === "phone" ? "none" : "words"}
                                    onChangeText={(next) =>
                                      setProfileForm((form) => ({ ...form, [field.key]: next }))
                                    }
                                  />
                                  <TouchableOpacity
                                    style={styles.inlineIconButton}
                                    accessibilityLabel={`Save ${field.label}`}
                                    disabled={profileSaving}
                                    onPress={() => void saveProfileField()}
                                  >
                                    {profileSaving ? (
                                      <ActivityIndicator size="small" color={BRAND.navy} />
                                    ) : (
                                      <BrandIcon icon={Check} variant="inline" size={16} />
                                    )}
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={styles.inlineIconButton}
                                    accessibilityLabel={`Cancel editing ${field.label}`}
                                    disabled={profileSaving}
                                    onPress={() => {
                                      setProfileEditingField(null);
                                      setProfileError(null);
                                    }}
                                  >
                                    <BrandIcon icon={X} variant="inline" size={16} />
                                  </TouchableOpacity>
                                </>
                              ) : (
                                <>
                                  <Text style={styles.inlineProfileValue}>
                                    {value || `${field.label} not provided`}
                                  </Text>
                                  <TouchableOpacity
                                    style={styles.inlineIconButton}
                                    accessibilityLabel={`Edit ${field.label}`}
                                    onPress={() => beginProfileFieldEdit(field.key)}
                                  >
                                    <BrandIcon icon={Pencil} variant="inline" size={15} />
                                  </TouchableOpacity>
                                </>
                              )}
                            </View>
                            {isEditing && profileError ? (
                              <Text style={styles.profileError}>{profileError}</Text>
                            ) : null}
                          </View>
                        );
                      })}
                      {profileSuccess ? <Text style={styles.profileSuccess}>{profileSuccess}</Text> : null}

                      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
                        <BrandIcon icon={LogOut} variant="inline" size={16} />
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
                    refreshKey={providerRefreshKey}
                    onBack={goBack}
                    onViewJob={(b) => {
                      if (b) setCurrentBooking(b);
                      setCurrentScreen("provider-active-job");
                    }}
                    onBookingUpdated={handleBookingUpdated}
                    onReschedule={(booking, proposalMode) => {
                      setCurrentBooking(booking);
                      openDateTimePicker(null, "main", booking, proposalMode);
                    }}
                    onChat={(booking) => {
                      setCurrentBooking(booking);
                      setCurrentScreen("booking-chat");
                    }}
                    onViewInbox={() => setActiveTab("inbox")}
                    onViewServiceHistory={() => setCurrentScreen("provider-service-history")}
                  />
                )}
                {activeTab === "inbox" && (
                  <HzProviderInboxScreen
                    providerId={currentUser?.id}
                    onBack={() => setActiveTab("dashboard")}
                    onReschedule={(booking, proposalMode) => {
                      setCurrentBooking(booking);
                      openDateTimePicker(
                        null,
                        "main",
                        booking,
                        proposalMode
                      );
                    }}
                    onChat={(booking) => {
                      setCurrentBooking(booking);
                      setCurrentScreen("booking-chat");
                    }}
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
                      {ownProviderProfileLoading ? (
                        <View style={styles.providerProfileStatus}>
                          <ActivityIndicator color={COLORS.navy} />
                          <Text style={styles.profileMeta}>Loading your provider profile…</Text>
                        </View>
                      ) : null}
                      {ownProviderProfileError ? (
                        <View style={styles.providerProfileStatus}>
                          <Text style={styles.profileError}>{ownProviderProfileError}</Text>
                          {currentUser?.id ? (
                            <TouchableOpacity
                              style={styles.profileRetryButton}
                              onPress={retryOwnProviderProfile}
                            >
                              <Text style={styles.profileRetryText}>Retry</Text>
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : null}
                      {visibleOwnProviderProfile && ownProviderProfileData ? (
                        <>
                          <View style={styles.profileHero}>
                            <View style={styles.heroAvatar}>
                              <Text style={styles.heroAvatarText}>
                                {visibleOwnProviderProfile.fullName.charAt(0) || "?"}
                              </Text>
                            </View>
                            <Text style={styles.heroName}>{visibleOwnProviderProfile.fullName}</Text>
                            <Text style={styles.heroMeta}>
                              {visibleOwnProviderProfile.email || "Email not provided"}
                            </Text>
                          </View>
                          {PROVIDER_PROFILE_FIELDS.map((field) => {
                            const isEditing = ownProviderProfileEditingField === field.key;
                            const value = field.key === "fullName"
                              ? visibleOwnProviderProfile.fullName
                              : field.key === "phone"
                                ? visibleOwnProviderProfile.phone || ""
                                : field.key === "trade"
                                  ? ownProviderProfileData.trade
                                  : field.key === "experienceYears"
                                    ? String(ownProviderProfileData.experienceYears)
                                    : field.key === "hourlyRate"
                                      ? String(ownProviderProfileData.hourlyRate)
                                      : ownProviderProfileData.sectorsCovered;
                            const displayValue = field.key === "hourlyRate"
                              ? `PKR ${value} / hour`
                              : field.key === "experienceYears"
                                ? `${value} years`
                                : value || `${field.label} not provided`;
                            return (
                              <View key={field.key} style={styles.inlineProfileField}>
                                <Text style={styles.profileFormLabel}>{field.label}</Text>
                                <View style={styles.inlineProfileRow}>
                                  {isEditing ? (
                                    <>
                                      <TextInput
                                        autoFocus
                                        style={[styles.profileInput, styles.inlineProfileInput]}
                                        value={ownProviderProfileForm[field.key]}
                                        placeholder={field.placeholder}
                                        placeholderTextColor={BRAND.navy58}
                                        keyboardType={
                                          field.key === "phone"
                                            ? "phone-pad"
                                            : field.key === "experienceYears" || field.key === "hourlyRate"
                                              ? "numeric"
                                              : "default"
                                        }
                                        autoCapitalize={field.key === "phone" ? "none" : "words"}
                                        onChangeText={(next) =>
                                          setOwnProviderProfileForm((form) => ({
                                            ...form,
                                            [field.key]: next,
                                          }))
                                        }
                                      />
                                      <TouchableOpacity
                                        style={styles.inlineIconButton}
                                        accessibilityLabel={`Save ${field.label}`}
                                        disabled={ownProviderProfileSaving}
                                        onPress={() => void saveOwnProviderProfileField()}
                                      >
                                        {ownProviderProfileSaving ? (
                                          <ActivityIndicator size="small" color={BRAND.navy} />
                                        ) : (
                                          <BrandIcon icon={Check} variant="inline" size={16} />
                                        )}
                                      </TouchableOpacity>
                                      <TouchableOpacity
                                        style={styles.inlineIconButton}
                                        accessibilityLabel={`Cancel editing ${field.label}`}
                                        disabled={ownProviderProfileSaving}
                                        onPress={() => {
                                          setOwnProviderProfileEditingField(null);
                                          setOwnProviderProfileSaveError(null);
                                        }}
                                      >
                                        <BrandIcon icon={X} variant="inline" size={16} />
                                      </TouchableOpacity>
                                    </>
                                  ) : (
                                    <>
                                      <Text style={styles.inlineProfileValue}>{displayValue}</Text>
                                      <TouchableOpacity
                                        style={styles.inlineIconButton}
                                        accessibilityLabel={`Edit ${field.label}`}
                                        onPress={() => beginOwnProviderProfileFieldEdit(field.key)}
                                      >
                                        <BrandIcon icon={Pencil} variant="inline" size={15} />
                                      </TouchableOpacity>
                                    </>
                                  )}
                                </View>
                                {isEditing && ownProviderProfileSaveError ? (
                                  <Text style={styles.profileError}>{ownProviderProfileSaveError}</Text>
                                ) : null}
                              </View>
                            );
                          })}
                          <View style={styles.providerStats}>
                            <View style={styles.providerStat}>
                              <Text style={styles.providerStatValue}>
                                {typeof ownProviderRating === "number" ? ownProviderRating.toFixed(1) : "—"}
                              </Text>
                              <Text style={styles.providerStatLabel}>Rating</Text>
                            </View>
                            <View style={styles.providerStat}>
                              <Text style={styles.providerStatValue}>
                                {visibleOwnProviderProfile.completedJobs ?? 0}
                              </Text>
                              <Text style={styles.providerStatLabel}>Completed jobs</Text>
                            </View>
                            <View style={styles.providerStat}>
                              <Text style={styles.providerStatValue}>
                                {visibleOwnProviderProfile.reviewSummary.reviewCount}
                              </Text>
                              <Text style={styles.providerStatLabel}>Reviews</Text>
                            </View>
                          </View>

                          <View style={styles.providerHours}>
                            <Text style={styles.providerHoursHeading}>Working hours &amp; buffer</Text>
                            <View style={styles.providerHoursRow}>
                              <Text style={styles.providerHoursDay}>Buffer between jobs</Text>
                              <Text style={styles.providerHoursWindows}>
                                {ownProviderProfileData.bufferMinutes ?? 30} minutes
                              </Text>
                            </View>
                            {WEEKDAY_LABELS.map((day, dayOfWeek) => {
                              const windows =
                                ownProviderProfileData.workingHours?.filter(
                                  (window) => window.dayOfWeek === dayOfWeek && window.isWorkingDay
                                ) || [];
                              if (windows.length === 0) return null;
                              return (
                                <View key={day} style={styles.providerHoursRow}>
                                  <Text style={styles.providerHoursDay}>{day}</Text>
                                  <Text style={styles.providerHoursWindows}>
                                    {windows
                                      .map(
                                        (window) =>
                                          `${formatProviderShiftTime(window.startTime)} – ${formatProviderShiftTime(window.endTime)}`
                                      )
                                      .join(", ")}
                                  </Text>
                                </View>
                              );
                            })}
                            {!ownProviderProfileData.workingHours?.some((window) => window.isWorkingDay) ? (
                              <Text style={styles.profileDetail}>No active working hours</Text>
                            ) : null}
                          </View>
                          {ownProviderProfileSuccess ? (
                            <Text style={styles.profileSuccess}>{ownProviderProfileSuccess}</Text>
                          ) : null}
                          {ownProviderProfileRefreshing ? (
                            <ActivityIndicator size="small" color={COLORS.navy} />
                          ) : null}
                          <TouchableOpacity
                            style={styles.editPreferencesButton}
                            onPress={() => setCurrentScreen("provider-preferences")}
                          >
                            <BrandIcon icon={Clock} variant="inline" size={16} color={BRAND.navy} />
                            <Text style={styles.editPreferencesButtonText}>
                              Edit Working Hours &amp; Preferences
                            </Text>
                          </TouchableOpacity>
                          <Text style={styles.profileDetail}>
                            Update weekly working hours and buffer minutes between jobs.
                          </Text>
                        </>
                      ) : null}

                      <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
                        <BrandIcon icon={LogOut} variant="inline" size={16} />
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
    backgroundColor: Platform.OS === "web" ? BRAND.ice : BRAND.white,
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
    backgroundColor: BRAND.white,
    borderLeftWidth: 1,
    borderRightWidth: 1,
    borderColor: BRAND.navy14,
    shadowColor: BRAND.navy,
    shadowOpacity: 0.08,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 2 },
  },
  sessionError: {
    backgroundColor: BRAND.ice,
    color: BRAND.navy,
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
    backgroundColor: BRAND.white,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: BRAND.navy14,
  },
  adminTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: BRAND.navy,
  },
  signOutBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  signOutText: {
    fontSize: 13,
    fontWeight: "600",
    color: BRAND.navy,
  },
  tabContent: {
    flex: 1,
    backgroundColor: BRAND.white,
    padding: 16,
  },
  tabHeading: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
    marginBottom: 16,
  },
  profileCard: {
    alignItems: "stretch",
    paddingVertical: 24,
    gap: 6,
  },
  profileHero: {
    alignItems: "center",
    backgroundColor: BRAND.navy,
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
    marginBottom: 8,
    gap: 4,
  },
  heroAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: BRAND.ice,
    marginBottom: 4,
  },
  heroAvatarText: { color: BRAND.navy, fontSize: 24, fontWeight: "800" },
  heroName: { color: BRAND.white, fontSize: 18, fontWeight: "700", textAlign: "center" },
  heroMeta: { color: BRAND.ice, fontSize: 12, textAlign: "center" },
  inlineProfileField: {
    alignSelf: "stretch",
    paddingVertical: 5,
    gap: 4,
  },
  inlineProfileRow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  inlineProfileValue: {
    flex: 1,
    minWidth: 0,
    color: BRAND.navy,
    fontSize: 13,
    flexShrink: 1,
  },
  inlineProfileInput: { flex: 1, minWidth: 0, minHeight: 40, paddingHorizontal: 8 },
  inlineIconButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    backgroundColor: BRAND.ice,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: BRAND.navy,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  avatarText: {
    fontSize: 24,
    fontWeight: "700",
    color: BRAND.white,
  },
  profileName: {
    fontSize: 18,
    fontWeight: "700",
    color: BRAND.navy,
  },
  profileMeta: {
    fontSize: 13,
    color: BRAND.navy58,
  },
  profileDetail: {
    fontSize: 13,
    color: BRAND.navy75,
    textAlign: "center",
    marginTop: 2,
  },
  providerProfileStatus: {
    width: "100%",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
  },
  profileRetryButton: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: BRAND.ice,
  },
  profileRetryText: {
    color: COLORS.navy,
    fontSize: 13,
    fontWeight: "700",
  },
  providerStats: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-around",
    backgroundColor: BRAND.ice50,
    borderRadius: 12,
    paddingVertical: 12,
    marginTop: 10,
  },
  providerStat: {
    flex: 1,
    alignItems: "center",
    gap: 3,
  },
  providerStatValue: {
    color: COLORS.navy,
    fontSize: 17,
    fontWeight: "800",
  },
  providerStatLabel: {
    color: BRAND.navy58,
    fontSize: 10,
    textAlign: "center",
  },
  providerHours: {
    width: "100%",
    gap: 8,
    marginTop: 12,
  },
  providerHoursHeading: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "left",
  },
  providerHoursRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 8,
  },
  providerHoursDay: {
    color: BRAND.navy75,
    fontSize: 12,
    fontWeight: "600",
  },
  providerHoursWindows: {
    flex: 1,
    color: BRAND.navy75,
    fontSize: 12,
    textAlign: "right",
  },
  profileSuccess: {
    color: BRAND.navy,
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    marginTop: 6,
  },
  profileForm: {
    width: "100%",
    gap: 10,
    marginTop: 10,
  },
  profileFormField: {
    gap: 5,
  },
  profileFormLabel: {
    color: BRAND.navy,
    fontSize: 12,
    fontWeight: "600",
  },
  profileInput: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: BRAND.navy14,
    backgroundColor: BRAND.white,
    paddingHorizontal: 12,
    color: BRAND.navy,
    fontSize: 14,
  },
  profileError: {
    color: BRAND.navy,
    textAlign: "center",
    fontSize: 12,
  },
  profileActions: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  profileActionButton: {
    flex: 1,
    minHeight: 42,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
  },
  profileCancelButton: {
    backgroundColor: BRAND.ice,
  },
  profileSaveButton: {
    backgroundColor: COLORS.navy,
  },
  profileCancelText: {
    color: BRAND.navy75,
    fontSize: 13,
    fontWeight: "600",
  },
  profileSaveText: {
    color: BRAND.white,
    fontSize: 13,
    fontWeight: "600",
  },
  editProfileButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 12,
  },
  editProfileButtonText: {
    color: BRAND.white,
    fontSize: 13,
    fontWeight: "600",
  },
  editPreferencesButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: BRAND.white,
    borderWidth: 1.5,
    borderColor: BRAND.navy,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 10,
  },
  editPreferencesButtonText: {
    color: BRAND.navy,
    fontSize: 13,
    fontWeight: "600",
  },
  profileSector: {
    fontSize: 13,
    color: BRAND.navy75,
    fontWeight: "600",
    marginTop: 4,
  },
  signOutButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: BRAND.ice,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    marginTop: 20,
  },
  signOutButtonText: {
    color: BRAND.navy,
    fontSize: 13,
    fontWeight: "600",
  },
});
