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
  updateAccountCurrencyBalance, getSystemAccount, recalculateAllBalances,
} from "../../lib/storage";
import { Transaction, Account, getCurrencySymbol, parseAmountInput, formatAmountInput } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const TX_TYPES = [
  { key: "receipt", label: "قبض" },
  { key: "payment", label: "صرف" },
];

export default function WebCashTransactionsScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [defaultType, setDefaultType] = useState<"receipt" | "payment">("receipt");
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [txType, setTxType] = useState<"receipt" | "payment">("receipt");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [accountId, setAccountId] = useState<string | null>(null);
  const [accountName, setAccountName] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, accts] = await Promise.all([getTransactions(), getAccounts()]);
    setTransactions(txns.filter(t => t.type === "receipt" || t.type === "payment"));
    setAccounts(accts.filter(a => a.type !== "system"));
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openModal = (type: "receipt" | "payment") => {
    setTxType(type);
    setAmount("");
    setCurrency("USD");
    setAccountId(null);
    setAccountName("");
    setNotes("");
    setModalOpen(true);
  };

  const handleSave = async () => {
    const amountVal = parseFloat(parseAmountInput(amount));
    if (!amount || isNaN(amountVal) || amountVal <= 0) {
      alert("الرجاء إدخال مبلغ صحيح");
      return;
    }
    if (!accountId) {
      alert("الرجاء اختيار حساب");
      return;
    }

    setSaving(true);
    try {
      const cashBox = await getSystemAccount("cash_box");
      await saveTransaction({
        id: generateId(),
        type: txType,
        amount: amountVal,
        currency,
        accountId: txType === "receipt" ? accountId : cashBox?.id,
        accountName: txType === "receipt" ? accountName : "الصندوق",
        toAccountId: txType === "receipt" ? cashBox?.id : accountId,
        toAccountName: txType === "receipt" ? "الصندوق" : accountName,
        notes: notes.trim() || undefined,
        status: "completed",
        createdAt: new Date().toISOString(),
      });
      if (txType === "receipt") {
        await updateAccountCurrencyBalance(accountId, currency, amountVal);
        if (cashBox) await updateAccountCurrencyBalance(cashBox.id, currency, -amountVal);
      } else {
        await updateAccountCurrencyBalance(accountId, currency, -amountVal);
        if (cashBox) await updateAccountCurrencyBalance(cashBox.id, currency, amountVal);
      }
      await recalculateAllBalances();
      setModalOpen(false);
      await loadData();
    } catch (e) {
      alert("حدث خطأ أثناء الحفظ");
    } finally {
      setSaving(false);
    }
  };

  const filteredTransactions = selectedType
    ? transactions.filter(t => t.type === selectedType)
    : transactions;

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <View style={styles.actionButtons}>
          <Pressable style={[styles.addButton, { backgroundColor: WebColors.accent.success }]} onPress={() => openModal("receipt")}>
            <Feather name="arrow-down-left" size={16} color="#fff" />
            <Text style={styles.addButtonText}>قبض</Text>
          </Pressable>
          <Pressable style={[styles.addButton, { backgroundColor: WebColors.accent.error }]} onPress={() => openModal("payment")}>
            <Feather name="arrow-up-right" size={16} color="#fff" />
            <Text style={styles.addButtonText}>صرف</Text>
          </Pressable>
        </View>
        <Text style={styles.pageTitle}>القبض والصرف</Text>
      </View>

      <View style={styles.filterRow}>
        {[{ key: null, label: "الكل" }, { key: "receipt", label: "قبض" }, { key: "payment", label: "صرف" }].map((type) => (
          <FilterChip
            key={type.key || "all"}
            label={type.label}
            isActive={selectedType === type.key}
            onPress={() => setSelectedType(type.key)}
          />
        ))}
      </View>

      <GlassCard style={styles.tableCard}>
        {filteredTransactions.length > 0 ? (
          filteredTransactions.map((txn, index) => (
            <CashRowWeb key={txn.id} transaction={txn} isLast={index === filteredTransactions.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="refresh-cw" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد معاملات</Text>
          </View>
        )}
      </GlassCard>

      <WebFormModal
        visible={modalOpen}
        title={txType === "receipt" ? "قبض" : "صرف"}
        onClose={() => setModalOpen(false)}
        width={480}
      >
        <FormRow label="النوع">
          <ToggleGroup
            options={TX_TYPES}
            value={txType}
            onChange={(k) => setTxType(k as any)}
            colorActive={txType === "receipt" ? WebColors.accent.success : WebColors.accent.error}
          />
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

        <FormRow label={txType === "receipt" ? "قبض من حساب" : "صرف لحساب"}>
          <AccountPickerField
            accounts={accounts}
            selectedId={accountId}
            onSelect={(id, name) => { setAccountId(id); setAccountName(name); }}
            placeholder={txType === "receipt" ? "اختر الحساب المُقابِض" : "اختر الحساب المُصروف له"}
          />
        </FormRow>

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

        <SaveButton onPress={handleSave} loading={saving} label={txType === "receipt" ? "حفظ القبض" : "حفظ الصرف"} />
      </WebFormModal>
    </ScrollView>
  );
}

function FilterChip({ label, isActive, onPress }: { label: string; isActive: boolean; onPress: () => void }) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <Pressable
      style={[styles.filterChip, isActive && styles.filterChipActive, isHovered && !isActive && styles.filterChipHovered]}
      onPress={onPress}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function CashRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isReceipt = transaction.type === "receipt";
  const color = isReceipt ? WebColors.accent.success : WebColors.accent.error;
  const label = isReceipt ? "قبض" : "صرف";
  const name = isReceipt
    ? (transaction.accountName || "حساب")
    : (transaction.toAccountName || "حساب");

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name={isReceipt ? "arrow-down-left" : "arrow-up-right"} size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowSubtitle}>{name}{transaction.notes ? ` • ${transaction.notes}` : ""}</Text>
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
  actionButtons: { flexDirection: "row", gap: 10 },
  addButton: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12,
  },
  addButtonText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  filterRow: { flexDirection: "row", gap: 12, marginBottom: WebSpacing.cardGap, flexWrap: "wrap" },
  filterChip: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24, backgroundColor: WebColors.glass.background, borderWidth: 1, borderColor: WebColors.glass.border },
  filterChipActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  filterChipHovered: { backgroundColor: WebColors.primarySoft },
  filterChipText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "500" } as any,
  filterChipTextActive: { color: "#FFFFFF" },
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
