import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Account, Commission, CURRENCIES, getCurrencySymbol } from "@/types/transaction";
import { getAccounts, getCommissions, getSettings, AppSettings, recalculateAllBalances } from "@/lib/storage";

interface ProfitItem {
  label: string;
  amount: number;
  type: "profit" | "expense";
}

export default function ProfitLossScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ activeCurrencies: ["USD"], defaultCurrency: "USD", company: { name: "", address: "", phone: "" }, cities: [] });
  const [selectedCurrency, setSelectedCurrency] = useState<string>("IQD");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    await recalculateAllBalances();
    const [comms, accts, sett] = await Promise.all([
      getCommissions(),
      getAccounts(),
      getSettings(),
    ]);
    setCommissions(comms);
    setAccounts(accts);
    setSettings(sett);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => {
    loadData();
  }, [loadData]));

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const activeCurrencies = useMemo(() => {
    const currencies = settings.activeCurrencies || ["USD"];
    return ["IQD", ...currencies.filter(c => c !== "IQD")];
  }, [settings]);

  const getBalanceForCurrency = (account: Account, currency: string): number => {
    if (account.balances && account.balances[currency] !== undefined) {
      return account.balances[currency];
    }
    if (account.currency === currency) return account.balance || 0;
    return 0;
  };

  // أرصدة حسابات العمولات من الحسابات مباشرةً (لا من جدول العمولات)
  // نبحث بـ systemType أولاً ثم بالـ ID كبديل للحسابات القديمة التي لا تحتوي systemType
  const commissionEarnedAccount = useMemo(() =>
    accounts.find(a => a.systemType === "commission_earned" || a.id === "sys_commission_earned"),
    [accounts]
  );
  const commissionPaidAccount = useMemo(() =>
    accounts.find(a => a.systemType === "commission_paid" || a.id === "sys_commission_paid"),
    [accounts]
  );

  const earnedCommissions = useMemo(() => {
    if (!commissionEarnedAccount) return 0;
    return Math.max(0, getBalanceForCurrency(commissionEarnedAccount, selectedCurrency));
  }, [commissionEarnedAccount, selectedCurrency, accounts]);

  const paidCommissions = useMemo(() => {
    if (!commissionPaidAccount) return 0;
    const bal = getBalanceForCurrency(commissionPaidAccount, selectedCurrency);
    // رصيد مدين (سالب) = مصاريف مدفوعة
    return Math.abs(Math.min(0, bal));
  }, [commissionPaidAccount, selectedCurrency, accounts]);

  const revenueAccounts = useMemo(() =>
    accounts.filter(a => a.type === "revenue"),
    [accounts]
  );

  const expenseAccounts = useMemo(() =>
    accounts.filter(a => a.type === "expense"),
    [accounts]
  );

  const totalRevenueAccounts = useMemo(() =>
    revenueAccounts.reduce((sum, acc) => sum + Math.max(0, getBalanceForCurrency(acc, selectedCurrency)), 0),
    [revenueAccounts, selectedCurrency]
  );

  const totalExpenseAccounts = useMemo(() =>
    expenseAccounts.reduce((sum, acc) => sum + Math.abs(getBalanceForCurrency(acc, selectedCurrency)), 0),
    [expenseAccounts, selectedCurrency]
  );

  const totalProfits = earnedCommissions + totalRevenueAccounts;
  const totalExpenses = paidCommissions + totalExpenseAccounts;
  const netBalance = totalProfits - totalExpenses;

  const profitItems: ProfitItem[] = useMemo(() => {
    const items: ProfitItem[] = [];
    if (earnedCommissions > 0) items.push({ label: "عمولات محققة", amount: earnedCommissions, type: "profit" });
    revenueAccounts.forEach(acc => {
      const bal = getBalanceForCurrency(acc, selectedCurrency);
      items.push({ label: acc.name, amount: Math.abs(bal), type: bal >= 0 ? "profit" : "expense" });
    });
    if (paidCommissions > 0) items.push({ label: "عمولات مدفوعة", amount: paidCommissions, type: "expense" });
    expenseAccounts.forEach(acc => {
      const bal = getBalanceForCurrency(acc, selectedCurrency);
      items.push({ label: acc.name, amount: Math.abs(bal), type: "expense" });
    });
    return items;
  }, [earnedCommissions, paidCommissions, revenueAccounts, expenseAccounts, selectedCurrency]);


  const renderSummaryCard = (title: string, amount: number, color: string, icon: "trending-up" | "trending-down") => (
    <View style={[styles.summaryCard, { backgroundColor: theme.backgroundSecondary }]}>
      <View style={[styles.summaryIconContainer, { backgroundColor: color + "20" }]}>
        <Feather name={icon} size={22} color={color} />
      </View>
      <View style={styles.summaryContent}>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>{title}</ThemedText>
        <ThemedText type="h3" style={{ color }}>
          {amount.toLocaleString("en-US")}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 12 }}>
          {getCurrencySymbol(selectedCurrency)} {selectedCurrency}
        </ThemedText>
      </View>
    </View>
  );

  const renderHeader = () => (
    <View>
      <View style={styles.currencyRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>العملة:</ThemedText>
        <View style={styles.currencyButtons}>
          {activeCurrencies.map(cur => {
            const info = CURRENCIES.find(c => c.code === cur);
            return (
              <Pressable
                key={cur}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCurrency(cur);
                }}
                style={[
                  styles.currencyButton,
                  {
                    backgroundColor: selectedCurrency === cur ? theme.primary : theme.backgroundSecondary,
                    borderColor: selectedCurrency === cur ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: selectedCurrency === cur ? "#FFFFFF" : theme.text, fontWeight: "600" }}
                >
                  {info?.symbol || ""} {cur}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.summaryRow}>
        {renderSummaryCard("الأرباح", totalProfits, theme.success, "trending-up")}
        {renderSummaryCard("المصاريف", totalExpenses, theme.error, "trending-down")}
      </View>

      <View style={[styles.netCard, { backgroundColor: netBalance >= 0 ? theme.success + "15" : theme.error + "15", borderColor: netBalance >= 0 ? theme.success : theme.error }]}>
        <View style={styles.netRow}>
          <ThemedText type="h4" style={{ color: theme.text }}>الصافي</ThemedText>
          <View style={styles.netAmountRow}>
            <ThemedText type="h2" style={{ color: netBalance >= 0 ? theme.success : theme.error }}>
              {netBalance >= 0 ? "+" : "-"}{Math.abs(netBalance).toLocaleString("en-US")}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginRight: Spacing.xs }}>
              {getCurrencySymbol(selectedCurrency)}
            </ThemedText>
          </View>
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.xs }}>
          {netBalance >= 0 ? "ربح صافي" : "خسارة صافية"}
        </ThemedText>
      </View>

      {profitItems.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>التفاصيل</ThemedText>
      ) : null}
    </View>
  );

  const renderItem = ({ item }: { item: ProfitItem }) => (
    <View style={[styles.itemRow, { backgroundColor: theme.backgroundSecondary }]}>
      <View style={[styles.itemDot, { backgroundColor: item.type === "profit" ? theme.success : theme.error }]} />
      <View style={styles.itemContent}>
        <ThemedText type="body" style={{ color: theme.text }}>{item.label}</ThemedText>
      </View>
      <ThemedText
        type="body"
        style={{ color: item.type === "profit" ? theme.success : theme.error, fontWeight: "600", fontVariant: ["tabular-nums"] }}
      >
        {item.amount.toLocaleString("en-US")}
      </ThemedText>
    </View>
  );

  const renderFooter = () => (
    <View style={styles.footerContainer} />
  );

  if (loading) {
    return (
      <GradientBackground>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <FlatList
        style={styles.container}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + Spacing["3xl"],
          paddingHorizontal: Spacing.md,
        }}
        data={profitItems}
        keyExtractor={(item, index) => `${item.label}-${index}`}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Feather name="inbox" size={48} color={theme.textSecondary} />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
              لا توجد أرباح أو مصاريف بعد
            </ThemedText>
          </View>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      />

    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
  },
  currencyRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  currencyButtons: {
    flexDirection: "row-reverse",
    gap: Spacing.xs,
  },
  currencyButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryCard: {
    flex: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.md,
  },
  summaryIconContainer: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryContent: {
    flex: 1,
    alignItems: "flex-end",
  },
  netCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  netRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
  },
  netAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  sectionTitle: {
    marginBottom: Spacing.md,
    textAlign: "right",
  },
  itemRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xs,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: Spacing.md,
  },
  itemContent: {
    flex: 1,
    alignItems: "flex-end",
  },
  footerContainer: {
    marginTop: Spacing.lg,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
});
