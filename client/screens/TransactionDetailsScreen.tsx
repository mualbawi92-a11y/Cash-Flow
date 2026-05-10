import React, { useState, useCallback, useEffect } from "react";
import { View, StyleSheet, ScrollView, Pressable, Modal, Share, Alert, ActivityIndicator } from "react-native";
import * as Clipboard from "expo-clipboard";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { StatusBadge } from "@/components/StatusBadge";
import { Transaction, JournalLine, formatCurrency, getTransactionTypeName, getTransactionStatusName } from "@/types/transaction";
import { deleteTransaction, reverseCommission, cancelTransaction, saveTransaction, generateId, recalculateAllBalances, getCommissions, updateCommission, getSettings } from "@/lib/storage";
import { getApiUrl } from "@/lib/query-client";
import NetworkTransferReceipt, { NetworkReceiptData } from "@/components/NetworkTransferReceipt";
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
  icon?: React.ComponentProps<typeof Feather>["name"];
}

function DetailRow({ label, value, valueColor, icon }: DetailRowProps) {
  const { theme } = useTheme();
  return (
    <View style={detailStyles.row}>
      <View style={detailStyles.labelContainer}>
        {icon ? <Feather name={icon} size={14} color={theme.textSecondary} style={{ marginLeft: 4 }} /> : null}
        <ThemedText type="small" style={{ color: theme.textSecondary }}>{label}</ThemedText>
      </View>
      <ThemedText type="body" style={[detailStyles.value, valueColor ? { color: valueColor } : null]} numberOfLines={2}>
        {value}
      </ThemedText>
    </View>
  );
}

