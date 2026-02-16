import React, { useState } from "react";
import { View, StyleSheet, ScrollView, Share, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { StatusBadge } from "@/components/StatusBadge";
import { Transaction, formatCurrency, getTransactionTypeName, getTransactionStatusName } from "@/types/transaction";
import { deleteTransaction, updateAccountCurrencyBalance, reverseCommission, cancelTransaction, saveTransaction, generateId } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type TransactionDetailsRouteProp = RouteProp<RootStackParamList, "TransactionDetails">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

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
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<TransactionDetailsRouteProp>();
  const { transaction } = route.params;
  const [loading, setLoading] = useState(false);

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("en-GB", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const getIcon = () => {
    switch (transaction.type) {
      case "transfer": return "arrow-down-left";
      case "outgoing_transfer": return "arrow-up-right";
      case "bank_deposit": return "credit-card";
      case "journal_entry": return "book";
      case "currency_exchange": return "repeat";
      default: return "file-text";
    }
  };

  const getColor = () => {
    switch (transaction.type) {
      case "transfer": return theme.success;
      case "outgoing_transfer": return theme.error;
      case "bank_deposit": return theme.primary;
      case "journal_entry": return theme.warning;
      case "currency_exchange": return "#9C27B0";
      default: return theme.textSecondary;
    }
  };

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const message = `${getTransactionTypeName(transaction.type)} بمبلغ ${formatCurrency(transaction.amount, transaction.currency)}`;

    await Share.share({
      message: `${message}\nالتاريخ: ${formattedDate}\nرقم المعاملة: ${transaction.id}`,
    });
  };

  const handleEdit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    if (transaction.type === "transfer" || transaction.type === "outgoing_transfer") {
      navigation.navigate("NewTransfer", { transaction });
    } else if (transaction.type === "bank_deposit") {
      navigation.navigate("NewBankDeposit", { transaction });
    } else if (transaction.type === "journal_entry") {
      navigation.navigate("NewJournalEntry", { transaction });
    } else if (transaction.type === "currency_exchange") {
      navigation.navigate("CurrencyExchange", { transaction });
    }
  };

  const handleCancel = () => {
    const isJournalEntry = transaction.type === "journal_entry";
    const alertMessage = isJournalEntry
      ? "هل أنت متأكد من إلغاء هذا القيد؟ سيتم إنشاء قيد عكسي بعنوان 'إلغاء'."
      : "هل أنت متأكد من إلغاء هذه المعاملة؟ سيتم عكس جميع الأرصدة.";

    Alert.alert(
      "إلغاء المعاملة",
      alertMessage,
      [
        { text: "لا", style: "cancel" },
        {
          text: "نعم، إلغاء",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

            if (isJournalEntry) {
              const reverseEntry: Transaction = {
                id: generateId(),
                type: "journal_entry",
                amount: transaction.amount,
                currency: transaction.currency || "IQD",
                accountId: transaction.toAccountId,
                toAccountId: transaction.accountId,
                accountName: transaction.toAccountName,
                toAccountName: transaction.accountName,
                notes: `إلغاء: ${transaction.notes || "قيد مزدوج"}`,
                status: "completed",
                createdAt: new Date().toISOString(),
              };

              const txCurrency = transaction.currency || "IQD";
              if (transaction.accountId) {
                await updateAccountCurrencyBalance(transaction.accountId, txCurrency, transaction.amount);
              }
              if (transaction.toAccountId) {
                await updateAccountCurrencyBalance(transaction.toAccountId, txCurrency, -transaction.amount);
              }

              await saveTransaction(reverseEntry);
              await cancelTransaction(transaction.id);
            } else {
              const txCurrency = transaction.currency || "USD";
              if (transaction.accountId) {
                await updateAccountCurrencyBalance(transaction.accountId, txCurrency, transaction.amount);
              }
              if (transaction.toAccountId) {
                await updateAccountCurrencyBalance(transaction.toAccountId, txCurrency, -transaction.amount);
              }

              await reverseCommission(transaction.id);
              await cancelTransaction(transaction.id);
            }

            setLoading(false);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const handleDelete = () => {
    Alert.alert(
      "حذف المعاملة",
      "هل أنت متأكد من حذف هذه المعاملة نهائياً؟ لا يمكن التراجع عن هذا الإجراء.",
      [
        { text: "لا", style: "cancel" },
        {
          text: "نعم، حذف",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

            if (transaction.status !== "cancelled") {
              const txCurrency = transaction.currency || "USD";
              if (transaction.accountId) {
                await updateAccountCurrencyBalance(transaction.accountId, txCurrency, transaction.amount);
              }
              if (transaction.toAccountId) {
                await updateAccountCurrencyBalance(transaction.toAccountId, txCurrency, -transaction.amount);
              }
              await reverseCommission(transaction.id);
            }

            await deleteTransaction(transaction.id);

            setLoading(false);
            navigation.goBack();
          },
        },
      ]
    );
  };

  const isCancelled = transaction.status === "cancelled";

  return (
    <GradientBackground>
    <ScrollView
      style={styles.container}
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
            { backgroundColor: getColor() + "15" },
          ]}
        >
          <Feather name={getIcon()} size={32} color={getColor()} />
        </View>

        <ThemedText type="h1" style={[styles.amount, isCancelled && styles.cancelledText]}>
          {formatCurrency(transaction.amount, transaction.currency)}
        </ThemedText>

        <StatusBadge status={transaction.status} />
      </View>

      <View
        style={[
          styles.detailsCard,
          { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder },
        ]}
      >
        <ThemedText type="h4" style={styles.detailsTitle}>
          تفاصيل المعاملة
        </ThemedText>

        <DetailRow label="نوع المعاملة" value={getTransactionTypeName(transaction.type)} />
        <DetailRow label="الحالة" value={getTransactionStatusName(transaction.status)} />
        <DetailRow label="رقم المعاملة" value={transaction.id} />
        <DetailRow label="التاريخ" value={formattedDate} />

        {transaction.accountName ? (
          <DetailRow label="الحساب المدين" value={transaction.accountName} valueColor={theme.error} />
        ) : null}

        {transaction.toAccountName ? (
          <DetailRow label="الحساب الدائن" value={transaction.toAccountName} valueColor={theme.success} />
        ) : null}

        {transaction.bankName ? (
          <DetailRow label="البنك" value={transaction.bankName} />
        ) : null}

        {transaction.commissionType && transaction.commissionAmount ? (
          <DetailRow
            label={transaction.commissionType === "earned" ? "عمولة محصلة" : "عمولة علينا"}
            value={formatCurrency(transaction.commissionAmount, transaction.currency)}
            valueColor={transaction.commissionType === "earned" ? theme.success : theme.error}
          />
        ) : null}

        {transaction.notes ? (
          <DetailRow label="ملاحظات" value={transaction.notes} />
        ) : null}
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          onPress={handleShare}
          style={[styles.actionButton, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
        >
          <Feather name="share-2" size={20} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary }}>مشاركة</ThemedText>
        </Pressable>

        {!isCancelled ? (
          <Pressable
            onPress={handleEdit}
            disabled={loading}
            style={[styles.actionButton, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
          >
            <Feather name="edit-2" size={20} color={theme.primary} />
            <ThemedText type="small" style={{ color: theme.primary }}>تعديل</ThemedText>
          </Pressable>
        ) : null}
      </View>

      {!isCancelled ? (
        <Pressable
          onPress={handleCancel}
          disabled={loading}
          style={[styles.cancelButton, { backgroundColor: theme.warning + "15", borderColor: theme.warning }]}
        >
          <Feather name="x-circle" size={20} color={theme.warning} />
          <ThemedText type="body" style={{ color: theme.warning }}>إلغاء المعاملة</ThemedText>
        </Pressable>
      ) : null}

      <Pressable
        onPress={handleDelete}
        disabled={loading}
        style={[styles.deleteButton, { backgroundColor: theme.error + "15", borderColor: theme.error }]}
      >
        <Feather name="trash-2" size={20} color={theme.error} />
        <ThemedText type="body" style={{ color: theme.error }}>حذف نهائي</ThemedText>
      </Pressable>
    </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { alignItems: "center", marginBottom: Spacing["3xl"] },
  iconContainer: { width: 80, height: 80, borderRadius: BorderRadius.xl, alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg },
  amount: { marginBottom: Spacing.sm },
  cancelledText: { textDecorationLine: "line-through", opacity: 0.6 },
  detailsCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, marginBottom: Spacing.xl },
  detailsTitle: { marginBottom: Spacing.lg },
  detailRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: Spacing.md },
  detailValue: { fontWeight: "500", textAlign: "left", flex: 1, marginLeft: Spacing.md },
  actionsRow: { flexDirection: "row", gap: Spacing.md, marginBottom: Spacing.lg },
  actionButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  cancelButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  deleteButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
});
