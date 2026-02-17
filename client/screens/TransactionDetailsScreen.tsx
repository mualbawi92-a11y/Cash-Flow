import React, { useState } from "react";
import { View, StyleSheet, ScrollView, Share, Pressable, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { StatusBadge } from "@/components/StatusBadge";
import { Transaction, JournalLine, formatCurrency, getTransactionTypeName, getTransactionStatusName } from "@/types/transaction";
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
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("en-GB", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

  const getIcon = () => {
    switch (transaction.type) {
      case "transfer": return "arrow-down-left" as const;
      case "outgoing_transfer": return "arrow-up-right" as const;
      case "bank_deposit": return "credit-card" as const;
      case "journal_entry": return "repeat" as const;
      case "accounting_entry": return "layers" as const;
      case "exchange": return "refresh-cw" as const;
      case "receipt": return "arrow-down-left" as const;
      case "payment": return "arrow-up-right" as const;
      default: return "file" as const;
    }
  };

  const getColor = () => {
    switch (transaction.type) {
      case "transfer":
      case "receipt":
        return theme.success;
      case "outgoing_transfer":
      case "payment":
        return theme.error;
      case "exchange":
        return theme.warning;
      default:
        return theme.primary;
    }
  };

  const handleShare = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await Share.share({
        message: `${getTransactionTypeName(transaction.type)}: ${formatCurrency(transaction.amount, transaction.currency)}\nالتاريخ: ${formattedDate}${transaction.notes ? `\nملاحظات: ${transaction.notes}` : ""}`,
      });
    } catch {}
  };

  const handleEdit = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (transaction.type === "transfer" || transaction.type === "outgoing_transfer") {
      navigation.navigate("NewTransfer", { transaction });
    } else if (transaction.type === "bank_deposit") {
      navigation.navigate("NewBankDeposit", { transaction });
    } else if (transaction.type === "journal_entry") {
      navigation.navigate("NewJournalEntry", { transaction });
    } else if (transaction.type === "exchange" || transaction.type === "currency_exchange") {
      navigation.navigate("CurrencyExchange", { transaction });
    }
  };

  const performCancel = async () => {
    setShowCancelModal(false);
    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);

    const txCurrency = transaction.currency || "USD";
    const typeName = getTransactionTypeName(transaction.type);
    const originalNotes = transaction.notes || transaction.recipient || transaction.bankName || typeName;

    const reverseEntry: Transaction = {
      id: generateId(),
      type: transaction.type,
      amount: transaction.amount,
      currency: txCurrency,
      accountId: transaction.toAccountId,
      toAccountId: transaction.accountId,
      accountName: transaction.toAccountName,
      toAccountName: transaction.accountName,
      recipient: transaction.recipient,
      senderName: transaction.senderName,
      beneficiaryName: transaction.beneficiaryName,
      bankName: transaction.bankName,
      receivingCity: transaction.receivingCity,
      notes: `إلغاء: ${originalNotes}`,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    if (transaction.type === "accounting_entry" && transaction.journalLines) {
      for (const line of transaction.journalLines) {
        const reverseAmount = line.debit - line.credit;
        if (reverseAmount !== 0) {
          await updateAccountCurrencyBalance(line.accountId, txCurrency, reverseAmount);
        }
      }
    } else {
      if (transaction.accountId) {
        await updateAccountCurrencyBalance(transaction.accountId, txCurrency, transaction.amount);
      }
      if (transaction.toAccountId) {
        await updateAccountCurrencyBalance(transaction.toAccountId, txCurrency, -transaction.amount);
      }
    }

    if (transaction.commissionAmount && transaction.commissionAmount > 0) {
      await reverseCommission(transaction.id);
    }

    if (transaction.type !== "accounting_entry") {
      await saveTransaction(reverseEntry);
    }
    await cancelTransaction(transaction.id);

    setLoading(false);
    navigation.goBack();
  };

  const performDelete = async () => {
    setShowDeleteModal(false);
    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

    if (transaction.status !== "cancelled") {
      const txCurrency = transaction.currency || "USD";
      if (transaction.type === "accounting_entry" && transaction.journalLines) {
        for (const line of transaction.journalLines) {
          const reverseAmount = line.debit - line.credit;
          if (reverseAmount !== 0) {
            await updateAccountCurrencyBalance(line.accountId, txCurrency, reverseAmount);
          }
        }
      } else {
        if (transaction.accountId) {
          await updateAccountCurrencyBalance(transaction.accountId, txCurrency, transaction.amount);
        }
        if (transaction.toAccountId) {
          await updateAccountCurrencyBalance(transaction.toAccountId, txCurrency, -transaction.amount);
        }
      }
      await reverseCommission(transaction.id);
    }

    await deleteTransaction(transaction.id);

    setLoading(false);
    navigation.goBack();
  };

  const isCancelled = transaction.status === "cancelled";
  const typeName = getTransactionTypeName(transaction.type);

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

        <DetailRow label="نوع المعاملة" value={typeName} />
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

        {transaction.entryNumber ? (
          <DetailRow label="رقم القيد" value={`#${transaction.entryNumber}`} />
        ) : null}

        {transaction.notes ? (
          <DetailRow label="ملاحظات" value={transaction.notes} />
        ) : null}
      </View>

      {transaction.type === "accounting_entry" && transaction.journalLines ? (
        <View style={[styles.detailsCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
          <ThemedText type="h4" style={styles.detailsTitle}>بنود القيد</ThemedText>
          <View style={[styles.journalTableHeader, { backgroundColor: theme.primary }]}>
            <ThemedText type="small" style={[styles.journalTh, { flex: 1 }]}>دائن</ThemedText>
            <ThemedText type="small" style={[styles.journalTh, { flex: 1 }]}>مدين</ThemedText>
            <ThemedText type="small" style={[styles.journalTh, { flex: 1.5 }]}>الحساب</ThemedText>
          </View>
          {transaction.journalLines.map((line, idx) => (
            <View key={idx} style={[styles.journalRow, { borderColor: theme.border, backgroundColor: idx % 2 === 0 ? theme.backgroundDefault : theme.backgroundSecondary }]}>
              <ThemedText type="small" style={[styles.journalCell, { flex: 1, color: line.credit > 0 ? theme.success : theme.textSecondary }]}>
                {line.credit > 0 ? formatCurrency(line.credit, transaction.currency) : "-"}
              </ThemedText>
              <ThemedText type="small" style={[styles.journalCell, { flex: 1, color: line.debit > 0 ? theme.error : theme.textSecondary }]}>
                {line.debit > 0 ? formatCurrency(line.debit, transaction.currency) : "-"}
              </ThemedText>
              <ThemedText type="small" style={[styles.journalCell, { flex: 1.5 }]}>{line.accountName}</ThemedText>
            </View>
          ))}
          <View style={[styles.journalRow, { borderColor: theme.primary, backgroundColor: theme.primary + "10" }]}>
            <ThemedText type="h4" style={[styles.journalCell, { flex: 1, color: theme.success }]}>
              {formatCurrency(transaction.journalLines.reduce((s, l) => s + l.credit, 0), transaction.currency)}
            </ThemedText>
            <ThemedText type="h4" style={[styles.journalCell, { flex: 1, color: theme.error }]}>
              {formatCurrency(transaction.journalLines.reduce((s, l) => s + l.debit, 0), transaction.currency)}
            </ThemedText>
            <ThemedText type="h4" style={[styles.journalCell, { flex: 1.5 }]}>الإجمالي</ThemedText>
          </View>
        </View>
      ) : null}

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
          onPress={() => setShowCancelModal(true)}
          disabled={loading}
          style={[styles.cancelButton, { backgroundColor: theme.warning + "15", borderColor: theme.warning }]}
          testID="button-cancel-transaction"
        >
          <Feather name="x-circle" size={20} color={theme.warning} />
          <ThemedText type="body" style={{ color: theme.warning }}>إلغاء المعاملة</ThemedText>
        </Pressable>
      ) : null}

      <Pressable
        onPress={() => setShowDeleteModal(true)}
        disabled={loading}
        style={[styles.deleteButton, { backgroundColor: theme.error + "15", borderColor: theme.error }]}
        testID="button-delete-transaction"
      >
        <Feather name="trash-2" size={20} color={theme.error} />
        <ThemedText type="body" style={{ color: theme.error }}>حذف نهائي</ThemedText>
      </Pressable>
    </ScrollView>

    <Modal transparent animationType="fade" visible={showCancelModal}>
      <Pressable style={styles.modalOverlay} onPress={() => setShowCancelModal(false)}>
        <View style={[styles.modalContent, { backgroundColor: theme.backgroundDefault }]}>
          <View style={[styles.modalIconContainer, { backgroundColor: theme.warning + "15" }]}>
            <Feather name="x-circle" size={32} color={theme.warning} />
          </View>
          <ThemedText type="h3" style={styles.modalTitle}>إلغاء المعاملة</ThemedText>
          <ThemedText type="body" style={[styles.modalMessage, { color: theme.textSecondary }]}>
            هل أنت متأكد من إلغاء هذه المعاملة؟{"\n"}سيتم إنشاء قيد عكسي بعنوان "إلغاء {typeName}" والمعاملة الأصلية ستبقى موجودة بحالة "ملغية".
          </ThemedText>
          <View style={styles.modalButtons}>
            <Pressable
              onPress={() => setShowCancelModal(false)}
              style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}
            >
              <ThemedText type="body" style={{ color: theme.text }}>لا</ThemedText>
            </Pressable>
            <Pressable
              onPress={performCancel}
              style={[styles.modalButton, { backgroundColor: theme.warning }]}
              testID="button-confirm-cancel"
            >
              <ThemedText type="body" style={{ color: "#FFFFFF" }}>نعم، إلغاء</ThemedText>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>

    <Modal transparent animationType="fade" visible={showDeleteModal}>
      <Pressable style={styles.modalOverlay} onPress={() => setShowDeleteModal(false)}>
        <View style={[styles.modalContent, { backgroundColor: theme.backgroundDefault }]}>
          <View style={[styles.modalIconContainer, { backgroundColor: theme.error + "15" }]}>
            <Feather name="trash-2" size={32} color={theme.error} />
          </View>
          <ThemedText type="h3" style={styles.modalTitle}>حذف المعاملة</ThemedText>
          <ThemedText type="body" style={[styles.modalMessage, { color: theme.textSecondary }]}>
            هل أنت متأكد من حذف هذه المعاملة نهائياً؟{"\n"}لا يمكن التراجع عن هذا الإجراء.
          </ThemedText>
          <View style={styles.modalButtons}>
            <Pressable
              onPress={() => setShowDeleteModal(false)}
              style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}
            >
              <ThemedText type="body" style={{ color: theme.text }}>لا</ThemedText>
            </Pressable>
            <Pressable
              onPress={performDelete}
              style={[styles.modalButton, { backgroundColor: theme.error }]}
              testID="button-confirm-delete"
            >
              <ThemedText type="body" style={{ color: "#FFFFFF" }}>نعم، حذف</ThemedText>
            </Pressable>
          </View>
        </View>
      </Pressable>
    </Modal>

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
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  modalContent: { width: "100%", borderRadius: BorderRadius.xl, padding: Spacing.xl, alignItems: "center" },
  modalIconContainer: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg },
  modalTitle: { marginBottom: Spacing.md, textAlign: "center" },
  modalMessage: { textAlign: "center", marginBottom: Spacing.xl, lineHeight: 22 },
  modalButtons: { flexDirection: "row", gap: Spacing.md, width: "100%" },
  modalButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center" },
  journalTableHeader: { flexDirection: "row", borderRadius: BorderRadius.md, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm },
  journalTh: { color: "#FFFFFF", fontWeight: "600", fontSize: 12, textAlign: "center" },
  journalRow: { flexDirection: "row", borderWidth: 1, borderTopWidth: 0, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm, alignItems: "center" },
  journalCell: { fontSize: 12, textAlign: "center" },
});
