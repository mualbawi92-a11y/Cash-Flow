import AsyncStorage from "@react-native-async-storage/async-storage";

const TRANSACTION_COUNT_KEY = "app_transaction_count";
const SUBSCRIPTION_KEY = "app_subscription";
const ACTIVATION_CODE_KEY = "app_activation_code";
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

export async function getSubscriptionStatus(): Promise<SubscriptionStatus> {
  const [countStr, subStr, codeStr] = await Promise.all([
    AsyncStorage.getItem(TRANSACTION_COUNT_KEY),
    AsyncStorage.getItem(SUBSCRIPTION_KEY),
    AsyncStorage.getItem(ACTIVATION_CODE_KEY),
  ]);

  const transactionCount = countStr ? parseInt(countStr, 10) : 0;
  const isSubscribed = subStr === "true";
  const remainingFree = Math.max(0, FREE_LIMIT - transactionCount);
  const isLimitReached = !isSubscribed && transactionCount >= FREE_LIMIT;

  return {
    isSubscribed,
    transactionCount,
    remainingFree,
    isLimitReached,
    activationCode: codeStr || undefined,
  };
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

export function validateActivationCode(code: string): boolean {
  if (!code || code.length < 6) return false;
  const cleanCode = code.toUpperCase().trim();
  if (cleanCode.startsWith("MHA") && cleanCode.length >= 8) {
    return true;
  }
  return false;
}

export async function activateWithCode(code: string): Promise<boolean> {
  if (!validateActivationCode(code)) {
    return false;
  }
  
  await AsyncStorage.setItem(SUBSCRIPTION_KEY, "true");
  await AsyncStorage.setItem(ACTIVATION_CODE_KEY, code.toUpperCase().trim());
  return true;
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
