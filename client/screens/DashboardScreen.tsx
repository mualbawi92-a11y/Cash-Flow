import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { BalanceCard } from "@/components/BalanceCard";
import { StatCard } from "@/components/StatCard";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { Transaction, AccountBalance, getExchangeRate, Commission, CURRENCIES, getCurrencySymbol, Account, formatCurrency } from "@/types/transaction";
import { getTransactions, getAccounts, getCommissions, getSettings, AppSettings } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ activeCurrencies: ["USD"], defaultCurrency: "USD", company: { name: "", address: "", phone: "" }, cities: [] });
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, accts, comms, sett] = await Promise.all([
      getTransactions(),
      getAccounts(),
      getCommissions(),
      getSettings(),
    ]);
    setTransactions(txns);
    setAccounts(accts);
    setCommissions(comms);
    setSettings(sett);
    setLoading(false);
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

  const activeCurrencies = settings.activeCurrencies || ["USD"];
  
  const accountBalances: AccountBalance[] = activeCurrencies.map((currency) => {
    const currencyAccounts = accounts.filter((a) => a.currency === currency && a.type !== "system");
    const total = currencyAccounts.reduce((sum, acc) => sum + acc.balance, 0);
    return { currency, amount: total };
  });

  const cashAccounts = accounts.filter((a) => a.type === "cash");
  const cashBalancesByActiveCurrency = activeCurrencies.map((currency) => {
    const cashAccount = cashAccounts.find((a) => a.currency === currency);
    return { currency, amount: cashAccount?.balance || 0 };
  }).filter((b) => b.amount !== 0 || cashAccounts.some((a) => a.currency === b.currency));
  
  const filteredBalances = selectedCurrency
    ? accountBalances.filter((b) => b.currency === selectedCurrency)
    : accountBalances;

  const totalUSD = filteredBalances.reduce((sum, bal) => {
    const rate = getExchangeRate(bal.currency, "USD");
    return sum + bal.amount * rate;
  }, 0);

  const recentTransactions = transactions.slice(0, 5);

  const filteredTransactions = selectedCurrency
    ? transactions.filter((t) => t.currency === selectedCurrency)
    : transactions;

  const receiptsTotal = filteredTransactions
    .filter((t) => t.type === "receipt" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const paymentsTotal = filteredTransactions
    .filter((t) => t.type === "payment" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const filteredCommissions = selectedCurrency
    ? commissions.filter((c) => c.currency === selectedCurrency)
    : commissions;

  const earnedCommissions = filteredCommissions
    .filter((c) => c.type === "earned" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const paidCommissions = filteredCommissions
    .filter((c) => c.type === "paid" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const handleCurrencyFilter = (currency: string | null) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCurrency(currency);
  };

  const renderHeader = () => (
    <View>
      <View style={styles.filterSection}>
        <ThemedText type="small" style={[styles.filterLabel, { color: theme.textSecondary }]}>
          فلتر العملات
        </ThemedText>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => handleCurrencyFilter(null)}
            style={[
              styles.filterChip,
              {
                backgroundColor: selectedCurrency === null ? theme.primary : theme.backgroundSecondary,
                borderColor: selectedCurrency === null ? theme.primary : theme.border,
              },
            ]}
          >
            <ThemedText
              type="small"
              style={{ color: selectedCurrency === null ? "#FFFFFF" : theme.text }}
            >
              الكل
            </ThemedText>
          </Pressable>
          {activeCurrencies.map((code) => {
            const currency = CURRENCIES.find((c) => c.code === code);
            const isSelected = selectedCurrency === code;
            return (
              <Pressable
                key={code}
                onPress={() => handleCurrencyFilter(code)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: isSelected ? "#FFFFFF" : theme.text }}
                >
                  {getCurrencySymbol(code)} {currency?.name || code}
                </ThemedText>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <BalanceCard balances={filteredBalances} totalUSD={totalUSD} />

      {cashAccounts.length > 0 ? (
        <View style={[styles.cashBoxCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
          <View style={styles.cashBoxHeader}>
            <Feather name="box" size={18} color={theme.primary} />
            <ThemedText type="body" style={{ fontWeight: "600" }}>رصيد الصندوق</ThemedText>
          </View>
          <View style={styles.cashBoxBalances}>
            {cashAccounts.map((cashAccount) => {
              const balances = cashAccount.balances || {};
              const hasBalances = Object.keys(balances).length > 0;
              const displayBalances = hasBalances 
                ? Object.entries(balances).filter(([_, val]) => val !== 0)
                : [[cashAccount.currency, cashAccount.balance] as const];
              
              return (
                <View key={cashAccount.id} style={styles.cashBoxItem}>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {cashAccount.name}
                  </ThemedText>
                  <View style={{ alignItems: "flex-end" }}>
                    {displayBalances.length > 0 ? displayBalances.map(([curr, bal]) => (
                      <ThemedText 
                        key={curr}
                        type="body" 
                        style={{ 
                          fontWeight: "600", 
                          color: (bal as number) >= 0 ? theme.success : theme.error 
                        }}
                      >
                        {formatCurrency(Math.abs(bal as number), curr as string)}
                      </ThemedText>
                    )) : (
                      <ThemedText type="body" style={{ fontWeight: "600", color: theme.success }}>
                        {formatCurrency(0, cashAccount.currency)}
                      </ThemedText>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <View style={styles.statsRow}>
        <StatCard
          icon="arrow-down-left"
          label="القبض"
          value={receiptsTotal.toLocaleString()}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="arrow-up-right"
          label="الصرف"
          value={paymentsTotal.toLocaleString()}
          color={theme.error}
        />
      </View>

      <View style={styles.statsRow}>
        <StatCard
          icon="trending-up"
          label="عمولات محققة"
          value={earnedCommissions.toLocaleString()}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="trending-down"
          label="عمولات مدفوعة"
          value={paidCommissions.toLocaleString()}
          color={theme.warning}
        />
      </View>

      {recentTransactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          آخر المعاملات
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد معاملات بعد"
      description="ابدأ بإضافة حوالة أو صرف عملات جديدة"
    />
  );

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        style={styles.list}
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.fabSize + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={recentTransactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <TransactionCard
            transaction={item}
            onPress={() => handleTransactionPress(item)}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      />
      <FAB
        onPress={() => navigation.navigate("NewTransaction")}
        bottom={tabBarHeight + Spacing.lg}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flex: 1,
  },
  filterSection: {
    marginBottom: Spacing.lg,
  },
  filterLabel: {
    marginBottom: Spacing.sm,
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  filterChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  cashBoxCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  cashBoxHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  cashBoxBalances: {
    gap: Spacing.sm,
  },
  cashBoxItem: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  statsRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
});
