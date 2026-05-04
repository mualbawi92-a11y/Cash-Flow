import React, { useState, useCallback } from "react";
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  RefreshControl,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { LinearGradient } from "expo-linear-gradient";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getTransactions } from "@/lib/storage";
import { Transaction } from "@/types/transaction";
import { getApiUrl } from "@/lib/query-client";

const SEEN_ANN_KEY = "notif_seen_announcement_ids";
const SEEN_DUE_KEY = "notif_seen_duedate_ids";
const BADGE_KEY = "notif_badge_seen";

interface Announcement {
  id: number;
  title: string;
  body: string;
  created_at: string;
  is_active: boolean;
}

interface DueDateItem {
  transaction: Transaction;
  daysUntil: number;
  isOverdue: boolean;
}

function getDaysUntil(dateStr: string): number {
  const due = new Date(dateStr);
  due.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function getTransactionTypeLabel(type: string): string {
  const labels: Record<string, string> = {
    transfer: "حوالة واردة",
    outgoing_transfer: "حوالة صادرة",
    bank_deposit: "إيداع بنكي",
    receipt: "قبض",
    payment: "صرف",
    journal_entry: "قيد مزدوج",
    accounting_entry: "قيد محاسبي",
    exchange: "صرف عملات",
  };
  return labels[type] || type;
}

function formatRelativeDate(dateStr: string): string {
  const d = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / 86400000);
  if (diffDays === 0) return "اليوم";
  if (diffDays === 1) return "أمس";
  if (diffDays < 7) return `منذ ${diffDays} أيام`;
  return d.toLocaleDateString("ar-IQ", { month: "short", day: "numeric" });
}

async function getSeenIds(key: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return new Set();
    return new Set(JSON.parse(raw));
  } catch {
    return new Set();
  }
}

// ── مكوّن بطاقة الإشعار الرئيسية ──────────────────────────────────────────
function NotifCard({
  isUnread,
  accentColor,
  iconName,
  onPress,
  children,
}: {
  isUnread: boolean;
  accentColor: string;
  iconName: any;
  onPress: () => void;
  children: React.ReactNode;
}) {
  const { theme } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        {
          backgroundColor: theme.backgroundDefault,
          opacity: pressed ? 0.85 : 1,
          shadowColor: isUnread ? accentColor : "#000",
          shadowOpacity: isUnread ? 0.18 : 0.06,
          shadowRadius: isUnread ? 10 : 4,
          shadowOffset: { width: 0, height: isUnread ? 3 : 2 },
          elevation: isUnread ? 5 : 2,
          borderWidth: isUnread ? 1.5 : 1,
          borderColor: isUnread ? accentColor + "55" : theme.border + "33",
        },
      ]}
    >
      {/* شريط اليسار الملون */}
      {isUnread ? (
        <View style={[styles.accentBar, { backgroundColor: accentColor }]} />
      ) : null}

      {/* أيقونة */}
      <View
        style={[
          styles.iconCircle,
          { backgroundColor: isUnread ? accentColor + "22" : theme.backgroundSecondary },
        ]}
      >
        <Feather
          name={iconName}
          size={18}
          color={isUnread ? accentColor : theme.textSecondary}
        />
      </View>

      {/* المحتوى */}
      <View style={styles.cardBody}>{children}</View>

      {/* مؤشر غير مقروء */}
      {isUnread ? (
        <View style={[styles.unreadBadge, { backgroundColor: accentColor }]} />
      ) : (
        <Feather name="check" size={14} color={theme.textSecondary + "80"} />
      )}
    </Pressable>
  );
}

