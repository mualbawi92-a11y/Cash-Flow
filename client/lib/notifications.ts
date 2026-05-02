import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export function setupNotificationHandler() {
  if (Platform.OS === "web") return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === "granted") return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted";
  } catch {
    return false;
  }
}

// جدولة إشعار محلي في وقت محدد
export async function scheduleDueDateNotification(
  txnId: string,
  label: string,
  triggerDate: Date
): Promise<string | null> {
  if (Platform.OS === "web") return null;
  const now = new Date();
  if (triggerDate <= now) return null;

  try {
    await cancelDueDateNotification(txnId);
    const id = await Notifications.scheduleNotificationAsync({
      identifier: `duedate_${txnId}`,
      content: {
        title: "تنبيه استحقاق",
        body: label,
        sound: true,
        priority: Notifications.AndroidNotificationPriority.MAX,
        vibrate: [0, 300, 200, 300],
        categoryIdentifier: "due_date",
      },
      trigger: { date: triggerDate } as any,
    });
    return id;
  } catch {
    return null;
  }
}

// إلغاء إشعار معاملة معينة
export async function cancelDueDateNotification(txnId: string): Promise<void> {
  if (Platform.OS === "web") return;
  try {
    await Notifications.cancelScheduledNotificationAsync(`duedate_${txnId}`);
  } catch {}
}

// إضافة مستمع للإشعارات المستقبَلة أثناء فتح التطبيق
export function addNotificationReceivedListener(
  callback: (notification: Notifications.Notification) => void
): Notifications.Subscription | null {
  if (Platform.OS === "web") return null;
  return Notifications.addNotificationReceivedListener(callback);
}

export function removeNotificationSubscription(
  sub: Notifications.Subscription | null
) {
  if (sub) Notifications.removeNotificationSubscription(sub);
}
