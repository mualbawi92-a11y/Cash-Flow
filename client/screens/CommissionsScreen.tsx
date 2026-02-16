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
import { StatCard } from "@/components/StatCard";
import { Commission, formatCurrency } from "@/types/transaction";
import { getCommissions } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface CommissionCardProps {
  commission: Commission;
}

function CommissionCard({ commission }: CommissionCardProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const isEarned = commission.type === "earned";

  const formattedDate = new Date(commission.createdAt).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  return (
    <AnimatedPressable
      onPressIn={() => { scale.value = withSpring(0.98); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      style={[
        styles.commissionCard,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.commissionIcon, { backgroundColor: isEarned ? theme.success + "15" : theme.error + "15" }]}>
        <Feather name={isEarned ? "arrow-down-left" : "arrow-up-right"} size={20} color={isEarned ? theme.success : theme.error} />
      </View>

      <View style={styles.commissionInfo}>
        <ThemedText type="h4" style={{ color: isEarned ? theme.success : theme.error }}>
          {isEarned ? "+" : "-"}{formatCurrency(commission.amount, commission.currency)}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {commission.description}
        </ThemedText>
        {commission.accountName ? (
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {commission.accountName}
          </ThemedText>
        ) : null}
      </View>

      <View style={styles.commissionMeta}>
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: commission.status === "completed" ? theme.success + "20" : theme.warning + "20" },
          ]}
        >
          <ThemedText
            type="small"
            style={{ color: commission.status === "completed" ? theme.success : theme.warning }}
          >
            {commission.status === "completed" ? "مكتمل" : "قيد الانتظار"}
          </ThemedText>
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {formattedDate}
        </ThemedText>
      </View>
    </AnimatedPressable>
  );
}

export default function CommissionsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const comms = await getCommissions();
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

  const earnedTotal = commissions
    .filter((c) => c.type === "earned" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const paidTotal = commissions
    .filter((c) => c.type === "paid" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const pendingTotal = commissions
    .filter((c) => c.status === "pending")
    .reduce((sum, c) => sum + c.amount, 0);

  const renderHeader = () => (
    <View>
      <View style={styles.statsRow}>
        <StatCard
          icon="arrow-down-left"
          label="عمولات محققة"
          value={formatCurrency(earnedTotal, "USD")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="arrow-up-right"
          label="عمولات مدفوعة"
          value={formatCurrency(paidTotal, "USD")}
          color={theme.error}
        />
      </View>

      <View
        style={[
          styles.netCard,
          {
            backgroundColor: theme.backgroundDefault,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          صافي العمولات
        </ThemedText>
        <ThemedText
          type="h2"
          style={{ color: earnedTotal - paidTotal >= 0 ? theme.success : theme.error }}
        >
          {formatCurrency(earnedTotal - paidTotal, "USD")}
        </ThemedText>
        {pendingTotal > 0 ? (
          <ThemedText type="small" style={{ color: theme.warning }}>
            قيد الانتظار: {formatCurrency(pendingTotal, "USD")}
          </ThemedText>
        ) : null}
      </View>

      {commissions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          سجل العمولات
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-exchanges.png")}
      title="لا توجد عمولات"
      description="أضف عمولة جديدة لتتبع أرباحك"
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
        data={commissions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => <CommissionCard commission={item} />}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      />
      <FAB
        onPress={() => navigation.navigate("NewCommission")}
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
  netCard: {
    padding: Spacing.xl,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    alignItems: "center",
    marginBottom: Spacing.xl,
    gap: Spacing.xs,
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
  commissionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  commissionIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.md,
  },
  commissionInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  commissionMeta: {
    alignItems: "flex-end",
    gap: Spacing.xs,
  },
  statusBadge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
});
