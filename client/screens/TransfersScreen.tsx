import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { StatCard } from "@/components/StatCard";
import { DatePickerField } from "@/components/DatePickerField";
import { Transaction, formatCurrency, CURRENCIES } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { getAgents, Agent } from "@/lib/network";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type FilterType = "all" | "incoming" | "outgoing" | "network";

export default function TransfersScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [networkAgents, setNetworkAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterType>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [dateFrom, setDateFrom] = useState<Date>(() => {
    const d = new Date();
    d.setDate(1);
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [dateTo, setDateTo] = useState<Date>(new Date());
  const [currencyFilter, setCurrencyFilter] = useState<string>("all");

  const loadData = useCallback(async () => {
    const [txns, agents] = await Promise.all([getTransactions(), getAgents()]);
    const transfers = txns.filter(
      (t) => t.type === "transfer" || t.type === "outgoing_transfer" || t.type === "network_outgoing"
    );
    setTransactions(transfers);
    setNetworkAgents(agents);
    setLoading(false);
  }, []);

  useFocusEffect(useCallback(() => { loadData(); }, [loadData]));

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      const matchesFilter =
        filter === "all" ||
        (filter === "incoming" && t.type === "transfer") ||
        (filter === "outgoing" && t.type === "outgoing_transfer") ||
        (filter === "network" && t.type === "network_outgoing");
      if (!matchesFilter) return false;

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
          !t.recipient?.toLowerCase().includes(q) &&
          !t.accountName?.toLowerCase().includes(q) &&
          !t.beneficiaryName?.toLowerCase().includes(q) &&
          !t.senderName?.toLowerCase().includes(q) &&
          !t.notes?.toLowerCase().includes(q)
        ) return false;
      }

      // عند تبويب "صادرة شبكة" — فقط ما ذهب لوكلاء موجودين في الشبكة
      if (filter === "network" && networkAgents.length > 0) {
        const agentNames = networkAgents.map((a) => a.name.toLowerCase());
        const matchesAgent = agentNames.some((n) => t.notes?.toLowerCase().includes(n));
        // نعرض كل network_outgoing حتى لو لم يُطابق وكيل حالي (ربما حُذف)
        // لكن نضع إشارة لاحقاً
      }

      return true;
    });
  }, [transactions, filter, dateFrom, dateTo, currencyFilter, searchQuery, networkAgents]);

  const incomingTotal = useMemo(() =>
    filteredTransactions
      .filter((t) => t.type === "transfer" && t.status === "completed")
      .reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions]
  );

  const outgoingTotal = useMemo(() =>
    filteredTransactions
      .filter((t) => (t.type === "outgoing_transfer" || t.type === "network_outgoing") && t.status === "completed")
      .reduce((sum, t) => sum + t.amount, 0),
    [filteredTransactions]
  );

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const availableCurrencies = useMemo(() => {
    const codes = new Set(transactions.map((t) => t.currency));
    return CURRENCIES.filter((c) => codes.has(c.code));
  }, [transactions]);

  const FILTER_TABS: { key: FilterType; label: string; icon: string }[] = [
    { key: "all", label: "الكل", icon: "layers" },
    { key: "incoming", label: "واردة", icon: "arrow-down-left" },
    { key: "outgoing", label: "صادرة", icon: "arrow-up-right" },
    { key: "network", label: "صادرة شبكة", icon: "wifi" },
  ];

  const renderHeader = () => (
    <View>
      <View style={styles.statsRow}>
        <StatCard icon="arrow-down-left" label="حوالات واردة" value={formatCurrency(incomingTotal, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.success} />
        <View style={{ width: Spacing.sm }} />
        <StatCard icon="arrow-up-right" label="حوالات صادرة" value={formatCurrency(outgoingTotal, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.error} />
      </View>

      <View style={[styles.searchContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث عن حوالة..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <View style={styles.dateFilterRow}>
        <DatePickerField value={dateFrom} onChange={setDateFrom} label="من تاريخ" containerStyle={{ flex: 1 }} />
        <DatePickerField value={dateTo} onChange={setDateTo} label="إلى تاريخ" containerStyle={{ flex: 1 }} />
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

      {/* تبويبات الفلتر */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
        {FILTER_TABS.map((tab) => (
          <Pressable
            key={tab.key}
            onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setFilter(tab.key); }}
            style={[
              styles.filterButton,
              {
                backgroundColor: filter === tab.key ? theme.primary : theme.backgroundSecondary,
                marginLeft: Spacing.sm,
              },
            ]}
          >
            <Feather name={tab.icon as any} size={14} color={filter === tab.key ? "#fff" : theme.textSecondary} />
            <ThemedText type="small" style={{ color: filter === tab.key ? "#FFFFFF" : theme.textSecondary }}>
              {tab.label}
            </ThemedText>
          </Pressable>
        ))}
      </ScrollView>

      {filter === "network" && networkAgents.length > 0 ? (
        <View style={[styles.agentsBanner, { backgroundColor: theme.primary + "10", borderColor: theme.primary + "30" }]}>
          <Feather name="users" size={14} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
            {networkAgents.length} وكيل في الشبكة · الحوالات المرسلة عبر الوكلاء
          </ThemedText>
        </View>
      ) : null}

      <View style={styles.resultRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>{filteredTransactions.length} حوالة</ThemedText>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transfers.png")}
      title="لا توجد حوالات"
      description={filter === "network" ? "لا توجد حوالات شبكة في الفترة المحددة" : "لا توجد حوالات في الفترة المحددة"}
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
        renderItem={({ item }) => {
          if (item.type === "network_outgoing") {
            const cardColor = "#6366F1";
            const statusColors: Record<string, string> = {
              completed: "#10B981",
              pending: cardColor,
              cancelled: "#6B7280",
            };
            const statusLabels: Record<string, string> = {
              completed: "مسلمة",
              pending: "بانتظار التسليم",
              cancelled: "ملغاة",
            };
            const sc = statusColors[item.status] || cardColor;
            return (
              <Pressable
                onPress={() => handleTransactionPress(item)}
                style={{
                  backgroundColor: theme.backgroundDefault,
                  borderRadius: BorderRadius.lg,
                  borderWidth: 1.5,
                  borderColor: sc + "40",
                  padding: Spacing.md,
                  marginBottom: Spacing.md,
                }}
              >
                {/* رأس الكارد */}
                <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.sm }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: sc + "20", paddingHorizontal: Spacing.sm, paddingVertical: 3, borderRadius: BorderRadius.sm }}>
                    <Feather name="send" size={12} color={sc} />
                    <ThemedText type="small" style={{ color: sc, fontWeight: "700" }}>
                      {statusLabels[item.status] || item.status}
                    </ThemedText>
                  </View>
                  <View style={{ alignItems: "flex-end", gap: 2 }}>
                    {item.transferNumber ? (
                      <ThemedText type="small" style={{ color: sc, fontWeight: "700", letterSpacing: 1 }}>
                        #{item.transferNumber}
                      </ThemedText>
                    ) : null}
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
                    </ThemedText>
                  </View>
                </View>

                {/* المرسل ← المستفيد */}
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>المرسل</ThemedText>
                    <ThemedText type="h4" numberOfLines={1}>{item.senderName || "—"}</ThemedText>
                  </View>
                  <Feather name="arrow-left" size={16} color={sc} style={{ marginHorizontal: Spacing.xs }} />
                  <View style={{ flex: 1, alignItems: "flex-end" }}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>المستفيد</ThemedText>
                    <ThemedText type="h4" numberOfLines={1}>{item.beneficiaryName || "—"}</ThemedText>
                  </View>
                </View>

                {/* المبلغ */}
                <View style={{ backgroundColor: sc + "12", borderRadius: BorderRadius.md, padding: Spacing.sm, alignItems: "center", marginBottom: Spacing.xs }}>
                  <ThemedText type="h3" style={{ color: sc }}>
                    {formatCurrency(item.amount, item.currency)}
                  </ThemedText>
                </View>

                {/* المدينة */}
                {item.receivingCity ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: Spacing.xs }}>
                    <Feather name="map-pin" size={12} color={theme.textSecondary} />
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.receivingCity}</ThemedText>
                  </View>
                ) : null}
              </Pressable>
            );
          }
          return <TransactionCard transaction={item} onPress={() => handleTransactionPress(item)} />;
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
      />
      <FAB
        onPress={() => filter === "network" ? navigation.navigate("NewTransfer", { initialType: "network_outgoing" }) : navigation.navigate("NewTransfer")}
        bottom={tabBarHeight + Spacing.lg}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  list: { flex: 1 },
  statsRow: { flexDirection: "row", marginBottom: Spacing.lg },
  searchContainer: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.lg, height: Spacing.inputHeight, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  searchInput: { flex: 1, marginRight: Spacing.sm, fontSize: 16, textAlign: "right" },
  dateFilterRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  currencyFilterRow: { marginBottom: Spacing.md, maxHeight: 36 },
  currencyFilterContent: { gap: Spacing.sm },
  currencyButton: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  filterButton: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg },
  agentsBanner: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing.sm },
  resultRow: { flexDirection: "row", justifyContent: "flex-end", marginBottom: Spacing.md },
  sectionTitle: { marginBottom: Spacing.md },
});
