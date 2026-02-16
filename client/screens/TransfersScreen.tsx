import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable } from "react-native";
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
import { StatCard } from "@/components/StatCard";
import { Transaction, formatCurrency } from "@/types/transaction";
import { getTransactions } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function TransfersScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<"all" | "incoming" | "outgoing">("all");
  const [searchQuery, setSearchQuery] = useState("");

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    const transfers = txns.filter((t) => t.type === "transfer" || t.type === "outgoing_transfer");
    setTransactions(transfers);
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

  const filteredTransactions = transactions.filter((t) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "incoming" && t.type === "transfer") ||
      (filter === "outgoing" && t.type === "outgoing_transfer");

    const matchesSearch =
      t.recipient?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.accountName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.notes?.toLowerCase().includes(searchQuery.toLowerCase());

    return matchesFilter && (searchQuery === "" || matchesSearch);
  });

  const incomingTotal = transactions
    .filter((t) => t.type === "transfer" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const outgoingTotal = transactions
    .filter((t) => t.type === "outgoing_transfer" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const renderHeader = () => (
    <View>
      <View style={styles.statsRow}>
        <StatCard
          icon="arrow-down-left"
          label="حوالات واردة"
          value={formatCurrency(incomingTotal, "USD")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="arrow-up-right"
          label="حوالات صادرة"
          value={formatCurrency(outgoingTotal, "USD")}
          color={theme.error}
        />
      </View>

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
          placeholder="بحث عن حوالة..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <View style={styles.filterRow}>
        {[
          { key: "all", label: "الكل" },
          { key: "incoming", label: "واردة" },
          { key: "outgoing", label: "صادرة" },
        ].map((item) => (
          <Pressable
            key={item.key}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setFilter(item.key as typeof filter);
            }}
            style={[
              styles.filterButton,
              {
                backgroundColor: filter === item.key ? theme.primary : theme.backgroundSecondary,
              },
            ]}
          >
            <ThemedText
              type="small"
              style={{ color: filter === item.key ? "#FFFFFF" : theme.textSecondary }}
            >
              {item.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      {filteredTransactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          سجل الحوالات
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transfers.png")}
      title="لا توجد حوالات"
      description="أضف حوالة جديدة لتظهر هنا"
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
      <FAB
        onPress={() => navigation.navigate("NewTransfer")}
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
  statsRow: {
    flexDirection: "row",
    marginBottom: Spacing.lg,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    marginRight: Spacing.sm,
    fontSize: 16,
    textAlign: "right",
  },
  filterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  filterButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
});
