import AsyncStorage from "@react-native-async-storage/async-storage";

const TRANSACTION_COUNT_KEY = "app_transaction_count";
const SUBSCRIPTION_KEY = "app_subscription";
const FREE_LIMIT = 100;

export interface SubscriptionStatus {
  isSubscribed: boolean;
  transactionCount: number;
  remainingFree: number;
  isLimitReached: boolean;
}

export async function getSubscriptionStatus(): Promise<SubscriptionStatus> {
  const [countStr, subStr] = await Promise.all([
    AsyncStorage.getItem(TRANSACTION_COUNT_KEY),
    AsyncStorage.getItem(SUBSCRIPTION_KEY),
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

export async function activateSubscription(): Promise<void> {
  await AsyncStorage.setItem(SUBSCRIPTION_KEY, "true");
}

export async function deactivateSubscription(): Promise<void> {
  await AsyncStorage.setItem(SUBSCRIPTION_KEY, "false");
}

export async function resetTransactionCount(): Promise<void> {
  await AsyncStorage.setItem(TRANSACTION_COUNT_KEY, "0");
}

export function getFreeLimit(): number {
  return FREE_LIMIT;
}
