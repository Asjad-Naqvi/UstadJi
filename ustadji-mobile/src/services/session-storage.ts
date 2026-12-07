import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const ACCESS_TOKEN_KEY = "ustadji.accessToken";

function getWebStorage(): Storage {
  if (typeof window === "undefined" || !window.localStorage) {
    throw new Error("Browser storage is unavailable.");
  }
  return window.localStorage;
}

export async function readStoredAccessToken(): Promise<string | null> {
  if (Platform.OS === "web") {
    return getWebStorage().getItem(ACCESS_TOKEN_KEY);
  }
  return AsyncStorage.getItem(ACCESS_TOKEN_KEY);
}

export async function storeAccessToken(token: string): Promise<void> {
  if (Platform.OS === "web") {
    getWebStorage().setItem(ACCESS_TOKEN_KEY, token);
    return;
  }
  await AsyncStorage.setItem(ACCESS_TOKEN_KEY, token);
}

export async function removeStoredAccessToken(): Promise<void> {
  if (Platform.OS === "web") {
    getWebStorage().removeItem(ACCESS_TOKEN_KEY);
    return;
  }
  await AsyncStorage.removeItem(ACCESS_TOKEN_KEY);
}
