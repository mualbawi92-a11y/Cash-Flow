import { Platform } from "react-native";
import type { NotificationResponse, Notification, Subscription } from "expo-notifications";

let Notifications: typeof import("expo-notifications") | null = null;
if (Platform.OS !== "web") {
  try {
    Notifications = require("expo-notifications");
  } catch {}
}

export function setupNotificationHandler() {
  if (!Notifications) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowAlert: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

export async function requestNotificationPermissions(): Promise<boolean> {
  if (!Notifications) return false;
  try {
    const { status: existing } = await Notifications.getPermissionsAsync();
    if (existing === "granted") return true;
    const { status } = await Notifications.requestPermissionsAsync();
    return status === "granted";
  } catch {
    return false;
  }
}

// جدولة إشعار محلي في وقت محدد (للاستحقاقات)
export async function scheduleDueDateNotification(
  txnId: string,
  label: string,
  triggerDate: Date
): Promise<string | null> {
  if (!Notifications) return null;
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
        priority: (Notifications as any).AndroidNotificationPriority?.MAX,
        vibrate: [0, 300, 200, 300],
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
  if (!Notifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(`duedate_${txnId}`);
  } catch {}
}

// إشعار فوري (للإعلانات الجديدة)
export async function showImmediateNotification(
  title: string,
  body: string
): Promise<void> {
  if (!Notifications) return;
  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        priority: (Notifications as any).AndroidNotificationPriority?.HIGH,
      },
      trigger: null,
    });
  } catch {}
}

// إشعار فوري عند وصول طلب ربط جديد
export async function showPairRequestNotification(
  officeName: string,
  requestId: string
): Promise<void> {
  if (!Notifications) return;
  try {
    await Notifications.scheduleNotificationAsync({
      identifier: `pair_request_${requestId}`,
      content: {
        title: "طلب ربط جديد",
        body: `مكتب "${officeName}" يطلب الانضمام إلى شبكتك`,
        sound: true,
        priority: (Notifications as any).AndroidNotificationPriority?.HIGH,
        data: { navigateTo: "AgentsList" },
      },
      trigger: null,
    });
  } catch {}
}

// استرجاع آخر استجابة للإشعار (للتعامل مع التشغيل من حالة مغلقة)
export async function getLastNotificationResponse(): Promise<NotificationResponse | null> {
  if (!Notifications) return null;
  try {
    return await Notifications.getLastNotificationResponseAsync();
  } catch {
    return null;
  }
}

// إضافة مستمع للإشعارات المستقبَلة أثناء فتح التطبيق
export function addNotificationReceivedListener(
  callback: (notification: Notification) => void
): Subscription | null {
  if (!Notifications) return null;
  return Notifications.addNotificationReceivedListener(callback);
}

// إضافة مستمع لاستجابة المستخدم على الإشعار (النقر عليه)
export function addNotificationResponseReceivedListener(
  callback: (response: NotificationResponse) => void
): Subscription | null {
  if (!Notifications) return null;
  return Notifications.addNotificationResponseReceivedListener(callback);
}

export function removeNotificationSubscription(sub: Subscription | null) {
  if (!Notifications || !sub) return;
  try {
    Notifications.removeNotificationSubscription(sub);
  } catch {}
}
