import React, { useState, useCallback } from "react";
import { View, StyleSheet, ScrollView, Pressable, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";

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

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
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

async function addSeenId(key: string, id: string, current: Set<string>): Promise<Set<string>> {
  const next = new Set(current);
  next.add(id);
  try {
    await AsyncStorage.setItem(key, JSON.stringify([...next]));
  } catch {}
  return next;
}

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

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const markDueRead = useCallback(async (id: string) => {
    setSeenDueIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      AsyncStorage.setItem(SEEN_DUE_KEY, JSON.stringify([...next]));
      // حدّث الجرس إذا لا يوجد إشعارات غير مقروءة
      AsyncStorage.setItem(BADGE_KEY, "0");
      return next;
    });
  }, []);

  const markAnnRead = useCallback(async (id: string) => {
    setSeenAnnIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      AsyncStorage.setItem(SEEN_ANN_KEY, JSON.stringify([...next]));
      AsyncStorage.setItem(BADGE_KEY, "0");
      return next;
    });
  }, []);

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
          paddingTop: Spacing.md,
          paddingBottom: insets.bottom + Spacing["3xl"],
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {/* قسم الاستحقاق */}
        <View style={styles.section}>
          <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            تنبيهات الاستحقاق
          </ThemedText>
          {dueDates.length === 0 ? (
            <View style={[styles.emptyNotif, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="bell-off" size={22} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 6 }}>
                لا توجد مواعيد استحقاق
              </ThemedText>
            </View>
          ) : (
            dueDates.map((item) => {
              const isOverdue = item.isOverdue;
              const isToday = item.daysUntil === 0;
              const isSoon = item.daysUntil <= 3 && !isOverdue;
              const iconColor = isOverdue ? theme.error : isToday || isSoon ? theme.warning : theme.primary;
              const statusLabel = isOverdue
                ? `متأخر ${Math.abs(item.daysUntil)} يوم`
                : isToday ? "اليوم" : item.daysUntil === 1 ? "غداً" : `بعد ${item.daysUntil} يوم`;
              const isUnread = !seenDueIds.has(item.transaction.id);

              return (
                <Pressable
                  key={item.transaction.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    markDueRead(item.transaction.id);
                    (navigation as any).navigate("TransactionDetails", { transaction: item.transaction });
                  }}
                  style={({ pressed }) => [
                    styles.notifCard,
                    {
                      backgroundColor: pressed
                        ? iconColor + "22"
                        : isUnread
                        ? iconColor + "14"
                        : theme.backgroundDefault,
                    },
                  ]}
                >
                  {isUnread ? <View style={[styles.unreadDot, { backgroundColor: iconColor }]} /> : null}
                  <View style={[styles.notifIconWrap, { backgroundColor: iconColor + "20" }]}>
                    <Feather name="bell" size={20} color={iconColor} />
                  </View>
                  <View style={styles.notifContent}>
                    <View style={styles.notifRow}>
                      <ThemedText type="small" style={{ color: iconColor, fontWeight: isUnread ? "800" : "600" }}>
                        {statusLabel}
                      </ThemedText>
                      <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 11 }}>
                        {formatDate(item.transaction.dueDate!)}
                      </ThemedText>
                    </View>
                    <ThemedText type="body" style={{ fontWeight: isUnread ? "800" : "600", marginTop: 1 }}>
                      {getTransactionTypeLabel(item.transaction.type)}
                      {item.transaction.accountName ? `  —  ${item.transaction.accountName}` : ""}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 1 }}>
                      {item.transaction.amount.toLocaleString("ar-IQ")} {item.transaction.currency}
                    </ThemedText>
                  </View>
                  <Feather name="chevron-left" size={16} color={theme.textSecondary} />
                </Pressable>
              );
            })
          )}
        </View>

        {/* قسم الإعلانات */}
        <View style={styles.section}>
          <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
            إعلانات النظام
          </ThemedText>
          {announcements.length === 0 ? (
            <View style={[styles.emptyNotif, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="message-square" size={22} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 6 }}>
                لا توجد إعلانات
              </ThemedText>
            </View>
          ) : (
            announcements.map((ann) => {
              const isUnread = !seenAnnIds.has(String(ann.id));
              return (
                <Pressable
                  key={ann.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    markAnnRead(String(ann.id));
                  }}
                  style={({ pressed }) => [
                    styles.notifCard,
                    {
                      backgroundColor: pressed
                        ? theme.primary + "22"
                        : isUnread
                        ? theme.primary + "14"
                        : theme.backgroundDefault,
                    },
                  ]}
                >
                  {isUnread ? <View style={[styles.unreadDot, { backgroundColor: theme.primary }]} /> : null}
                  <View style={[styles.notifIconWrap, { backgroundColor: theme.primary + "20" }]}>
                    <Feather name="volume-2" size={20} color={theme.primary} />
                  </View>
                  <View style={styles.notifContent}>
                    <View style={styles.notifRow}>
                      <ThemedText type="small" style={{ color: theme.primary, fontWeight: isUnread ? "800" : "600" }}>
                        {ann.title}
                      </ThemedText>
                      <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 11 }}>
                        {formatDate(ann.created_at)}
                      </ThemedText>
                    </View>
                    <ThemedText
                      type="small"
                      style={{ color: theme.textSecondary, marginTop: 2, lineHeight: 18, fontWeight: isUnread ? "600" : "400" }}
                    >
                      {ann.body}
                    </ThemedText>
                  </View>
                  {isUnread ? (
                    <View style={[styles.readBtn, { borderColor: theme.primary + "60" }]}>
                      <ThemedText type="small" style={{ color: theme.primary, fontSize: 10 }}>
                        اضغط للقراءة
                      </ThemedText>
                    </View>
                  ) : (
                    <Feather name="check-circle" size={16} color={theme.success} />
                  )}
                </Pressable>
              );
            })
          )}
        </View>
      </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  section: {
    marginBottom: Spacing.sm,
  },
  sectionLabel: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    fontWeight: "600",
    fontSize: 12,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  notifCard: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.06)",
    gap: Spacing.md,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    position: "absolute",
    right: Spacing.sm,
    top: Spacing.sm,
  },
  notifIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  notifContent: {
    flex: 1,
  },
  notifRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  readBtn: {
    borderWidth: 1,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  emptyNotif: {
    marginHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: "center",
  },
});
