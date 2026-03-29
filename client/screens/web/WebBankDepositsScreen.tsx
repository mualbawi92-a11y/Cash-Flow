import React, { useState, useCallback, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import {
  WebFormModal, FormRow, ToggleGroup, SaveButton, AccountPickerField, CurrencySelect,
} from "../../components/web/WebFormModal";
import {
  getTransactions, getAccounts, saveTransaction, generateId,
  createCommissionFromTransaction, updateAccountCurrencyBalance,
  getSystemAccount, recalculateAllBalances,
} from "../../lib/storage";
import { Transaction, Account, CommissionType, getCurrencySymbol, parseAmountInput, formatAmountInput } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const PAYMENT_MODES = [
  { key: "cash", label: "نقدي" },
  { key: "deferred", label: "آجل" },
];
const COMM_TYPES = [
  { key: "none", label: "بدون" },
  { key: "earned", label: "محصّلة" },
  { key: "paid", label: "علينا" },
];

export default function WebBankDepositsScreen({ onNavigate }: Props) {
  const [deposits, setDeposits] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [bankAccounts, setBankAccounts] = useState<Account[]>([]);

  const [payMode, setPayMode] = useState<"cash" | "deferred">("cash");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [senderName, setSenderName] = useState("");
  const [bankId, setBankId] = useState<string | null>(null);
  const [bankName, setBankName] = useState("");
  const [fromAccountId, setFromAccountId] = useState<string | null>(null);
  const [fromAccountName, setFromAccountName] = useState("");
  const [commType, setCommType] = useState<CommissionType>("none");
  const [commAmount, setCommAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, accts] = await Promise.all([getTransactions(), getAccounts()]);
    setDeposits(txns.filter(t => t.type === "bank_deposit"));
    const nonSystem = accts.filter(a => a.type !== "system");
    setAccounts(nonSystem);
    setBankAccounts(nonSystem.filter(a => a.type === "bank"));
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const resetForm = () => {
    setPayMode("cash");
    setAmount("");
    setCurrency("USD");
    setSenderName("");
    setBankId(null);
    setBankName("");
    setFromAccountId(null);
    setFromAccountName("");
    setCommType("none");
    setCommAmount("");
    setNotes("");
  };

  const handleSave = async () => {
    const amountVal = parseFloat(parseAmountInput(amount));
    if (!amount || isNaN(amountVal) || amountVal <= 0) {
      alert("الرجاء إدخال مبلغ صحيح");
      return;
    }
    if (!bankId) {
      alert("الرجاء اختيار البنك");
      return;
    }
    if (payMode === "cash" && !senderName.trim()) {
      alert("الرجاء إدخال اسم المرسل");
      return;
    }
    if (payMode === "deferred" && !fromAccountId) {
      alert("الرجاء اختيار الحساب المدين");
      return;
    }
    const commVal = parseFloat(parseAmountInput(commAmount)) || 0;
    if (commType !== "none" && commVal <= 0) {
      alert("الرجاء إدخال مبلغ العمولة");
      return;
    }

    setSaving(true);
    try {
      const transactionId = generateId();
      const cashBox = await getSystemAccount("cash_box");

      if (payMode === "cash") {
        await saveTransaction({
          id: transactionId,
          type: "bank_deposit",
          amount: amountVal,
          currency,
          senderName: senderName.trim(),
          bankName,
          toAccountId: bankId!,
          toAccountName: bankName,
          commissionType: commType !== "none" ? commType : undefined,
          commissionAmount: commType !== "none" ? commVal : undefined,
          notes: notes.trim() || undefined,
          status: "completed",
          createdAt: new Date().toISOString(),
        });
        await updateAccountCurrencyBalance(bankId!, currency, amountVal);
        if (cashBox) await updateAccountCurrencyBalance(cashBox.id, currency, -amountVal);
        if (commType !== "none" && commVal > 0) {
          const commTypeVal = commType === "earned" ? "earned" : "paid";
          const desc = `عمولة إيداع بنكي نقدي - ${senderName} → ${bankName}`;
          await createCommissionFromTransaction(
            transactionId, commTypeVal, commVal, currency, desc,
            cashBox?.id || "sys_cash_box", cashBox?.name || "الصندوق"
          );
        }
      } else {
        await saveTransaction({
          id: transactionId,
          type: "bank_deposit",
          amount: amountVal,
          currency,
          bankName,
          accountId: fromAccountId!,
          accountName: fromAccountName,
          toAccountId: bankId!,
          toAccountName: bankName,
          commissionType: commType !== "none" ? commType : undefined,
          commissionAmount: commType !== "none" ? commVal : undefined,
          notes: notes.trim() || undefined,
          status: "completed",
          createdAt: new Date().toISOString(),
        });
        await updateAccountCurrencyBalance(bankId!, currency, amountVal);
        await updateAccountCurrencyBalance(fromAccountId!, currency, -amountVal);
        if (commType !== "none" && commVal > 0) {
          const commTypeVal = commType === "earned" ? "earned" : "paid";
          const desc = `عمولة إيداع بنكي آجل - ${fromAccountName} → ${bankName}`;
          await createCommissionFromTransaction(
            transactionId, commTypeVal, commVal, currency, desc, fromAccountId!, fromAccountName
          );
        }
      }

      await recalculateAllBalances();
      setModalOpen(false);
      resetForm();
      await loadData();
    } catch (e) {
      alert("حدث خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <Pressable style={styles.addButton} onPress={() => { resetForm(); setModalOpen(true); }}>
          <Feather name="plus" size={18} color="#fff" />
          <Text style={styles.addButtonText}>إضافة إيداع</Text>
        </Pressable>
        <Text style={styles.pageTitle}>الإيداعات البنكية</Text>
      </View>

      <GlassCard style={styles.tableCard}>
        {deposits.length > 0 ? (
          deposits.map((deposit, index) => (
            <DepositRowWeb key={deposit.id} transaction={deposit} isLast={index === deposits.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="credit-card" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد إيداعات</Text>
          </View>
        )}
      </GlassCard>

      <WebFormModal
        visible={modalOpen}
        title="إضافة إيداع بنكي"
        onClose={() => { setModalOpen(false); resetForm(); }}
      >
        <FormRow label="طريقة الدفع">
          <ToggleGroup options={PAYMENT_MODES} value={payMode} onChange={(k) => setPayMode(k as any)} />
        </FormRow>

        <FormRow label="المبلغ والعملة">
          <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start" }}>
            <CurrencySelect value={currency} onChange={setCurrency} />
            <View style={{ flex: 1 }}>
              <TextInput
                style={formInputStyle}
                placeholder="0.00"
                placeholderTextColor={WebColors.text.muted}
                keyboardType="decimal-pad"
                value={amount}
                onChangeText={(t) => setAmount(formatAmountInput(t))}
                textAlign="right"
              />
            </View>
          </View>
        </FormRow>

        <FormRow label="البنك">
          <AccountPickerField
            accounts={bankAccounts.length > 0 ? bankAccounts : accounts}
            selectedId={bankId}
            onSelect={(id, name) => { setBankId(id); setBankName(name); }}
            placeholder="اختر البنك"
          />
        </FormRow>

        {payMode === "cash" ? (
          <FormRow label="اسم المودِع">
            <TextInput
              style={formInputStyle}
              placeholder="أدخل اسم المودِع"
              placeholderTextColor={WebColors.text.muted}
              value={senderName}
              onChangeText={setSenderName}
              textAlign="right"
            />
          </FormRow>
        ) : (
          <FormRow label="الحساب المدين">
            <AccountPickerField
              accounts={accounts}
              selectedId={fromAccountId}
              onSelect={(id, name) => { setFromAccountId(id); setFromAccountName(name); }}
              placeholder="اختر الحساب المدين"
            />
          </FormRow>
        )}

        <FormRow label="العمولة">
          <ToggleGroup options={COMM_TYPES} value={commType} onChange={(k) => setCommType(k as CommissionType)} />
        </FormRow>

        {commType !== "none" && (
          <FormRow label="مبلغ العمولة">
            <TextInput
              style={formInputStyle}
              placeholder="0.00"
              placeholderTextColor={WebColors.text.muted}
              keyboardType="decimal-pad"
              value={commAmount}
              onChangeText={(t) => setCommAmount(formatAmountInput(t))}
              textAlign="right"
            />
          </FormRow>
        )}

        <FormRow label="ملاحظات (اختياري)">
          <TextInput
            style={[formInputStyle, { height: 80, textAlignVertical: "top", paddingTop: 12 }]}
            placeholder="أضف ملاحظة..."
            placeholderTextColor={WebColors.text.muted}
            value={notes}
            onChangeText={setNotes}
            multiline
            textAlign="right"
          />
        </FormRow>

        <SaveButton onPress={handleSave} loading={saving} label="حفظ الإيداع" />
      </WebFormModal>
    </ScrollView>
  );
}

function DepositRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const color = "#8B5CF6";
  const bankDisplayName = transaction.bankName || transaction.toAccountName || "بنك";

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name="credit-card" size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{bankDisplayName}</Text>
        <Text style={styles.rowSubtitle}>
          {transaction.senderName
            ? `من: ${transaction.senderName}`
            : transaction.accountName
              ? `من: ${transaction.accountName}`
              : transaction.notes || "إيداع بنكي"}
        </Text>
      </View>
      <View style={styles.rowAmount}>
        <Text style={[styles.amountText, { color }]}>
          {getCurrencySymbol(transaction.currency)} {transaction.amount.toLocaleString("en-US")}
        </Text>
        <Text style={styles.rowDate}>{new Date(transaction.createdAt).toLocaleDateString("en-GB")}</Text>
      </View>
    </Pressable>
  );
}

const formInputStyle = {
  height: 48,
  borderWidth: 1.5,
  borderColor: "rgba(12,122,102,0.15)",
  borderRadius: 12,
  paddingHorizontal: 16,
  fontSize: 15,
  color: WebColors.text.primary,
  backgroundColor: "#FAFCFB",
} as const;

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: WebSpacing.cardGap },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, textAlign: "right" } as any,
  addButton: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: WebColors.primary, paddingHorizontal: 20, paddingVertical: 10,
    borderRadius: 12,
  },
  addButtonText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  tableCard: { padding: 0, overflow: "hidden" },
  row: { flexDirection: "row", alignItems: "center", padding: 20, gap: 16 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0, 0, 0, 0.06)" },
  rowHovered: { backgroundColor: WebColors.primarySoft },
  rowIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  rowInfo: { flex: 1 },
  rowTitle: { ...WebTypography.body, color: WebColors.text.primary, fontWeight: "600", marginBottom: 2 } as any,
  rowSubtitle: { ...WebTypography.caption, color: WebColors.text.secondary } as any,
  rowAmount: { alignItems: "flex-end" },
  amountText: { ...WebTypography.body, fontWeight: "700", marginBottom: 2 } as any,
  rowDate: { ...WebTypography.caption, color: WebColors.text.muted } as any,
  emptyState: { alignItems: "center", justifyContent: "center", padding: 60 },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted, marginTop: 16 } as any,
});
