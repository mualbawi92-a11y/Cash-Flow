import React from "react";
import { View, StyleSheet, Text } from "react-native";
import { TransactionStatus } from "@/types/transaction";
import { useTheme } from "@/hooks/useTheme";
import { BorderRadius, Spacing, Typography } from "@/constants/theme";

interface StatusBadgeProps {
  status: TransactionStatus;
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const { theme } = useTheme();

  const getStatusConfig = () => {
    switch (status) {
      case "completed":
        return { label: "مكتمل", color: theme.success };
      case "pending":
        return { label: "قيد الانتظار", color: theme.warning };
      case "failed":
        return { label: "فشل", color: theme.error };
      default:
        return { label: status, color: theme.textSecondary };
    }
  };

  const config = getStatusConfig();

  return (
    <View style={[styles.badge, { backgroundColor: config.color + "20" }]}>
      <Text style={[styles.text, { color: config.color }]}>{config.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
  text: {
    ...Typography.caption,
    fontWeight: "600",
  },
});
