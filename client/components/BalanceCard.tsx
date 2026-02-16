import React from "react";
import { View, StyleSheet, ScrollView } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { AccountBalance, formatCurrency, getCurrencySymbol } from "@/types/transaction";
import { Spacing, BorderRadius, GradientColors } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

interface BalanceCardProps {
  balances: AccountBalance[];
  totalUSD?: number;
}

export function BalanceCard({ balances }: BalanceCardProps) {
  const { themeName } = useTheme();
  const gradientColors = GradientColors[themeName]?.card || GradientColors.dark.card;
  const nonZeroBalances = balances.filter((b) => b.amount !== 0);
  
  return (
    <LinearGradient
      colors={[...gradientColors]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.iconContainer}>
          <Feather name="credit-card" size={20} color="#FFFFFF" />
        </View>
        <ThemedText style={styles.label}>الأرصدة</ThemedText>
      </View>

      {nonZeroBalances.length > 0 ? (
        <ScrollView 
          horizontal 
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.balancesScroll}
        >
          {nonZeroBalances.map((balance) => (
            <View key={balance.currency} style={styles.balanceCard}>
              <ThemedText style={styles.currencyCode}>
                {getCurrencySymbol(balance.currency)} {balance.currency}
              </ThemedText>
              <ThemedText style={styles.currencyAmount}>
                {balance.amount.toLocaleString("en-US")}
              </ThemedText>
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={styles.emptyBalances}>
          <ThemedText style={styles.emptyText}>لا توجد أرصدة</ThemedText>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.sm,
  },
  label: {
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 14,
  },
  balancesScroll: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  balanceCard: {
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: "center",
    minWidth: 100,
  },
  currencyCode: {
    color: "rgba(255, 255, 255, 0.8)",
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  currencyAmount: {
    color: "#FFFFFF",
    fontSize: 20,
    fontWeight: "700",
  },
  emptyBalances: {
    alignItems: "center",
    padding: Spacing.md,
  },
  emptyText: {
    color: "rgba(255, 255, 255, 0.6)",
    fontSize: 14,
  },
});
