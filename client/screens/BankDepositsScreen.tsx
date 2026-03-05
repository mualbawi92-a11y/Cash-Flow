import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable, Modal, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import DateTimePicker from "@react-native-community/datetimepicker";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { StatCard } from "@/components/StatCard";
import { Transaction, formatCurrency, CURRENCIES } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function BankDepositsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState<Date>(new Date());
  const [dateTo, setDateTo] = useState<Date>(new Date());
  const [showDateFromPicker, setShowDateFromPicker] = useState(false);
  const [showDateToPicker, setShowDateToPicker] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState<string>("all");

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    setTransactions(txns.filter((t) => t.type === "bank_deposit"));
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const formatDateShort = (date: Date) => {
    return date.toLocaleDateString("en-GB", { year: "numeric", month: "2-digit", day: "2-digit" });
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const txDate = new Date(t.createdAt);
      const fromStart = new Date(dateFrom);
      fromStart.setHours(0, 0, 0, 0);
      if (txDate < fromStart) return false;

      const toEnd = new Date(dateTo);
      toEnd.setHours(23, 59, 59, 999);
      if (txDate > toEnd) return false;

      if (currencyFilter !== "all" && t.currency !== currencyFilter) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        if (
          !t.bankName?.toLowerCase().includes(q) &&
          !t.accountName?.toLowerCase().includes(q) &&
          !t.notes?.toLowerCase().includes(q) &&
          !t.senderName?.toLowerCase().includes(q) &&
          !t.beneficiaryName?.toLowerCase().includes(q)
        ) return false;
      }
      return true;
    });
  }, [transactions, dateFrom, dateTo, currencyFilter, searchQuery]);

  const totalDeposits = filteredTransactions
    .filter((t) => t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const totalCommissions = filteredTransactions
    .filter((t) => t.status === "completed" && t.commissionAmount)
    .reduce((sum, t) => sum + (t.commissionAmount || 0), 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const availableCurrencies = useMemo(() => {
    const codes = new Set(transactions.map((t) => t.currency));
    return CURRENCIES.filter((c) => codes.has(c.code));
  }, [transactions]);

  const renderHeader = () => (
    <View>
      <View style={styles.statsRow}>
        <StatCard icon="credit-card" label="إجمالي الإيداعات" value={formatCurrency(totalDeposits, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.primary} />
        <View style={{ width: Spacing.sm }} />
        <StatCard icon="percent" label="إجمالي العمولات" value={formatCurrency(totalCommissions, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.warning} />
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث عن إيداع..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <View style={styles.dateFilterRow}>
        <Pressable
          onPress={() => setShowDateFromPicker(true)}
          style={[styles.dateButton, { backgroundColor: theme.primary, borderColor: theme.border }]}
        >
          <Feather name="calendar" size={14} color="#FFFFFF" />
          <ThemedText type="small" style={{ color: "#FFFFFF", marginRight: Spacing.xs }}>
            {formatDateShort(dateFrom)}
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={() => setShowDateToPicker(true)}
          style={[styles.dateButton, { backgroundColor: theme.primary, borderColor: theme.border }]}
        >
          <Feather name="calendar" size={14} color="#FFFFFF" />
          <ThemedText type="small" style={{ color: "#FFFFFF", marginRight: Spacing.xs }}>
            {formatDateShort(dateTo)}
          </ThemedText>
        </Pressable>
      </View>

      {availableCurrencies.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.currencyFilterRow} contentContainerStyle={styles.currencyFilterContent}>
          <Pressable
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCurrencyFilter("all"); }}
            style={[styles.currencyButton, { backgroundColor: currencyFilter === "all" ? theme.primary : theme.backgroundSecondary }]}
          >
            <ThemedText type="small" style={{ color: currencyFilter === "all" ? "#FFFFFF" : theme.textSecondary }}>الكل</ThemedText>
          </Pressable>
          {availableCurrencies.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setCurrencyFilter(c.code); }}
              style={[styles.currencyButton, { backgroundColor: currencyFilter === c.code ? theme.primary : theme.backgroundSecondary }]}
            >
              <ThemedText type="small" style={{ color: currencyFilter === c.code ? "#FFFFFF" : theme.textSecondary }}>{c.code}</ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.resultRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>{filteredTransactions.length} إيداع</ThemedText>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-exchanges.png")}
      title="لا توجد إيداعات بنكية"
      description="لا توجد إيداعات في الفترة المحددة"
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
          paddingBottom: tabBarHeight + Spacing.fabSize + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredTransactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <TransactionCard transaction={item} onPress={() => handleTransactionPress(item)} />
        )}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      />
      <FAB onPress={() => navigation.navigate("NewBankDeposit")} bottom={tabBarHeight + Spacing.lg} />

      {showDateFromPicker ? (
        <Modal transparent animationType="fade" visible>
          <Pressable style={styles.dateModalOverlay} onPress={() => setShowDateFromPicker(false)}>
            <View style={[styles.dateModalContent, { backgroundColor: theme.backgroundDefault }]}>
              <ThemedText type="h4" style={styles.dateModalTitle}>من تاريخ</ThemedText>
              <DateTimePicker
                value={dateFrom}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event, selectedDate) => {
                  if (Platform.OS === "android") setShowDateFromPicker(false);
                  if (selectedDate) setDateFrom(selectedDate);
                }}
                themeVariant="dark"
              />
              {Platform.OS === "ios" ? (
                <Pressable onPress={() => setShowDateFromPicker(false)} style={[styles.dateModalDone, { backgroundColor: theme.primary }]}>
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
                value={dateTo}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event, selectedDate) => {
                  if (Platform.OS === "android") setShowDateToPicker(false);
                  if (selectedDate) setDateTo(selectedDate);
                }}
                themeVariant="dark"
              />
              {Platform.OS === "ios" ? (
                <Pressable onPress={() => setShowDateToPicker(false)} style={[styles.dateModalDone, { backgroundColor: theme.primary }]}>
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
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { flex: 1 },
  statsRow: { flexDirection: "row", marginBottom: Spacing.lg },
  searchContainer: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.lg, height: Spacing.inputHeight, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  searchInput: { flex: 1, marginRight: Spacing.sm, fontSize: 16, textAlign: "right" },
  dateFilterRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  dateButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, gap: Spacing.xs },
  currencyFilterRow: { marginBottom: Spacing.md, maxHeight: 36 },
  currencyFilterContent: { gap: Spacing.sm },
  currencyButton: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  resultRow: { flexDirection: "row", justifyContent: "flex-end", marginBottom: Spacing.md },
  sectionTitle: { marginBottom: Spacing.md },
  dateModalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  dateModalContent: { width: "100%", borderRadius: BorderRadius.xl, padding: Spacing.lg, alignItems: "center" },
  dateModalTitle: { marginBottom: Spacing.md, textAlign: "center" },
  dateModalDone: { marginTop: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing["3xl"], borderRadius: BorderRadius.lg, alignItems: "center" },
});
