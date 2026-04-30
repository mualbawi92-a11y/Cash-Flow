import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiUrl } from "./query-client";
import { getDeviceIdPublic } from "./subscription";

const LIMIT_CACHE_KEY = "device_transaction_limit";
const LIMIT_CACHE_TIME_KEY = "device_transaction_limit_time";
const CACHE_DURATION = 30 * 60 * 1000; // 30 min

export const DEFAULT_FREE_LIMIT = 100;

export async function fetchDeviceLimit(): Promise<number> {
  try {
    const cacheTime = await AsyncStorage.getItem(LIMIT_CACHE_TIME_KEY);
    if (cacheTime && Date.now() - parseInt(cacheTime) < CACHE_DURATION) {
      const cached = await AsyncStorage.getItem(LIMIT_CACHE_KEY);
      if (cached !== null) return parseInt(cached);
    }
    const deviceId = await getDeviceIdPublic();
    const url = new URL(`/api/device-limit`, getApiUrl());
    url.searchParams.set("device_id", deviceId);
    const response = await fetch(url.toString());
    const data = await response.json();
    const limit = typeof data.limit === "number" ? data.limit : DEFAULT_FREE_LIMIT;
    await AsyncStorage.setItem(LIMIT_CACHE_KEY, limit.toString());
    await AsyncStorage.setItem(LIMIT_CACHE_TIME_KEY, Date.now().toString());
    return limit;
  } catch {
    return DEFAULT_FREE_LIMIT;
  }
}

export async function getOperationCount(): Promise<number> {
  const count = await AsyncStorage.getItem("app_operation_count");
  return count ? parseInt(count, 10) : 0;
}

export async function canAddRecord(): Promise<{ allowed: boolean; limit: number; count: number }> {
  const [limit, count] = await Promise.all([fetchDeviceLimit(), getOperationCount()]);
  return {
    allowed: limit === -1 || count < limit,
    limit,
    count,
  };
}

export async function invalidateLimitCache(): Promise<void> {
  await AsyncStorage.removeItem(LIMIT_CACHE_TIME_KEY);
}
