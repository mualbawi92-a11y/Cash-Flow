import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";

import { ThemedText } from "@/components/ThemedText";
import { BalanceCard } from "@/components/BalanceCard";
import { StatCard } from "@/components/StatCard";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { Transaction, AccountBalance, getExchangeRate, Commission } from "@/types/transaction";
import { getTransactions, getBalances, getCommissions } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [balances, setBalances] = useState<AccountBalance[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, bals, comms] = await Promise.all([
      getTransactions(),
      getBalances(),
      getCommissions(),
    ]);
    setTransactions(txns);
    setBalances(bals);
    setCommissions(comms);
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

  const totalUSD = balances.reduce((sum, bal) => {
    const rate = getExchangeRate(bal.currency, "USD");
    return sum + bal.amount * rate;
  }, 0);

  const recentTransactions = transactions.slice(0, 5);

  const receiptsTotal = transactions
    .filter((t) => t.type === "receipt" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const paymentsTotal = transactions
    .filter((t) => t.type === "payment" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const earnedCommissions = commissions
    .filter((c) => c.type === "earned" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const paidCommissions = commissions
    .filter((c) => c.type === "paid" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const renderHeader = () => (
    <View>
      <BalanceCard balances={balances} totalUSD={totalUSD} />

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
  statsRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
});
