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

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation();
  const [dueDates, setDueDates] = useState<DueDateItem[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    // Load due date transactions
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

    // Load announcements from server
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

  const overdueCount = dueDates.filter((d) => d.isOverdue).length;
  const upcomingCount = dueDates.filter((d) => !d.isOverdue && d.daysUntil <= 7).length;

  return (
    <GradientBackground>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.xl,
          paddingBottom: insets.bottom + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      >
        {/* ملخص */}
        {(overdueCount > 0 || upcomingCount > 0) ? (
          <View style={[styles.summaryBanner, { backgroundColor: theme.warning + "20", borderColor: theme.warning + "50" }]}>
            <Feather name="alert-circle" size={18} color={theme.warning} />
            <View style={{ flex: 1 }}>
              {overdueCount > 0 ? (
                <ThemedText type="small" style={{ color: theme.warning, fontWeight: "700" }}>
                  {overdueCount} استحقاق متأخر
                </ThemedText>
              ) : null}
              {upcomingCount > 0 ? (
                <ThemedText type="small" style={{ color: theme.warning }}>
                  {upcomingCount} استحقاق خلال 7 أيام
                </ThemedText>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* تنبيهات الاستحقاق */}
        <ThemedText type="h4" style={[styles.sectionTitle, { color: theme.primary }]}>
          تنبيهات الاستحقاق
        </ThemedText>

        {dueDates.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.cardBackground, borderColor: theme.cardBorder }]}>
            <Feather name="bell-off" size={32} color={theme.textSecondary} />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
              لا توجد مواعيد استحقاق مسجلة
            </ThemedText>
          </View>
        ) : (
          dueDates.map((item) => {
            const bgColor = item.isOverdue
              ? theme.error + "15"
              : item.daysUntil === 0
              ? theme.warning + "20"
              : item.daysUntil <= 3
              ? theme.warning + "15"
              : theme.cardBackground;
            const borderColor = item.isOverdue
              ? theme.error + "60"
              : item.daysUntil <= 3
              ? theme.warning + "50"
              : theme.cardBorder;
            const textColor = item.isOverdue
              ? theme.error
              : item.daysUntil <= 3
              ? theme.warning
              : theme.primary;

            const statusLabel = item.isOverdue
              ? `متأخر ${Math.abs(item.daysUntil)} يوم`
              : item.daysUntil === 0
              ? "اليوم"
              : item.daysUntil === 1
              ? "غداً"
              : `بعد ${item.daysUntil} يوم`;

            return (
              <Pressable
                key={item.transaction.id}
                onPress={() => {
                  Haptics.selectionAsync();
                  (navigation as any).navigate("TransactionDetails", { transaction: item.transaction });
                }}
                style={[styles.dueCard, { backgroundColor: bgColor, borderColor }]}
              >
                <View style={[styles.dueIcon, { backgroundColor: textColor + "20" }]}>
                  <Feather name="bell" size={18} color={textColor} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      {getTransactionTypeLabel(item.transaction.type)}
                    </ThemedText>
                    <View style={[styles.statusPill, { backgroundColor: textColor + "20" }]}>
                      <ThemedText type="small" style={{ color: textColor, fontWeight: "700", fontSize: 11 }}>
                        {statusLabel}
                      </ThemedText>
                    </View>
                  </View>
                  <ThemedText type="body" style={{ fontWeight: "700", marginTop: 2 }}>
                    {item.transaction.amount.toLocaleString("ar-IQ")} {item.transaction.currency}
                  </ThemedText>
                  {item.transaction.accountName ? (
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      {item.transaction.accountName}
                    </ThemedText>
                  ) : null}
                  <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                    تاريخ الاستحقاق:{" "}
                    {new Date(item.transaction.dueDate!).toLocaleDateString("ar-IQ", {
                      year: "numeric",
                      month: "long",
                      day: "numeric",
                    })}
                  </ThemedText>
                </View>
                <Feather name="chevron-left" size={18} color={theme.textSecondary} />
              </Pressable>
            );
          })
        )}

        {/* إعلانات النظام */}
        <ThemedText type="h4" style={[styles.sectionTitle, { color: theme.primary, marginTop: Spacing["2xl"] }]}>
          إعلانات النظام
        </ThemedText>

        {announcements.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.cardBackground, borderColor: theme.cardBorder }]}>
            <Feather name="message-square" size={32} color={theme.textSecondary} />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
              لا توجد إعلانات حالياً
            </ThemedText>
          </View>
        ) : (
          announcements.map((ann) => (
            <View
              key={ann.id}
              style={[styles.announcementCard, { backgroundColor: theme.primary + "12", borderColor: theme.primary + "40" }]}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.sm }}>
                <View style={[styles.annIcon, { backgroundColor: theme.primary + "25" }]}>
                  <Feather name="megaphone" size={16} color={theme.primary} />
                </View>
                <ThemedText type="h4" style={{ flex: 1, color: theme.primary }}>{ann.title}</ThemedText>
              </View>
              <ThemedText type="body" style={{ lineHeight: 22 }}>{ann.body}</ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
                {new Date(ann.created_at).toLocaleDateString("ar-IQ", {
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </ThemedText>
            </View>
          ))
        )}
      </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    marginBottom: Spacing.md,
    marginTop: Spacing.sm,
  },
  summaryBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  emptyCard: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing["2xl"],
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  dueCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  dueIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  statusPill: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  announcementCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  annIcon: {
    width: 32,
    height: 32,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
});
