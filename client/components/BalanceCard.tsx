import React from "react";
import { View, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { AccountBalance, formatCurrency } from "@/types/transaction";
import { Spacing, BorderRadius, Typography } from "@/constants/theme";

interface BalanceCardProps {
  balances: AccountBalance[];
  totalUSD: number;
}

export function BalanceCard({ balances, totalUSD }: BalanceCardProps) {
  return (
    <LinearGradient
      colors={["#0066FF", "#0052CC"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.card}
    >
      <View style={styles.header}>
        <View style={styles.iconContainer}>
          <Feather name="credit-card" size={20} color="#FFFFFF" />
        </View>
        <ThemedText style={styles.label}>إجمالي الرصيد</ThemedText>
      </View>

      <ThemedText style={styles.totalAmount}>
        {formatCurrency(totalUSD, "USD")}
      </ThemedText>

      <View style={styles.divider} />

      <View style={styles.balancesRow}>
        {balances.slice(0, 3).map((balance, index) => (
          <View key={balance.currency} style={styles.balanceItem}>
            <ThemedText style={styles.currencyCode}>{balance.currency}</ThemedText>
            <ThemedText style={styles.currencyAmount}>
              {balance.amount.toLocaleString()}
            </ThemedText>
          </View>
        ))}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    marginBottom: Spacing.xl,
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
  totalAmount: {
    color: "#FFFFFF",
    fontSize: 32,
    fontWeight: "700",
    marginBottom: Spacing.lg,
  },
  divider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    marginBottom: Spacing.lg,
  },
  balancesRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  balanceItem: {
    alignItems: "center",
  },
  currencyCode: {
    color: "rgba(255, 255, 255, 0.7)",
    fontSize: 12,
    marginBottom: Spacing.xs,
  },
  currencyAmount: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "600",
  },
});