// ── الشاشة الرئيسية ─────────────────────────────────────────────────────────
export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation();
  const [dueDates, setDueDates] = useState<DueDateItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [seenAnnIds, setSeenAnnIds] = useState<Set<string>>(new Set());
  const [seenDueIds, setSeenDueIds] = useState<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    try {
      const allTx = await getTransactions();
      const items: DueDateItem[] = allTx
        .filter((t) => t.dueDate)
        .map((t) => ({
          transaction: t,
          daysUntil: getDaysUntil(t.dueDate!),
          isOverdue: getDaysUntil(t.dueDate!) < 0,
        }))
        .sort((a, b) => a.daysUntil - b.daysUntil);
      setDueDates(items);
    } catch {}

    try {
      const res = await fetch(new URL("/api/announcements", getApiUrl()).toString());
      const data = await res.json();
      if (Array.isArray(data)) setAnnouncements(data);
    } catch {}

    const [annSeen, dueSeen] = await Promise.all([
      getSeenIds(SEEN_ANN_KEY),
      getSeenIds(SEEN_DUE_KEY),
    ]);
    setSeenAnnIds(annSeen);
    setSeenDueIds(dueSeen);
  }, []);

  // عند فتح الشاشة: تحميل البيانات ثم مسح الشارة تلقائياً
  useFocusEffect(
    useCallback(() => {
      loadData().then(async () => {
        // مسح شارة الجرس فوراً عند فتح الشاشة
        await AsyncStorage.setItem(BADGE_KEY, "0");
      });
    }, [loadData])
  );

  const markDueRead = useCallback((id: string) => {
    setSeenDueIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      AsyncStorage.setItem(SEEN_DUE_KEY, JSON.stringify([...next]));
      AsyncStorage.setItem(BADGE_KEY, "0");
      return next;
    });
  }, []);

  const markAnnRead = useCallback((id: string) => {
    setSeenAnnIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      AsyncStorage.setItem(SEEN_ANN_KEY, JSON.stringify([...next]));
      AsyncStorage.setItem(BADGE_KEY, "0");
      return next;
    });
  }, []);

  const unreadDueCount = dueDates.filter((d) => !seenDueIds.has(d.transaction.id)).length;
  const unreadAnnCount = announcements.filter((a) => !seenAnnIds.has(String(a.id))).length;
  const totalUnread = unreadDueCount + unreadAnnCount;

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  return (
    <GradientBackground>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: Spacing.md,
          paddingTop: 0,
          paddingBottom: insets.bottom + 80,
          gap: Spacing.sm,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        showsVerticalScrollIndicator={false}
      >
        {/* رأس الصفحة */}
        {totalUnread > 0 ? (
          <View style={[styles.summaryBanner, { backgroundColor: theme.primary + "18", borderColor: theme.primary + "40" }]}>
            <View style={[styles.summaryDot, { backgroundColor: theme.primary }]} />
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700", flex: 1 }}>
              {totalUnread === 1 ? "لديك إشعار جديد غير مقروء" : `لديك ${totalUnread} إشعارات غير مقروءة`}
            </ThemedText>
          </View>
        ) : (
          <View style={[styles.summaryBanner, { backgroundColor: theme.success + "12", borderColor: theme.success + "30" }]}>
            <Feather name="check-circle" size={14} color={theme.success} />
            <ThemedText type="small" style={{ color: theme.success, fontWeight: "600", flex: 1 }}>
              جميع الإشعارات مقروءة
            </ThemedText>
          </View>
        )}

        {/* ─── تنبيهات الاستحقاق ─── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="clock" size={14} color={theme.textSecondary} />
            <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              تنبيهات الاستحقاق
            </ThemedText>
            {unreadDueCount > 0 ? (
              <View style={[styles.countPill, { backgroundColor: theme.warning + "25" }]}>
                <ThemedText style={{ fontSize: 10, color: theme.warning, fontWeight: "700" }}>
                  {unreadDueCount}
                </ThemedText>
              </View>
            ) : null}
          </View>

          {dueDates.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="bell-off" size={28} color={theme.textSecondary + "60"} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 8 }}>
                لا توجد مواعيد استحقاق
              </ThemedText>
            </View>
          ) : (
            dueDates.map((item) => {
              const isOverdue = item.isOverdue;
              const isToday = item.daysUntil === 0;
              const isSoon = item.daysUntil <= 3 && !isOverdue;
              const accentColor = isOverdue
                ? theme.error
                : isToday || isSoon
                ? theme.warning
                : theme.primary;
              const statusLabel = isOverdue
                ? `متأخر ${Math.abs(item.daysUntil)} يوم`
                : isToday
                ? "اليوم"
                : item.daysUntil === 1
                ? "غداً"
                : `بعد ${item.daysUntil} أيام`;
              const isUnread = !seenDueIds.has(item.transaction.id);

              return (
                <NotifCard
                  key={item.transaction.id}
                  isUnread={isUnread}
                  accentColor={accentColor}
                  iconName="bell"
                  onPress={() => {
                    Haptics.selectionAsync();
                    markDueRead(item.transaction.id);
                    (navigation as any).navigate("TransactionDetails", {
                      transaction: item.transaction,
                    });
                  }}
                >
                  <View style={styles.cardRow}>
                    <ThemedText
                      style={[
                        styles.statusChip,
                        { backgroundColor: accentColor + "20", color: accentColor },
                      ]}
                    >
                      {statusLabel}
                    </ThemedText>
                    <ThemedText style={[styles.timeText, { color: theme.textSecondary }]}>
                      {formatRelativeDate(item.transaction.dueDate!)}
                    </ThemedText>
                  </View>
                  <ThemedText
                    type="body"
                    style={{ fontWeight: isUnread ? "800" : "600", marginTop: 2, textAlign: "right" }}
                  >
                    {getTransactionTypeLabel(item.transaction.type)}
                    {item.transaction.accountName
                      ? `  —  ${item.transaction.accountName}`
                      : ""}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    style={{ color: theme.textSecondary, marginTop: 1, textAlign: "right" }}
                  >
                    {item.transaction.amount.toLocaleString("ar-IQ")}{" "}
                    {item.transaction.currency}
                  </ThemedText>
                </NotifCard>
              );
            })
          )}
        </View>

        {/* ─── إعلانات النظام ─── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Feather name="volume-2" size={14} color={theme.textSecondary} />
            <ThemedText type="small" style={[styles.sectionTitle, { color: theme.textSecondary }]}>
              إعلانات النظام
            </ThemedText>
            {unreadAnnCount > 0 ? (
              <View style={[styles.countPill, { backgroundColor: theme.primary + "25" }]}>
                <ThemedText style={{ fontSize: 10, color: theme.primary, fontWeight: "700" }}>
                  {unreadAnnCount}
                </ThemedText>
              </View>
            ) : null}
          </View>

          {announcements.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="message-square" size={28} color={theme.textSecondary + "60"} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 8 }}>
                لا توجد إعلانات
              </ThemedText>
            </View>
          ) : (
            announcements.map((ann) => {
              const isUnread = !seenAnnIds.has(String(ann.id));
              return (
                <NotifCard
                  key={ann.id}
                  isUnread={isUnread}
                  accentColor={theme.primary}
                  iconName="volume-2"
                  onPress={() => {
                    Haptics.selectionAsync();
                    markAnnRead(String(ann.id));
                  }}
                >
                  <View style={styles.cardRow}>
                    <ThemedText
                      style={[
                        styles.statusChip,
                        {
                          backgroundColor: isUnread
                            ? theme.primary + "20"
                            : theme.backgroundSecondary,
                          color: isUnread ? theme.primary : theme.textSecondary,
                        },
                      ]}
                    >
                      إعلان
                    </ThemedText>
                    <ThemedText style={[styles.timeText, { color: theme.textSecondary }]}>
                      {formatRelativeDate(ann.created_at)}
                    </ThemedText>
                  </View>
                  <ThemedText
                    type="body"
                    style={{ fontWeight: isUnread ? "800" : "600", marginTop: 2, textAlign: "right" }}
                  >
                    {ann.title}
                  </ThemedText>
                  <ThemedText
                    type="small"
                    style={{
                      color: theme.textSecondary,
                      marginTop: 1,
                      lineHeight: 18,
                      textAlign: "right",
                      fontWeight: isUnread ? "500" : "400",
                    }}
                  >
                    {ann.body}
                  </ThemedText>
                </NotifCard>
              );
            })
          )}
        </View>
      </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  summaryBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    marginBottom: Spacing.xs,
  },
  summaryDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  section: {
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: Spacing.xs,
  },
  sectionTitle: {
    fontWeight: "700",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    flex: 1,
  },
  countPill: {
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.sm,
    paddingRight: Spacing.sm,
    paddingLeft: 0,
    gap: Spacing.sm,
    overflow: "hidden",
  },
  accentBar: {
    width: 4,
    alignSelf: "stretch",
    borderRadius: 2,
    marginRight: 4,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  cardBody: {
    flex: 1,
  },
  cardRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statusChip: {
    fontSize: 11,
    fontWeight: "700",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    overflow: "hidden",
  },
  timeText: {
    fontSize: 11,
  },
  unreadBadge: {
    width: 10,
    height: 10,
    borderRadius: 5,
    flexShrink: 0,
  },
  emptyCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: "center",
    gap: 4,
  },
});
