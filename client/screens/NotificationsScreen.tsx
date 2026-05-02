import React, { useEffect, useState, useCallback } from "react";
import { View, StyleSheet, ScrollView, Pressable, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getTransactions } from "@/lib/storage";
import { Transaction } from "@/types/transaction";
import { getApiUrl } from "@/lib/query-client";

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

function formatTime(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleTimeString("ar-IQ", { hour: "2-digit", minute: "2-digit" });
}

function formatDate(dateStr: string): string {
  const d = new Date(dateStr);
  return d.toLocaleDateString("ar-IQ", { month: "short", day: "numeric" });
}

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation();
  const [dueDates, setDueDates] = useState<DueDateItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [refreshing, setRefreshing] = useState(false);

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
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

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
        {dueDates.length > 0 ? (
          <View style={styles.section}>
            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              تنبيهات الاستحقاق
            </ThemedText>
            {dueDates.map((item) => {
              const isOverdue = item.isOverdue;
              const isToday = item.daysUntil === 0;
              const isSoon = item.daysUntil <= 3 && !isOverdue;
              const iconColor = isOverdue ? theme.error : isToday ? theme.warning : isSoon ? theme.warning : theme.primary;
              const statusLabel = isOverdue
                ? `متأخر ${Math.abs(item.daysUntil)} يوم`
                : isToday ? "اليوم" : item.daysUntil === 1 ? "غداً" : `بعد ${item.daysUntil} يوم`;

              return (
                <Pressable
                  key={item.transaction.id}
                  onPress={() => {
                    Haptics.selectionAsync();
                    (navigation as any).navigate("TransactionDetails", { transaction: item.transaction });
                  }}
                  style={[styles.notifCard, { backgroundColor: theme.backgroundDefault }]}
                >
                  <View style={[styles.notifIconWrap, { backgroundColor: iconColor + "20" }]}>
                    <Feather name="bell" size={20} color={iconColor} />
                  </View>
                  <View style={styles.notifContent}>
                    <View style={styles.notifRow}>
                      <ThemedText type="small" style={{ color: iconColor, fontWeight: "700" }}>
                        {statusLabel}
                      </ThemedText>
                      <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 11 }}>
                        {formatDate(item.transaction.dueDate!)}
                      </ThemedText>
                    </View>
                    <ThemedText type="body" style={{ fontWeight: "700", marginTop: 1 }}>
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
            })}
          </View>
        ) : (
          <View style={styles.section}>
            <ThemedText type="small" style={[styles.sectionLabel, { color: theme.textSecondary }]}>
              تنبيهات الاستحقاق
            </ThemedText>
            <View style={[styles.emptyNotif, { backgroundColor: theme.backgroundDefault }]}>
              <Feather name="bell-off" size={22} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 6 }}>
                لا توجد مواعيد استحقاق
              </ThemedText>
            </View>
          </View>
        )}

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
            announcements.map((ann) => (
              <View key={ann.id} style={[styles.notifCard, { backgroundColor: theme.backgroundDefault }]}>
                <View style={[styles.notifIconWrap, { backgroundColor: theme.primary + "20" }]}>
                  <Feather name="megaphone" size={20} color={theme.primary} />
                </View>
                <View style={styles.notifContent}>
                  <View style={styles.notifRow}>
                    <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>
                      {ann.title}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 11 }}>
                      {formatDate(ann.created_at)}
                    </ThemedText>
                  </View>
                  <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2, lineHeight: 18 }}>
                    {ann.body}
                  </ThemedText>
                </View>
              </View>
            ))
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
  emptyNotif: {
    marginHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: "center",
  },
});
