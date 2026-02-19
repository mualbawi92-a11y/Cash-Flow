import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import { Platform } from "react-native";
import { getApiUrl } from "./query-client";

const TRANSACTION_COUNT_KEY = "app_transaction_count";
const SUBSCRIPTION_KEY = "app_subscription";
const ACTIVATION_CODE_KEY = "app_activation_code";
const DEVICE_ID_KEY = "app_device_id";
const FREE_LIMIT = 100;

export const CONTACT_INFO = {
  phone: "07XXXXXXXXX",
  whatsapp: "07XXXXXXXXX",
};

export interface SubscriptionStatus {
  isSubscribed: boolean;
  transactionCount: number;
  remainingFree: number;
  isLimitReached: boolean;
  activationCode?: string;
}

async function getDeviceId(): Promise<string> {
  try {
    const cached = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (cached) return cached;

    let deviceId: string | null = null;

    if (Platform.OS === "android") {
      deviceId = Application.getAndroidId();
    } else if (Platform.OS === "ios") {
      deviceId = await Application.getIosIdForVendorAsync();
    }

    if (!deviceId) {
      deviceId = `web-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    }

    await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    return deviceId;
  } catch {
    const fallback = `fallback-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    await AsyncStorage.setItem(DEVICE_ID_KEY, fallback);
    return fallback;
  }
}

export async function getSubscriptionStatus(): Promise<SubscriptionStatus> {
  try {
    const serverActivated = await checkServerActivation();
    if (serverActivated) {
      const code = await AsyncStorage.getItem(ACTIVATION_CODE_KEY);
      return {
        isSubscribed: true,
        transactionCount: 0,
        remainingFree: FREE_LIMIT,
        isLimitReached: false,
        activationCode: code || undefined,
      };
    }

    const subscribed = await AsyncStorage.getItem(SUBSCRIPTION_KEY);
    if (subscribed === "true") {
      const code = await AsyncStorage.getItem(ACTIVATION_CODE_KEY);
      return {
        isSubscribed: true,
        transactionCount: 0,
        remainingFree: FREE_LIMIT,
        isLimitReached: false,
        activationCode: code || undefined,
      };
    }

    const countStr = await AsyncStorage.getItem(TRANSACTION_COUNT_KEY);
    const count = countStr ? parseInt(countStr, 10) : 0;

    return {
      isSubscribed: false,
      transactionCount: count,
      remainingFree: Math.max(0, FREE_LIMIT - count),
      isLimitReached: count >= FREE_LIMIT,
    };
  } catch {
    return {
      isSubscribed: false,
      transactionCount: 0,
      remainingFree: FREE_LIMIT,
      isLimitReached: false,
    };
  }
}

export async function checkServerActivation(): Promise<boolean> {
  try {
    const deviceId = await getDeviceId();
    const response = await fetch(new URL("/api/check-activation", getApiUrl()).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: deviceId }),
    });
    const data = await response.json();
    
    if (data.activated) {
      await AsyncStorage.setItem(SUBSCRIPTION_KEY, "true");
      if (data.code) {
        await AsyncStorage.setItem(ACTIVATION_CODE_KEY, data.code);
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function incrementTransactionCount(): Promise<SubscriptionStatus> {
  const status = await getSubscriptionStatus();
  
  if (status.isSubscribed) {
    return status;
  }

  const newCount = status.transactionCount + 1;
  await AsyncStorage.setItem(TRANSACTION_COUNT_KEY, newCount.toString());

  return {
    isSubscribed: false,
    transactionCount: newCount,
    remainingFree: Math.max(0, FREE_LIMIT - newCount),
    isLimitReached: newCount >= FREE_LIMIT,
  };
}

export async function activateWithCode(code: string): Promise<boolean> {
  if (!code || code.trim().length < 6) {
    return false;
  }

  try {
    const deviceId = await getDeviceId();
    const cleanCode = code.toUpperCase().trim();
    
    const response = await fetch(new URL("/api/activate", getApiUrl()).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: cleanCode, device_id: deviceId }),
    });

    const data = await response.json();
    
    if (data.success) {
      await AsyncStorage.setItem(SUBSCRIPTION_KEY, "true");
      await AsyncStorage.setItem(ACTIVATION_CODE_KEY, cleanCode);
      return true;
    }
    
    return false;
  } catch {
    return false;
  }
}

export async function deactivateSubscription(): Promise<void> {
  await AsyncStorage.setItem(SUBSCRIPTION_KEY, "false");
  await AsyncStorage.removeItem(ACTIVATION_CODE_KEY);
}

export async function resetTransactionCount(): Promise<void> {
  await AsyncStorage.setItem(TRANSACTION_COUNT_KEY, "0");
}

export function getFreeLimit(): number {
  return FREE_LIMIT;
}
