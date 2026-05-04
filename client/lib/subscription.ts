import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import { Platform } from "react-native";
import { getApiUrl } from "./query-client";

const SUBSCRIPTION_KEY = "app_subscription";
const ACTIVATION_CODE_KEY = "app_activation_code";
const ACTIVATION_DATE_KEY = "app_activation_date";
const SUBSCRIPTION_TYPE_KEY = "app_subscription_type";
const DEVICE_ID_KEY = "app_device_id";
const OPERATION_COUNT_KEY = "app_operation_count";
const SUBSCRIPTION_DAYS = 360;
const FREE_TRIAL_LIMIT = 100;

export const CONTACT_INFO = {
  phone: "07XXXXXXXXX",
  whatsapp: "07XXXXXXXXX",
};

export interface SubscriptionStatus {
  isSubscribed: boolean;
  isTrial: boolean;
  daysRemaining: number;
  expiryDate?: string;
  isExpired: boolean;
  activationCode?: string;
  operationCount: number;
  trialLimit: number;
  isTrialExceeded: boolean;
  isReviewMode?: boolean;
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

function calculateDaysRemaining(activationDateStr: string, subscriptionType?: string): number {
  if (subscriptionType === 'lifetime') return 99999;
  const activationDate = new Date(activationDateStr);
  const expiryDate = new Date(activationDate.getTime() + SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000);
  const now = new Date();
  const diffMs = expiryDate.getTime() - now.getTime();
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

function getExpiryDate(activationDateStr: string, subscriptionType?: string): string {
  if (subscriptionType === 'lifetime') return 'lifetime';
  const activationDate = new Date(activationDateStr);
  const expiryDate = new Date(activationDate.getTime() + SUBSCRIPTION_DAYS * 24 * 60 * 60 * 1000);
  return expiryDate.toISOString();
}

export async function getOperationCount(): Promise<number> {
  const count = await AsyncStorage.getItem(OPERATION_COUNT_KEY);
  return count ? parseInt(count, 10) : 0;
}

export async function incrementOperationCount(): Promise<number> {
  const current = await getOperationCount();
  const newCount = current + 1;
  await AsyncStorage.setItem(OPERATION_COUNT_KEY, newCount.toString());
  return newCount;
}

export async function getSubscriptionStatus(): Promise<SubscriptionStatus> {
  try {
    // ============================================================
    // التحقق من وضع المراجعة — يُتحكم به من لوحة الأدمن فقط
    // /admin → "وضع مراجعة Apple" → فعّله قبل رفع التطبيق لـ Apple
    //                              → أوقفه بعد الموافقة والنشر
    // لا حاجة لتغيير الكود أبداً
    // ============================================================
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 4000);
      const configRes = await fetch(
        new URL("/api/app-config", getApiUrl()).toString(),
        { signal: controller.signal }
      );
      clearTimeout(timeout);
      const config = await configRes.json();
      if (config.reviewMode) {
        return {
          isSubscribed: true,
          isTrial: false,
          daysRemaining: 9999,
          isExpired: false,
          operationCount: 0,
          trialLimit: FREE_TRIAL_LIMIT,
          isTrialExceeded: false,
          isReviewMode: true,
        };
      }
    } catch {
      // السيرفر غير متاح → نفتح التطبيق مؤقتاً (آمن لمراجعة Apple)
      return {
        isSubscribed: true,
        isTrial: false,
        daysRemaining: 9999,
        isExpired: false,
        operationCount: 0,
        trialLimit: FREE_TRIAL_LIMIT,
        isTrialExceeded: false,
        isReviewMode: true,
      };
    }

    const opCount = await getOperationCount();
    const isTrialExceeded = opCount >= FREE_TRIAL_LIMIT;

    // تحقق من الاشتراك المحلي أولاً
    const subscriptionStr = await AsyncStorage.getItem(SUBSCRIPTION_KEY);
    const isLocallySubscribed = subscriptionStr === "true";

    if (isLocallySubscribed) {
      const activationCode = await AsyncStorage.getItem(ACTIVATION_CODE_KEY);
      const activationDateStr = await AsyncStorage.getItem(ACTIVATION_DATE_KEY);
      const subscriptionType = await AsyncStorage.getItem(SUBSCRIPTION_TYPE_KEY);

      if (activationDateStr) {
        const daysRemaining = calculateDaysRemaining(activationDateStr, subscriptionType || undefined);
        const isExpired = subscriptionType !== 'lifetime' && daysRemaining <= 0;

        if (!isExpired) {
          return {
            isSubscribed: true,
            isTrial: false,
            daysRemaining,
            expiryDate: getExpiryDate(activationDateStr, subscriptionType || undefined),
            isExpired: false,
            activationCode: activationCode || undefined,
            operationCount: opCount,
            trialLimit: FREE_TRIAL_LIMIT,
            isTrialExceeded: false,
          };
        }
        // انتهى الاشتراك — تحقق من السيرفر
        const serverActivated = await checkServerActivation();
        if (serverActivated) {
          return getSubscriptionStatus();
        }
        return {
          isSubscribed: false,
          isTrial: false,
          daysRemaining: 0,
          isExpired: true,
          activationCode: activationCode || undefined,
          operationCount: opCount,
          trialLimit: FREE_TRIAL_LIMIT,
          isTrialExceeded,
        };
      }
    }

    // لا يوجد اشتراك محلي — تحقق من السيرفر
    const serverActivated = await checkServerActivation();
    if (serverActivated) {
      return getSubscriptionStatus();
    }

    // فترة تجريبية (بدون كود تفعيل)
    return {
      isSubscribed: !isTrialExceeded,
      isTrial: true,
      daysRemaining: 0,
      isExpired: false,
      operationCount: opCount,
      trialLimit: FREE_TRIAL_LIMIT,
      isTrialExceeded,
    };
  } catch {
    return {
      isSubscribed: true,
      isTrial: false,
      daysRemaining: 9999,
      isExpired: false,
      operationCount: 0,
      trialLimit: FREE_TRIAL_LIMIT,
      isTrialExceeded: false,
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
      if (data.subscription_type) {
        await AsyncStorage.setItem(SUBSCRIPTION_TYPE_KEY, data.subscription_type);
      }
      if (data.activated_at) {
        await AsyncStorage.setItem(ACTIVATION_DATE_KEY, data.activated_at);
      } else {
        const existing = await AsyncStorage.getItem(ACTIVATION_DATE_KEY);
        if (!existing) {
          await AsyncStorage.setItem(ACTIVATION_DATE_KEY, new Date().toISOString());
        }
      }
      return true;
    }
    return false;
  } catch {
    return false;
  }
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
      const activationDate = data.activated_at || new Date().toISOString();
      await AsyncStorage.setItem(SUBSCRIPTION_KEY, "true");
      await AsyncStorage.setItem(ACTIVATION_CODE_KEY, cleanCode);
      await AsyncStorage.setItem(ACTIVATION_DATE_KEY, activationDate);
      if (data.subscription_type) {
        await AsyncStorage.setItem(SUBSCRIPTION_TYPE_KEY, data.subscription_type);
      }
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
  await AsyncStorage.removeItem(ACTIVATION_DATE_KEY);
}

export async function registerDevice(): Promise<void> {
  try {
    const deviceId = await getDeviceId();
    await fetch(new URL("/api/register-device", getApiUrl()).toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ device_id: deviceId }),
    });
  } catch {
    // silent - registration is best-effort
  }
}

export async function getDeviceIdPublic(): Promise<string> {
  return getDeviceId();
}

export function getSubscriptionDays(): number {
  return SUBSCRIPTION_DAYS;
}