function SectionTitle({ title, icon }: { title: string; icon?: React.ComponentProps<typeof Feather>["name"] }) {
  const { theme } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.md, paddingBottom: Spacing.sm, borderBottomWidth: 1, borderBottomColor: theme.border }}>
      {icon ? <Feather name={icon} size={16} color={theme.primary} /> : null}
      <ThemedText type="h4" style={{ color: theme.primary }}>{title}</ThemedText>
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
  const [sharing, setSharing] = useState(false);

  const formattedDate = new Date(transaction.createdAt).toLocaleDateString("ar-IQ", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  const formattedDueDate = transaction.dueDate
    ? new Date(transaction.dueDate).toLocaleDateString("ar-IQ", { year: "numeric", month: "long", day: "numeric" })
    : null;

  const getIcon = (): React.ComponentProps<typeof Feather>["name"] => {
    switch (transaction.type) {
      case "transfer": return "arrow-down-left";
      case "outgoing_transfer": return "arrow-up-right";
      case "bank_deposit": return "credit-card";
      case "journal_entry": return "repeat";
      case "accounting_entry": return "layers";
      case "exchange": return "refresh-cw";
      case "receipt": return "arrow-down-left";
      case "payment": return "arrow-up-right";
      default: return "file";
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
    setSharing(true);
    try {
      const lines: string[] = [
        `══ ${getTransactionTypeName(transaction.type)} ══`,
        `رقم المعاملة: ${transaction.id}`,
        `الحالة: ${getTransactionStatusName(transaction.status)}`,
        `التاريخ: ${formattedDate}`,
        `المبلغ: ${formatCurrency(transaction.amount, transaction.currency)}`,
      ];
      if (transaction.senderName) lines.push(`المرسل: ${transaction.senderName}`);
      if (transaction.beneficiaryName) lines.push(`المستفيد: ${transaction.beneficiaryName}`);
      if (transaction.receivingCity) lines.push(`مدينة الاستلام: ${transaction.receivingCity}`);
      if (transaction.bankName) lines.push(`البنك: ${transaction.bankName}`);
      if (transaction.accountName) lines.push(`الحساب المدين: ${transaction.accountName}`);
      if (transaction.toAccountName) lines.push(`الحساب الدائن: ${transaction.toAccountName}`);
      if (transaction.commissionAmount) lines.push(`العمولة: ${formatCurrency(transaction.commissionAmount, transaction.currency)}`);
      if (transaction.notes) lines.push(`ملاحظات: ${transaction.notes}`);
      if (formattedDueDate) lines.push(`تاريخ الاستحقاق: ${formattedDueDate}`);
      await Share.share({ message: lines.join("\n") });
    } catch {}
    setSharing(false);
  };

  const [printLoading, setPrintLoading] = useState(false);
  const [networkReceiptData, setNetworkReceiptData] = useState<NetworkReceiptData | null>(null);
  const isNetworkTransfer = transaction.type === "network_outgoing" || transaction.type === "network_incoming";

  // تحميل OTP ورقم الحوالة الحي عند فتح الشاشة
  const [liveOtp, setLiveOtp] = useState<string>(transaction.transferOtp || "");
  const [liveTransferNumber, setLiveTransferNumber] = useState<string>(transaction.transferNumber || "");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpCopied, setOtpCopied] = useState(false);

  useEffect(() => {
    if (!isNetworkTransfer || !transaction.transferId) return;
    // دائماً اجلب من السيرفر — أدق وأضمن من القيم المحفوظة محلياً
    const url = new URL(`/api/network/transfers/${transaction.transferId}`, getApiUrl());
    setOtpLoading(true);
    fetch(url.toString())
      .then(r => r.ok ? r.json() : null)
      .then(data => {
        if (data?.otp) setLiveOtp(data.otp);
        else if (transaction.transferOtp) setLiveOtp(transaction.transferOtp);
        if (data?.transferNumber) setLiveTransferNumber(data.transferNumber);
        else if (transaction.transferNumber) setLiveTransferNumber(transaction.transferNumber);
      })
      .catch(() => {
        if (transaction.transferOtp) setLiveOtp(transaction.transferOtp);
        if (transaction.transferNumber) setLiveTransferNumber(transaction.transferNumber);
      })
      .finally(() => setOtpLoading(false));
  }, []);

  const handleCopyOtp = useCallback(async () => {
    if (!liveOtp) return;
    await Clipboard.setStringAsync(liveOtp);
    setOtpCopied(true);
    setTimeout(() => setOtpCopied(false), 2000);
  }, [liveOtp]);

  const handlePrintReceipt = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setPrintLoading(true);
    try {
      const settings = await getSettings();
      const officeName = settings?.company?.name || "مكتبي";
      setNetworkReceiptData({
        transferId: transaction.transferId || transaction.id,
        transferNumber: liveTransferNumber || transaction.id,
        otp: liveOtp || undefined,
        senderName: transaction.senderName || "—",
        beneficiaryName: transaction.beneficiaryName || "—",
        beneficiaryPhone: (transaction as any).beneficiaryPhone || undefined,
        amount: transaction.amount,
        currency: transaction.currency,
        agentName: transaction.toAccountName || transaction.accountName || "—",
        receivingCity: transaction.receivingCity || undefined,
        fromOfficeName: officeName,
        debitAccountName: transaction.accountName || "—",
        createdAt: transaction.createdAt,
      });
    } catch {}
    setPrintLoading(false);
  }, [liveOtp, liveTransferNumber, transaction]);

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
    } else if (transaction.type === "receipt" || transaction.type === "payment") {
      navigation.navigate("NewCashTransaction", { transaction, type: transaction.type });
    } else if (transaction.type === "accounting_entry") {
      navigation.navigate("NewAccountingEntry", { transaction });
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
    if (transaction.commissionAmount && transaction.commissionAmount > 0) {
      await reverseCommission(transaction.id);
    }
    if (transaction.type !== "accounting_entry") {
      await saveTransaction(reverseEntry);
    }
    await cancelTransaction(transaction.id);
    await recalculateAllBalances();
    setLoading(false);
    navigation.goBack();
  };

  const performDelete = async () => {
    setShowDeleteModal(false);
    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    if (transaction.status !== "cancelled") {
      await reverseCommission(transaction.id);
    }
    const isClosingEntry = transaction.notes?.includes("إقفال المصاريف والأرباح") && transaction.type === "accounting_entry";
    if (isClosingEntry && transaction.currency) {
      const allCommissions = await getCommissions();
      const closedForCurrency = allCommissions.filter(
        c => (c.status as string) === "closed" && (c.currency || "USD") === transaction.currency
      );
      for (const c of closedForCurrency) {
        await updateCommission(c.id, { status: "completed" });
      }
    }
    await deleteTransaction(transaction.id);
    await recalculateAllBalances();
    setLoading(false);
    navigation.goBack();
  };

  const isCancelled = transaction.status === "cancelled";
  const typeName = getTransactionTypeName(transaction.type);
  const iconColor = getColor();

  const renderContextualFields = () => {
    const fields: React.ReactNode[] = [];
    const t = transaction;

    switch (t.type) {
      case "transfer":
      case "outgoing_transfer":
        if (t.senderName) fields.push(<DetailRow key="sender" label="اسم المرسل" value={t.senderName} icon="user" />);
        if (t.beneficiaryName) fields.push(<DetailRow key="beneficiary" label="اسم المستفيد" value={t.beneficiaryName} icon="user-check" />);
        if (t.receivingCity) fields.push(<DetailRow key="city" label="مدينة الاستلام" value={t.receivingCity} icon="map-pin" />);
        if (t.accountName) fields.push(<DetailRow key="debit" label="الحساب المدين" value={t.accountName} valueColor={theme.error} icon="arrow-up-right" />);
        if (t.toAccountName) fields.push(<DetailRow key="credit" label="الحساب الدائن" value={t.toAccountName} valueColor={theme.success} icon="arrow-down-left" />);
        break;

      case "bank_deposit":
        if (t.senderName) fields.push(<DetailRow key="sender" label="اسم المرسل" value={t.senderName} icon="user" />);
        if (t.beneficiaryName) fields.push(<DetailRow key="beneficiary" label="اسم المستفيد" value={t.beneficiaryName} icon="user-check" />);
        if (t.bankName) fields.push(<DetailRow key="bank" label="البنك" value={t.bankName} icon="credit-card" />);
        if (t.accountName) fields.push(<DetailRow key="debit" label="الحساب المدين" value={t.accountName} valueColor={theme.error} icon="arrow-up-right" />);
        if (t.toAccountName) fields.push(<DetailRow key="credit" label="الحساب الدائن" value={t.toAccountName} valueColor={theme.success} icon="arrow-down-left" />);
        break;

      case "receipt":
        if (t.accountName) fields.push(<DetailRow key="from" label="من حساب" value={t.accountName} icon="user" />);
        if (t.toAccountName) fields.push(<DetailRow key="to" label="إلى" value={t.toAccountName} icon="inbox" />);
        break;

      case "payment":
        if (t.accountName) fields.push(<DetailRow key="from" label="من" value={t.accountName} icon="inbox" />);
        if (t.toAccountName) fields.push(<DetailRow key="to" label="إلى حساب" value={t.toAccountName} icon="user" />);
        break;

      case "journal_entry":
        if (t.accountName) fields.push(<DetailRow key="debit" label="الحساب المدين" value={t.accountName} valueColor={theme.error} icon="arrow-up-right" />);
        if (t.toAccountName) fields.push(<DetailRow key="credit" label="الحساب الدائن" value={t.toAccountName} valueColor={theme.success} icon="arrow-down-left" />);
        break;

      case "exchange":
      case "currency_exchange" as any:
        if (t.accountName) fields.push(<DetailRow key="account" label="الحساب" value={t.accountName} icon="user" />);
        if (t.toCurrency) fields.push(<DetailRow key="toCurrency" label="العملة المقابلة" value={t.toCurrency} icon="refresh-cw" />);
        if (t.toAmount) fields.push(<DetailRow key="toAmount" label="المبلغ المقابل" value={formatCurrency(t.toAmount, t.toCurrency || "")} />);
        if (t.exchangeRate) fields.push(<DetailRow key="rate" label="سعر الصرف" value={t.exchangeRate.toLocaleString("en")} icon="trending-up" />);
        break;

      case "network_outgoing":
        if (t.senderName) fields.push(<DetailRow key="sender" label="اسم المرسل" value={t.senderName} icon="user" />);
        if (t.beneficiaryName) fields.push(<DetailRow key="beneficiary" label="اسم المستفيد" value={t.beneficiaryName} icon="user-check" />);
        if (t.receivingCity) fields.push(<DetailRow key="city" label="مدينة الاستلام" value={t.receivingCity} icon="map-pin" />);
        if (t.toAccountName) fields.push(<DetailRow key="agent" label="الوكيل المستلم" value={t.toAccountName} icon="users" />);
        break;

      case "network_incoming":
        if (t.senderName) fields.push(<DetailRow key="sender" label="اسم المرسل" value={t.senderName} icon="user" />);
        if (t.beneficiaryName) fields.push(<DetailRow key="beneficiary" label="اسم المستفيد" value={t.beneficiaryName} icon="user-check" />);
        if (t.receivingCity) fields.push(<DetailRow key="city" label="مدينة الاستلام" value={t.receivingCity} icon="map-pin" />);
        if (t.accountName) fields.push(<DetailRow key="fromOffice" label="المكتب المرسل" value={t.accountName} icon="send" />);
        break;

      case "accounting_entry":
        if (t.entryNumber) fields.push(<DetailRow key="entryNum" label="رقم القيد" value={`#${t.entryNumber}`} icon="hash" />);
        break;
    }
    return fields;
  };

  return (
    <GradientBackground>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingTop: Spacing.xl, paddingBottom: insets.bottom + Spacing.xl, paddingHorizontal: Spacing.lg }}
      >
        <View>
          <View style={[styles.shareCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
            {/* رأس البطاقة */}
            <View style={[styles.shareHeader, { backgroundColor: iconColor + "12", borderBottomColor: theme.border }]}>
              <View style={[styles.iconBadge, { backgroundColor: iconColor + "20" }]}>
                <Feather name={getIcon()} size={28} color={iconColor} />
              </View>
              <View style={{ flex: 1 }}>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{typeName}</ThemedText>
                <ThemedText type="h2" style={[{ color: iconColor }, isCancelled && { textDecorationLine: "line-through", opacity: 0.6 }]}>
                  {formatCurrency(transaction.amount, transaction.currency)}
                </ThemedText>
              </View>
              <StatusBadge status={transaction.status} />
            </View>

            {/* معلومات أساسية */}
            <View style={styles.basicInfo}>
              <View style={[styles.infoChip, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="hash" size={13} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary, fontFamily: "monospace" }} numberOfLines={1}>
                  {/* لحوالات الشبكة: رقم الحوالة الحي أو معرف المعاملة */}
                  {isNetworkTransfer && liveTransferNumber
                    ? liveTransferNumber
                    : transaction.id}
                </ThemedText>
              </View>
              <View style={[styles.infoChip, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="calendar" size={13} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{formattedDate}</ThemedText>
              </View>
            </View>

            {/* الحقول حسب نوع المعاملة */}
            <View style={styles.fieldsSection}>
              <SectionTitle title="تفاصيل المعاملة" icon="info" />
              {renderContextualFields()}

              {transaction.commissionType && transaction.commissionAmount ? (
                <DetailRow
                  label={transaction.commissionType === "earned" ? "عمولة محصلة" : "عمولة علينا"}
                  value={formatCurrency(transaction.commissionAmount, transaction.currency)}
                  valueColor={transaction.commissionType === "earned" ? theme.success : theme.error}
                  icon="percent"
                />
              ) : null}

              {/* حقل OTP قابل للنسخ — لحوالات الشبكة فقط */}
              {isNetworkTransfer ? (
                <View style={[styles.otpRow, { backgroundColor: "#6366F108", borderColor: "#6366F130" }]}>
                  <View style={[styles.otpIconBadge, { backgroundColor: "#6366F120" }]}>
                    <Feather name="key" size={18} color="#6366F1" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 2 }}>رمز التسليم (OTP)</ThemedText>
                    {otpLoading ? (
                      <ActivityIndicator size="small" color="#6366F1" />
                    ) : (
                      <ThemedText type="h3" style={{ color: "#6366F1", letterSpacing: 6, fontFamily: "monospace" }}>
                        {liveOtp || "—"}
                      </ThemedText>
                    )}
                  </View>
                  {liveOtp ? (
                    <Pressable onPress={handleCopyOtp} style={[styles.copyBtn, { backgroundColor: otpCopied ? "#22C55E20" : "#6366F115", borderColor: otpCopied ? "#22C55E" : "#6366F150" }]}>
                      <Feather name={otpCopied ? "check" : "copy"} size={15} color={otpCopied ? "#22C55E" : "#6366F1"} />
                      <ThemedText type="small" style={{ color: otpCopied ? "#22C55E" : "#6366F1" }}>{otpCopied ? "تم" : "نسخ"}</ThemedText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              {!isNetworkTransfer && transaction.notes ? (
                <DetailRow label="ملاحظات" value={transaction.notes} icon="file-text" />
              ) : null}
            </View>

            {/* تنبيه تاريخ الاستحقاق */}
            {formattedDueDate ? (
              <View style={[styles.dueDateAlert, { backgroundColor: theme.warning + "15", borderColor: theme.warning + "50" }]}>
                <Feather name="bell" size={16} color={theme.warning} />
                <View style={{ flex: 1 }}>
                  <ThemedText type="small" style={{ color: theme.warning, fontWeight: "700" }}>تنبيه تاريخ الاستحقاق</ThemedText>
                  <ThemedText type="body" style={{ color: theme.warning }}>{formattedDueDate}</ThemedText>
                </View>
              </View>
            ) : null}
          </View>

          {/* بنود القيد المحاسبي */}
          {transaction.type === "accounting_entry" && transaction.journalLines ? (
            <View style={[styles.journalCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
              <SectionTitle title="بنود القيد" icon="layers" />
              <View style={[styles.journalTableHeader, { backgroundColor: theme.primary }]}>
                <ThemedText type="small" style={[styles.journalTh, { flex: 1 }]}>دائن</ThemedText>
                <ThemedText type="small" style={[styles.journalTh, { flex: 1 }]}>مدين</ThemedText>
                <ThemedText type="small" style={[styles.journalTh, { flex: 1.5 }]}>الحساب</ThemedText>
              </View>
              {transaction.journalLines.map((line: JournalLine, idx: number) => (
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
                  {formatCurrency(transaction.journalLines.reduce((s: number, l: JournalLine) => s + l.credit, 0), transaction.currency)}
                </ThemedText>
                <ThemedText type="h4" style={[styles.journalCell, { flex: 1, color: theme.error }]}>
                  {formatCurrency(transaction.journalLines.reduce((s: number, l: JournalLine) => s + l.debit, 0), transaction.currency)}
                </ThemedText>
                <ThemedText type="h4" style={[styles.journalCell, { flex: 1.5 }]}>الإجمالي</ThemedText>
              </View>
            </View>
          ) : null}
        </View>

        {/* أزرار الإجراءات */}
        {isNetworkTransfer ? (
          /* ترتيب أزرار حوالات الشبكة — كل زر بعرض كامل */
          <View>
            <Pressable
              onPress={handleShare}
              disabled={sharing}
              style={[styles.fullBtn, { backgroundColor: theme.primary + "15", borderColor: theme.primary, marginBottom: Spacing.md }]}
            >
              <Feather name="share-2" size={20} color={theme.primary} />
              <ThemedText type="body" style={{ color: theme.primary }}>{sharing ? "جاري..." : "مشاركة صورة"}</ThemedText>
            </Pressable>
            <Pressable
              onPress={handlePrintReceipt}
              disabled={printLoading}
              style={[styles.fullBtn, { backgroundColor: "#6366F115", borderColor: "#6366F150", opacity: printLoading ? 0.7 : 1, marginBottom: Spacing.md }]}
            >
              {printLoading
                ? <ActivityIndicator size="small" color="#6366F1" />
                : <Feather name="printer" size={20} color="#6366F1" />}
              <ThemedText type="body" style={{ color: "#6366F1" }}>
                {printLoading ? "جاري..." : "طباعة الوصل"}
              </ThemedText>
            </Pressable>
            {!isCancelled ? (
              <Pressable
                onPress={() => setShowCancelModal(true)}
                disabled={loading}
                style={[styles.fullBtn, { backgroundColor: theme.warning + "15", borderColor: theme.warning, marginBottom: Spacing.md }]}
                testID="button-cancel-transaction"
              >
                <Feather name="x-circle" size={20} color={theme.warning} />
                <ThemedText type="body" style={{ color: theme.warning }}>إلغاء المعاملة</ThemedText>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => setShowDeleteModal(true)}
              disabled={loading}
              style={[styles.fullBtn, { backgroundColor: theme.error + "15", borderColor: theme.error }]}
              testID="button-delete-transaction"
            >
              <Feather name="trash-2" size={20} color={theme.error} />
              <ThemedText type="body" style={{ color: theme.error }}>حذف نهائي</ThemedText>
            </Pressable>
          </View>
        ) : (
          /* ترتيب أزرار المعاملات العادية */
          <View>
            <View style={styles.actionsRow}>
              <Pressable
                onPress={handleShare}
                disabled={sharing}
                style={[styles.actionButton, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
              >
                <Feather name="share-2" size={20} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary }}>{sharing ? "جاري..." : "مشاركة صورة"}</ThemedText>
              </Pressable>
              {!isCancelled ? (
                <Pressable
                  onPress={handleEdit}
                  disabled={loading}
                  style={[styles.actionButton, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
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
          </View>
        )}
      </ScrollView>

      <Modal transparent animationType="fade" visible={showCancelModal}>
        <Pressable style={styles.modalOverlay} onPress={() => setShowCancelModal(false)}>
          <View style={[styles.modalContent, { backgroundColor: theme.backgroundDefault }]}>
            <View style={[styles.modalIconContainer, { backgroundColor: theme.warning + "15" }]}>
              <Feather name="x-circle" size={32} color={theme.warning} />
            </View>
            <ThemedText type="h3" style={styles.modalTitle}>إلغاء المعاملة</ThemedText>
            <ThemedText type="body" style={[styles.modalMessage, { color: theme.textSecondary }]}>
              هل أنت متأكد من إلغاء هذه المعاملة؟{"\n"}سيتم إنشاء قيد عكسي وستبقى المعاملة الأصلية بحالة "ملغية".
            </ThemedText>
            <View style={styles.modalButtons}>
              <Pressable onPress={() => setShowCancelModal(false)} style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText type="body" style={{ color: theme.text }}>لا</ThemedText>
              </Pressable>
              <Pressable onPress={performCancel} style={[styles.modalButton, { backgroundColor: theme.warning }]} testID="button-confirm-cancel">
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
              <Pressable onPress={() => setShowDeleteModal(false)} style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText type="body" style={{ color: theme.text }}>لا</ThemedText>
              </Pressable>
              <Pressable onPress={performDelete} style={[styles.modalButton, { backgroundColor: theme.error }]} testID="button-confirm-delete">
                <ThemedText type="body" style={{ color: "#FFFFFF" }}>نعم، حذف</ThemedText>
              </Pressable>
            </View>
          </View>
        </Pressable>
      </Modal>
      <NetworkTransferReceipt
        visible={networkReceiptData !== null}
        data={networkReceiptData}
        onClose={() => setNetworkReceiptData(null)}
      />
    </GradientBackground>
  );
}

const detailStyles = StyleSheet.create({
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", paddingVertical: Spacing.sm },
  labelContainer: { flexDirection: "row", alignItems: "center", gap: 4, flex: 1 },
  value: { fontWeight: "600", textAlign: "left", flex: 1.2, marginLeft: Spacing.md },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  shareCard: { borderRadius: BorderRadius.xl, borderWidth: 1, marginBottom: Spacing.lg, overflow: "hidden" },
  shareHeader: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg, borderBottomWidth: 1 },
  iconBadge: { width: 56, height: 56, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center" },
  basicInfo: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md },
  infoChip: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.md },
  fieldsSection: { paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  dueDateAlert: { flexDirection: "row", alignItems: "center", gap: Spacing.md, margin: Spacing.lg, marginTop: 0, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1 },
  journalCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.lg },
  journalTableHeader: { flexDirection: "row", borderRadius: BorderRadius.md, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm },
  journalTh: { color: "#FFFFFF", fontWeight: "600", fontSize: 12, textAlign: "center" },
  journalRow: { flexDirection: "row", borderWidth: 1, borderTopWidth: 0, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.sm, alignItems: "center" },
  journalCell: { fontSize: 12, textAlign: "center" },
  actionsRow: { flexDirection: "row", gap: Spacing.md, marginBottom: Spacing.md },
  actionButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  cancelButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md, marginTop: Spacing.xs },
  deleteButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginTop: Spacing.xs },
  fullBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  otpRow: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginTop: Spacing.sm, marginBottom: Spacing.xs },
  otpIconBadge: { width: 40, height: 40, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center" },
  copyBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1 },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  modalContent: { width: "100%", borderRadius: BorderRadius.xl, padding: Spacing.xl, alignItems: "center" },
  modalIconContainer: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg },
  modalTitle: { marginBottom: Spacing.md, textAlign: "center" },
  modalMessage: { textAlign: "center", marginBottom: Spacing.xl, lineHeight: 22 },
  modalButtons: { flexDirection: "row", gap: Spacing.md, width: "100%" },
  modalButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center" },
});
