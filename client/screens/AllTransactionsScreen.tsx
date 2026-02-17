import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable, Modal, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import DateTimePicker from "@react-native-community/datetimepicker";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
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
  const headerHeight = useHeaderHeight();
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
  const [showDateFromPicker, setShowDateFromPicker] = useState(false);
  const [showDateToPicker, setShowDateToPicker] = useState(false);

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
        const q = searchQuery.toLowerCase();
        const matchesSearch =
          t.recipient?.toLowerCase().includes(q) ||
          t.accountName?.toLowerCase().includes(q) ||
          t.toAccountName?.toLowerCase().includes(q) ||
          t.notes?.toLowerCase().includes(q) ||
          t.bankName?.toLowerCase().includes(q) ||
          getTransactionTypeName(t.type).toLowerCase().includes(q);
        if (!matchesSearch) return false;
      }

      return true;
    });
  }, [transactions, typeFilter, dateFrom, dateTo, searchQuery]);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const formatDateShort = (date: Date) => {
    return date.toLocaleDateString("en-GB", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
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
          placeholder="بحث في المعاملات..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
          testID="input-search-transactions"
        />
      </View>

      <View style={styles.dateFilterRow}>
        <Pressable
          onPress={() => setShowDateFromPicker(true)}
          style={[
            styles.dateButton,
            {
              backgroundColor: dateFrom ? theme.primary : theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
          testID="button-date-from"
        >
          <Feather name="calendar" size={14} color={dateFrom ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText
            type="small"
            style={{ color: dateFrom ? "#FFFFFF" : theme.textSecondary, marginRight: Spacing.xs }}
          >
            {dateFrom ? formatDateShort(dateFrom) : "من تاريخ"}
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => setShowDateToPicker(true)}
          style={[
            styles.dateButton,
            {
              backgroundColor: dateTo ? theme.primary : theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
          testID="button-date-to"
        >
          <Feather name="calendar" size={14} color={dateTo ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText
            type="small"
            style={{ color: dateTo ? "#FFFFFF" : theme.textSecondary, marginRight: Spacing.xs }}
          >
            {dateTo ? formatDateShort(dateTo) : "إلى تاريخ"}
          </ThemedText>
        </Pressable>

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
          paddingTop: headerHeight + Spacing.xl,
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

      {showDateFromPicker ? (
        <Modal transparent animationType="fade" visible>
          <Pressable style={styles.dateModalOverlay} onPress={() => setShowDateFromPicker(false)}>
            <View style={[styles.dateModalContent, { backgroundColor: theme.backgroundDefault }]}>
              <ThemedText type="h4" style={styles.dateModalTitle}>من تاريخ</ThemedText>
              <DateTimePicker
                value={dateFrom || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event, selectedDate) => {
                  if (Platform.OS === "android") setShowDateFromPicker(false);
                  if (selectedDate) setDateFrom(selectedDate);
                }}
                themeVariant="dark"
              />
              {Platform.OS === "ios" ? (
                <Pressable
                  onPress={() => setShowDateFromPicker(false)}
                  style={[styles.dateModalDone, { backgroundColor: theme.primary }]}
                >
                  <ThemedText type="body" style={{ color: "#FFFFFF" }}>تم</ThemedText>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Modal>
      ) : null}

      {showDateToPicker ? (
        <Modal transparent animationType="fade" visible>
          <Pressable style={styles.dateModalOverlay} onPress={() => setShowDateToPicker(false)}>
            <View style={[styles.dateModalContent, { backgroundColor: theme.backgroundDefault }]}>
              <ThemedText type="h4" style={styles.dateModalTitle}>إلى تاريخ</ThemedText>
              <DateTimePicker
                value={dateTo || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event, selectedDate) => {
                  if (Platform.OS === "android") setShowDateToPicker(false);
                  if (selectedDate) setDateTo(selectedDate);
                }}
                themeVariant="dark"
              />
              {Platform.OS === "ios" ? (
                <Pressable
                  onPress={() => setShowDateToPicker(false)}
                  style={[styles.dateModalDone, { backgroundColor: theme.primary }]}
                >
                  <ThemedText type="body" style={{ color: "#FFFFFF" }}>تم</ThemedText>
                </Pressable>
              ) : null}
            </View>
          </Pressable>
        </Modal>
      ) : null}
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
  dateButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.xs,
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
  dateModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  dateModalContent: {
    width: "100%",
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: "center",
  },
  dateModalTitle: {
    marginBottom: Spacing.md,
    textAlign: "center",
  },
  dateModalDone: {
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing["3xl"],
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
});
