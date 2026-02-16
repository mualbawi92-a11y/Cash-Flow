import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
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

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { FAB } from "@/components/FAB";
import { Transaction, formatCurrency } from "@/types/transaction";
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
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const txns = await getTransactions();
    const entries = txns.filter((t) => t.type === "journal_entry");
    setTransactions(entries);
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

  const totalAmount = transactions
    .filter((t) => t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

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
          {formatCurrency(totalAmount, "USD")}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {transactions.length} قيد
        </ThemedText>
      </View>

      {transactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          سجل القيود
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد قيود مزدوجة"
      description="أضف قيد مزدوج لنقل المبالغ بين الحسابات"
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
        data={transactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <JournalCard transaction={item} onPress={() => handleTransactionPress(item)} />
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
        onPress={() => navigation.navigate("NewJournalEntry")}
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
  summaryCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    alignItems: "center",
    marginBottom: Spacing.xl,
    gap: Spacing.xs,
  },
  summaryIcon: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
  journalCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  journalIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.md,
  },
  journalContent: {
    flex: 1,
  },
  journalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  accountInfo: {
    flexDirection: "row",
    alignItems: "center",
  },
  journalDivider: {
    height: 1,
    marginVertical: Spacing.sm,
  },
  notes: {
    marginTop: Spacing.sm,
  },
});
