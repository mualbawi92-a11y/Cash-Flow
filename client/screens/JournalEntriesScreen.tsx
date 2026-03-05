import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable, Modal, Platform, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import DateTimePicker from "@react-native-community/datetimepicker";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { Transaction, formatCurrency, CURRENCIES } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface JournalCardProps {
  transaction: Transaction;
  onPress: () => void;
}

function JournalCard({ transaction, onPress }: JournalCardProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return (
    <AnimatedPressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={() => { scale.value = withSpring(0.98); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      style={[
        styles.journalCard,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.journalIcon, { backgroundColor: theme.primary + "15" }]}>
        <Feather name="repeat" size={20} color={theme.primary} />
      </View>

      <View style={styles.journalContent}>
        <View style={styles.journalRow}>
          <View style={styles.accountInfo}>
            <Feather name="arrow-up-right" size={14} color={theme.error} />
            <ThemedText type="body" style={{ marginRight: Spacing.xs }}>
              {transaction.accountName || "حساب"}
            </ThemedText>
          </View>
          <ThemedText type="h4" style={{ color: theme.error }}>
            {formatCurrency(transaction.amount, transaction.currency)}
          </ThemedText>
        </View>

        <View style={[styles.journalDivider, { backgroundColor: theme.border }]} />

        <View style={styles.journalRow}>
          <View style={styles.accountInfo}>
            <Feather name="arrow-down-left" size={14} color={theme.success} />
            <ThemedText type="body" style={{ marginRight: Spacing.xs }}>
              {transaction.toAccountName || "حساب"}
            </ThemedText>
          </View>
          <ThemedText type="h4" style={{ color: theme.success }}>
            {formatCurrency(transaction.amount, transaction.currency)}
          </ThemedText>
        </View>

        {transaction.notes ? (
          <ThemedText type="small" style={[styles.notes, { color: theme.textSecondary }]}>
            {transaction.notes}
          </ThemedText>
        ) : null}

        <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>
          {formattedDate}
        </ThemedText>
      </View>

      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
    </AnimatedPressable>
  );
}

export default function JournalEntriesScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [dateFrom, setDateFrom] = useState<Date>(new Date());
  const [dateTo, setDateTo] = useState<Date>(new Date());
  const [showDateFromPicker, setShowDateFromPicker] = useState(false);
  const [showDateToPicker, setShowDateToPicker] = useState(false);
  const [currencyFilter, setCurrencyFilter] = useState<string>("all");

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    const entries = txns.filter((t) => t.type === "journal_entry");
    setTransactions(entries);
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

      return true;
    });
  }, [transactions, dateFrom, dateTo, currencyFilter]);

  const totalAmount = filteredTransactions
    .filter((t) => t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const availableCurrencies = useMemo(() => {
    const codes = new Set(transactions.map((t) => t.currency));
    return CURRENCIES.filter((c) => codes.has(c.code));
  }, [transactions]);

  const renderHeader = () => (
    <View>
      <View
        style={[
          styles.summaryCard,
          {
            backgroundColor: theme.backgroundDefault,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <View style={[styles.summaryIcon, { backgroundColor: theme.primary + "15" }]}>
          <Feather name="book-open" size={24} color={theme.primary} />
        </View>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          إجمالي القيود المزدوجة
        </ThemedText>
        <ThemedText type="h2" style={{ color: theme.text }}>
          {formatCurrency(totalAmount, currencyFilter !== "all" ? currencyFilter : "USD")}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {filteredTransactions.length} قيد
        </ThemedText>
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

      {filteredTransactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>سجل القيود</ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد قيود مزدوجة"
      description="لا توجد قيود في الفترة المحددة"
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
          <JournalCard transaction={item} onPress={() => handleTransactionPress(item)} />
        )}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      />
      <FAB onPress={() => navigation.navigate("NewJournalEntry")} bottom={tabBarHeight + Spacing.lg} />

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
  container: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { flex: 1 },
  summaryCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, alignItems: "center", marginBottom: Spacing.xl, gap: Spacing.xs },
  summaryIcon: { width: 56, height: 56, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center", marginBottom: Spacing.sm },
  sectionTitle: { marginBottom: Spacing.md },
  journalCard: { flexDirection: "row", alignItems: "flex-start", padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.xs },
  journalIcon: { width: 38, height: 38, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center", marginLeft: Spacing.md },
  journalContent: { flex: 1 },
  journalRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  accountInfo: { flexDirection: "row", alignItems: "center" },
  journalDivider: { height: 1, marginVertical: Spacing.sm },
  notes: { marginTop: Spacing.sm },
  dateFilterRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  dateButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, gap: Spacing.xs },
  currencyFilterRow: { marginBottom: Spacing.md, maxHeight: 36 },
  currencyFilterContent: { gap: Spacing.sm },
  currencyButton: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  dateModalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  dateModalContent: { width: "100%", borderRadius: BorderRadius.xl, padding: Spacing.lg, alignItems: "center" },
  dateModalTitle: { marginBottom: Spacing.md, textAlign: "center" },
  dateModalDone: { marginTop: Spacing.md, paddingVertical: Spacing.sm, paddingHorizontal: Spacing["3xl"], borderRadius: BorderRadius.lg, alignItems: "center" },
});
