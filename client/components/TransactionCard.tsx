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
import { Transaction, formatCurrency, getTransactionTypeName } from "@/types/transaction";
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

  const getIconAndColor = () => {
    switch (transaction.type) {
      case "transfer":
        return { icon: "arrow-down-left" as const, color: theme.success };
      case "outgoing_transfer":
        return { icon: "arrow-up-right" as const, color: theme.error };
      case "bank_deposit":
        return { icon: "credit-card" as const, color: theme.primary };
      case "journal_entry":
        return { icon: "repeat" as const, color: theme.primary };
      case "accounting_entry":
        return { icon: "layers" as const, color: theme.primary };
      case "exchange":
        return { icon: "refresh-cw" as const, color: theme.warning };
      case "receipt":
        return { icon: "arrow-down-left" as const, color: theme.success };
      case "payment":
        return { icon: "arrow-up-right" as const, color: theme.error };
      default:
        return { icon: "file" as const, color: theme.textSecondary };
    }
  };

  const getTypeLabel = () => {
    switch (transaction.type) {
      case "transfer":
        return transaction.recipient || "حوالة واردة";
      case "outgoing_transfer":
        return transaction.recipient || "حوالة صادرة";
      case "bank_deposit":
        return transaction.bankName || "إيداع بنكي";
      case "journal_entry":
        return `${transaction.accountName} → ${transaction.toAccountName}`;
      case "accounting_entry":
        return `قيد محاسبي #${transaction.entryNumber || ""}`;
      case "exchange":
        return "صرف عملات";
      case "receipt":
        return transaction.accountName || "قبض";
      case "payment":
        return transaction.accountName || "صرف";
      default:
        return "معاملة";
    }
  };

  const getAmountColor = () => {
    switch (transaction.type) {
      case "outgoing_transfer":
      case "payment":
      case "bank_deposit":
        return theme.error;
      case "transfer":
      case "receipt":
        return theme.success;
      default:
        return theme.text;
    }
  };

  const getAmountPrefix = () => {
    switch (transaction.type) {
      case "outgoing_transfer":
      case "payment":
      case "bank_deposit":
        return "-";
      case "transfer":
      case "receipt":
        return "+";
      default:
        return "";
    }
  };

  const { icon, color: iconColor } = getIconAndColor();

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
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
          <ThemedText
            type="h4"
            style={[styles.amount, { color: getAmountColor() }]}
          >
            {getAmountPrefix()}{formatCurrency(transaction.amount, transaction.currency)}
          </ThemedText>
          <StatusBadge status={transaction.status} />
        </View>

        <View style={styles.bottomRow}>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {getTypeLabel()}
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {formattedDate}
          </ThemedText>
        </View>

        {(transaction.senderName || transaction.beneficiaryName) ? (
          <View style={styles.namesRow}>
            {transaction.senderName ? (
              <View style={styles.nameChip}>
                <Feather name="user" size={11} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 11 }} numberOfLines={1}>{transaction.senderName}</ThemedText>
              </View>
            ) : null}
            {transaction.senderName && transaction.beneficiaryName ? (
              <Feather name="arrow-left" size={11} color={theme.textSecondary} />
            ) : null}
            {transaction.beneficiaryName ? (
              <View style={styles.nameChip}>
                <Feather name="user-check" size={11} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary, fontSize: 11 }} numberOfLines={1}>{transaction.beneficiaryName}</ThemedText>
              </View>
            ) : null}
          </View>
        ) : null}

        {transaction.commissionAmount && transaction.commissionAmount > 0 ? (
          <View style={styles.commissionRow}>
            <Feather name="percent" size={12} color={theme.warning} />
            <ThemedText type="small" style={{ color: theme.warning, marginLeft: Spacing.xs }}>
              عمولة: {formatCurrency(transaction.commissionAmount, transaction.currency)}
              {transaction.commissionType === "earned" ? " (محصلة)" : " (علينا)"}
            </ThemedText>
          </View>
        ) : null}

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
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  iconContainer: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.xs,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.sm,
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
  namesRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 4,
    marginTop: Spacing.xs,
  },
  nameChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    maxWidth: 130,
  },
  commissionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: Spacing.xs,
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
