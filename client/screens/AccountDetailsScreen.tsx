import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { Account, Transaction, formatCurrency, getAccountTypeName } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type AccountDetailsRouteProp = RouteProp<RootStackParamList, "AccountDetails">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function AccountDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const route = useRoute<AccountDetailsRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const { account } = route.params;

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadTransactions = useCallback(async () => {
    const allTxns = await getTransactions();
    const accountTxns = allTxns.filter((t) => t.accountId === account.id);
    setTransactions(accountTxns);
  }, [account.id]);

  useFocusEffect(
    useCallback(() => {
      loadTransactions();
    }, [loadTransactions])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadTransactions();
    setRefreshing(false);
  };

  const getTypeIcon = () => {
    switch (account.type) {
      case "client": return "user";
      case "supplier": return "truck";
      case "bank": return "credit-card";
      case "cash": return "dollar-sign";
      default: return "folder";
    }
  };

  const getTypeColor = () => {
    switch (account.type) {
      case "client": return theme.primary;
      case "supplier": return theme.warning;
      case "bank": return theme.success;
      case "cash": return "#9C27B0";
      default: return theme.textSecondary;
    }
  };

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const renderHeader = () => (
    <View>
      <View
        style={[
          styles.accountCard,
          {
            backgroundColor: theme.backgroundDefault,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={[styles.accountIcon, { backgroundColor: getTypeColor() + "15" }]}>
          <Feather name={getTypeIcon()} size={32} color={getTypeColor()} />
        </View>

        <ThemedText type="h2" style={styles.accountName}>
          {account.name}
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          {getAccountTypeName(account.type)}
        </ThemedText>

        <View style={styles.balanceSection}>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>
            الرصيد الحالي
          </ThemedText>
          <ThemedText
            type="h1"
            style={{ color: account.balance >= 0 ? theme.success : theme.error }}
          >
            {formatCurrency(Math.abs(account.balance), account.currency)}
          </ThemedText>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>
            {account.balance >= 0 ? "له" : "عليه"}
          </ThemedText>
        </View>
      </View>

      {transactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          كشف الحساب
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transfers.png")}
      title="لا توجد عمليات"
      description="لم يتم تسجيل أي عمليات لهذا الحساب بعد"
    />
  );

  return (
    <FlatList
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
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
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  accountCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  accountIcon: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  accountName: {
    marginBottom: Spacing.xs,
  },
  balanceSection: {
    alignItems: "center",
    marginTop: Spacing.xl,
    paddingTop: Spacing.xl,
    borderTopWidth: 1,
    borderTopColor: "#E0E0E0",
    width: "100%",
    gap: Spacing.xs,
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
});
