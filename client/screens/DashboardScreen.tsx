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
import { Transaction, AccountBalance, getExchangeRate, Commission, CURRENCIES, getCurrencySymbol, Account } from "@/types/transaction";
import { getTransactions, getAccounts, getCommissions, getSettings, AppSettings } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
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
  
  // عرض رصيد الصندوق النقدي فقط (لا علاقة له بالآجل)
  const systemCashBox = accounts.find((a) => a.type === "system" && a.systemType === "cash_box");
  
  // أرصدة الصندوق النقدي فقط
  const cashBalances: AccountBalance[] = activeCurrencies.map((currency) => {
    const cashAmount = systemCashBox?.balances?.[currency] || 0;
    return { currency, amount: cashAmount };
  });
  
  const filteredBalances = selectedCurrency
    ? cashBalances.filter((b) => b.currency === selectedCurrency)
    : cashBalances;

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


      <View style={styles.statsRow}>
        <StatCard
          icon="arrow-down-left"
          label="القبض"
          value={receiptsTotal.toLocaleString("en-US")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="arrow-up-right"
          label="الصرف"
          value={paymentsTotal.toLocaleString("en-US")}
          color={theme.error}
        />
      </View>

      <View style={styles.statsRow}>
        <StatCard
          icon="trending-up"
          label="عمولات محققة"
          value={earnedCommissions.toLocaleString("en-US")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="trending-down"
          label="عمولات مدفوعة"
          value={paidCommissions.toLocaleString("en-US")}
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
    </GradientBackground>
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
  statsRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
});
