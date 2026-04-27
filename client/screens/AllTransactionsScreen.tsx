import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { DatePickerField } from "@/components/DatePickerField";
import { Transaction, TransactionType, getTransactionTypeName } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

type FilterType = "all" | TransactionType;

const FILTER_OPTIONS: { key: FilterType; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "transfer", label: "واردة" },
  { key: "outgoing_transfer", label: "صادرة" },
  { key: "bank_deposit", label: "إيداع" },
  { key: "journal_entry", label: "قيد" },
  { key: "accounting_entry", label: "محاسبي" },
  { key: "receipt", label: "قبض" },
  { key: "payment", label: "صرف" },
  { key: "exchange", label: "صرف عملات" },
];

export default function AllTransactionsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [typeFilter, setTypeFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState<Date | null>(null);
  const [dateTo, setDateTo] = useState<Date | null>(null);

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    setTransactions(txns);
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

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;

      if (dateFrom) {
        const txDate = new Date(t.createdAt);
        const fromStart = new Date(dateFrom);
        fromStart.setHours(0, 0, 0, 0);
        if (txDate < fromStart) return false;
      }

      if (dateTo) {
        const txDate = new Date(t.createdAt);
        const toEnd = new Date(dateTo);
        toEnd.setHours(23, 59, 59, 999);
        if (txDate > toEnd) return false;
      }

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesSearch =
          t.id.includes(q) ||
          t.recipient?.toLowerCase().includes(q) ||
          t.senderName?.toLowerCase().includes(q) ||
          t.beneficiaryName?.toLowerCase().includes(q) ||
          t.accountName?.toLowerCase().includes(q) ||
          t.toAccountName?.toLowerCase().includes(q) ||
          t.notes?.toLowerCase().includes(q) ||
          t.bankName?.toLowerCase().includes(q) ||
          t.amount.toString().includes(q) ||
          getTransactionTypeName(t.type).toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [transactions, typeFilter, dateFrom, dateTo, searchQuery]);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const clearDateFilter = () => {
    setDateFrom(null);
    setDateTo(null);
  };

  const renderHeader = () => (
    <View>
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: theme.backgroundSecondary,
            borderColor: theme.border,
          },
        ]}
      >
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث: اسم، مبلغ، رقم معاملة..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          testID="input-search-transactions"
        />
      </View>

      <View style={styles.dateFilterRow}>
        <DatePickerField value={dateFrom || new Date()} onChange={setDateFrom} label="من تاريخ" />
        <DatePickerField value={dateTo || new Date()} onChange={setDateTo} label="إلى تاريخ" />

        {(dateFrom || dateTo) ? (
          <Pressable
            onPress={clearDateFilter}
            style={[styles.clearDateButton, { backgroundColor: theme.error + "20" }]}
            testID="button-clear-dates"
          >
            <Feather name="x" size={16} color={theme.error} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.filterRow}>
        {FILTER_OPTIONS.map((item) => (
          <Pressable
            key={item.key}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setTypeFilter(item.key);
            }}
            style={[
              styles.filterButton,
              {
                backgroundColor: typeFilter === item.key ? theme.primary : theme.backgroundSecondary,
              },
            ]}
            testID={`filter-${item.key}`}
          >
            <ThemedText
              type="small"
              style={{ color: typeFilter === item.key ? "#FFFFFF" : theme.textSecondary, fontSize: 11 }}
            >
              {item.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={styles.resultRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          {filteredTransactions.length} معاملة
        </ThemedText>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transactions.png")}
      title="لا توجد معاملات"
      description="سجل المعاملات فارغ حالياً"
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
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredTransactions}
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
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    height: 40,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  searchInput: {
    flex: 1,
    marginRight: Spacing.sm,
    fontSize: 14,
    textAlign: "right",
  },
  dateFilterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  clearDateButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  filterButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: Spacing.md,
  },
});
