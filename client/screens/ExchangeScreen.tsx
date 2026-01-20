import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { Transaction, CURRENCIES, getExchangeRate, formatCurrency } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function ExchangeScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCurrency, setFromCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("SAR");

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    const exchanges = txns.filter((t) => t.type === "exchange");
    setTransactions(exchanges);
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

  const swapCurrencies = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  const rate = getExchangeRate(fromCurrency, toCurrency);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const renderHeader = () => (
    <View>
      <View
        style={[
          styles.rateCard,
          {
            backgroundColor: theme.backgroundDefault,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={styles.currencyRow}>
          <Pressable
            style={[styles.currencyBox, { backgroundColor: theme.backgroundSecondary }]}
          >
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              من
            </ThemedText>
            <ThemedText type="h3">{fromCurrency}</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {CURRENCIES.find((c) => c.code === fromCurrency)?.name}
            </ThemedText>
          </Pressable>

          <Pressable onPress={swapCurrencies} style={styles.swapButton}>
            <View
              style={[
                styles.swapIcon,
                { backgroundColor: theme.primary },
              ]}
            >
              <Feather name="repeat" size={18} color="#FFFFFF" />
            </View>
          </Pressable>

          <Pressable
            style={[styles.currencyBox, { backgroundColor: theme.backgroundSecondary }]}
          >
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              إلى
            </ThemedText>
            <ThemedText type="h3">{toCurrency}</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {CURRENCIES.find((c) => c.code === toCurrency)?.name}
            </ThemedText>
          </Pressable>
        </View>

        <View style={[styles.rateDivider, { backgroundColor: theme.border }]} />

        <View style={styles.rateRow}>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>
            سعر الصرف
          </ThemedText>
          <ThemedText type="h4" style={{ color: theme.success }}>
            1 {fromCurrency} = {rate.toFixed(4)} {toCurrency}
          </ThemedText>
        </View>
      </View>

      {transactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          عمليات الصرف السابقة
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-exchanges.png")}
      title="لا توجد عمليات صرف"
      description="أضف عملية صرف جديدة لتظهر هنا"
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
        data={transactions}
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
        onPress={() => navigation.navigate("NewTransaction", { type: "exchange" })}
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
  rateCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    marginBottom: Spacing.xl,
  },
  currencyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  currencyBox: {
    flex: 1,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    gap: Spacing.xs,
  },
  swapButton: {
    paddingHorizontal: Spacing.md,
  },
  swapIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  rateDivider: {
    height: 1,
    marginVertical: Spacing.lg,
  },
  rateRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
});
