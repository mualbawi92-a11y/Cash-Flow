import React from "react";
import { View, StyleSheet, ScrollView, Share, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { StatusBadge } from "@/components/StatusBadge";
import { Transaction, formatCurrency, getCurrencySymbol } from "@/types/transaction";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type TransactionDetailsRouteProp = RouteProp<RootStackParamList, "TransactionDetails">;

interface DetailRowProps {
  label: string;
  value: string;
  valueColor?: string;
}

function DetailRow({ label, value, valueColor }: DetailRowProps) {
  const { theme } = useTheme();

  return (
    <View style={styles.detailRow}>
      <ThemedText type="body" style={{ color: theme.textSecondary }}>
        {label}
      </ThemedText>
      <ThemedText type="body" style={[styles.detailValue, valueColor ? { color: valueColor } : null]}>
        {value}
      </ThemedText>
    </View>
  );
}

export default function TransactionDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const route = useRoute<TransactionDetailsRouteProp>();
  const { transaction } = route.params;

  const isTransfer = transaction.type === "transfer";

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("ar-SA", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const message = isTransfer
      ? `حوالة بمبلغ ${formatCurrency(transaction.amount, transaction.currency)} إلى ${transaction.recipient}`
      : `صرف ${formatCurrency(transaction.amount, transaction.currency)} إلى ${formatCurrency(transaction.toAmount || 0, transaction.toCurrency || "")}`;

    await Share.share({
      message: `${message}\nالتاريخ: ${formattedDate}\nرقم المعاملة: ${transaction.id}`,
    });
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={styles.header}>
        <View
          style={[
            styles.iconContainer,
            {
              backgroundColor: isTransfer ? theme.primary + "15" : theme.success + "15",
            },
          ]}
        >
          <Feather
            name={isTransfer ? "send" : "repeat"}
            size={32}
            color={isTransfer ? theme.primary : theme.success}
          />
        </View>

        <ThemedText type="h1" style={styles.amount}>
          {formatCurrency(transaction.amount, transaction.currency)}
        </ThemedText>

        {!isTransfer && transaction.toAmount ? (
          <View style={styles.exchangeInfo}>
            <Feather name="arrow-down" size={20} color={theme.success} />
            <ThemedText type="h3" style={{ color: theme.success }}>
              {formatCurrency(transaction.toAmount, transaction.toCurrency || "")}
            </ThemedText>
          </View>
        ) : null}

        <StatusBadge status={transaction.status} />
      </View>

      <View
        style={[
          styles.detailsCard,
          {
            backgroundColor: theme.backgroundDefault,
            borderColor: theme.cardBorder,
          },
        ]}
      >
        <ThemedText type="h4" style={styles.detailsTitle}>
          تفاصيل المعاملة
        </ThemedText>

        <DetailRow label="نوع المعاملة" value={isTransfer ? "حوالة" : "صرف عملات"} />
        <DetailRow label="رقم المعاملة" value={transaction.id} />
        <DetailRow label="التاريخ" value={formattedDate} />

        {isTransfer ? (
          <DetailRow label="المستلم" value={transaction.recipient || "-"} />
        ) : (
          <>
            <DetailRow label="من" value={transaction.currency} />
            <DetailRow label="إلى" value={transaction.toCurrency || "-"} />
            <DetailRow
              label="سعر الصرف"
              value={`1 ${transaction.currency} = ${transaction.exchangeRate?.toFixed(4)} ${transaction.toCurrency}`}
              valueColor={theme.success}
            />
          </>
        )}

        {transaction.notes ? (
          <DetailRow label="ملاحظات" value={transaction.notes} />
        ) : null}
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleShare}
          style={[
            styles.actionButton,
            {
              backgroundColor: theme.backgroundDefault,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <Feather name="share-2" size={20} color={theme.primary} />
          <ThemedText type="body" style={{ color: theme.primary }}>
            مشاركة
          </ThemedText>
        </Pressable>

        <Pressable
          style={[
            styles.actionButton,
            {
              backgroundColor: theme.backgroundDefault,
              borderColor: theme.cardBorder,
            },
          ]}
        >
          <Feather name="download" size={20} color={theme.primary} />
          <ThemedText type="body" style={{ color: theme.primary }}>
            تحميل الإيصال
          </ThemedText>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    alignItems: "center",
    marginBottom: Spacing["3xl"],
  },
  iconContainer: {
    width: 80,
    height: 80,
    borderRadius: BorderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.lg,
  },
  amount: {
    marginBottom: Spacing.sm,
  },
  exchangeInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  detailsCard: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.xl,
    marginBottom: Spacing.xl,
  },
  detailsTitle: {
    marginBottom: Spacing.lg,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: Spacing.md,
  },
  detailValue: {
    fontWeight: "500",
    textAlign: "left",
    flex: 1,
    marginLeft: Spacing.md,
  },
  actionsRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
});
