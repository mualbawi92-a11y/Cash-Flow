import React from "react";
import { View, StyleSheet, Pressable } from "react-native";
import { Feather } from "@expo/vector-icons";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { StatusBadge } from "@/components/StatusBadge";
import { Transaction, formatCurrency } from "@/types/transaction";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface TransactionCardProps {
  transaction: Transaction;
  onPress?: () => void;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function TransactionCard({ transaction, onPress }: TransactionCardProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(0.98, { damping: 15, stiffness: 150 });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, { damping: 15, stiffness: 150 });
  };

  const handlePress = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress?.();
  };

  const isTransfer = transaction.type === "transfer";
  const icon = isTransfer ? "send" : "repeat";
  const iconColor = isTransfer ? theme.primary : theme.success;

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("ar-SA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={[
        styles.card,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.iconContainer, { backgroundColor: iconColor + "15" }]}>
        <Feather name={icon} size={20} color={iconColor} />
      </View>

      <View style={styles.content}>
        <View style={styles.topRow}>
          <ThemedText type="h4" style={styles.amount}>
            {formatCurrency(transaction.amount, transaction.currency)}
          </ThemedText>
          <StatusBadge status={transaction.status} />
        </View>

        <View style={styles.bottomRow}>
          <ThemedText
            type="small"
            style={{ color: theme.textSecondary }}
          >
            {isTransfer ? transaction.recipient || "حوالة" : "صرف عملات"}
          </ThemedText>
          <ThemedText
            type="small"
            style={{ color: theme.textSecondary }}
          >
            {formattedDate}
          </ThemedText>
        </View>

        {transaction.type === "exchange" && transaction.toAmount ? (
          <View style={styles.exchangeRow}>
            <Feather name="arrow-right" size={14} color={theme.textSecondary} />
            <ThemedText type="small" style={{ color: theme.success, marginLeft: Spacing.xs }}>
              {formatCurrency(transaction.toAmount, transaction.toCurrency || "USD")}
            </ThemedText>
          </View>
        ) : null}
      </View>

      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.md,
  },
  content: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.xs,
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  exchangeRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
  },
  amount: {
    fontWeight: "700",
  },
});
