import React, { useState, useCallback, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Alert } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import {
  WebFormModal, FormRow, ToggleGroup, SaveButton, AccountPickerField, CurrencySelect,
} from "../../components/web/WebFormModal";
import {
  getTransactions, getAccounts, saveTransaction, generateId,
  createCommissionFromTransaction, updateAccountCurrencyBalance,
  getSystemAccount, recalculateAllBalances, getSettings,
} from "../../lib/storage";
import { Transaction, Account, CommissionType, getCurrencySymbol, parseAmountInput, formatAmountInput } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const TRANSFER_TYPES = [
  { key: "transfer", label: "واردة" },
  { key: "outgoing_transfer", label: "صادرة" },
];
const PAYMENT_MODES = [
  { key: "cash", label: "نقدي" },
  { key: "deferred", label: "آجل" },
];
const COMM_TYPES = [
  { key: "none", label: "بدون" },
  { key: "earned", label: "محصّلة" },
  { key: "paid", label: "علينا" },
];

export default function WebTransfersScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [txType, setTxType] = useState<"transfer" | "outgoing_transfer">("transfer");
  const [payMode, setPayMode] = useState<"cash" | "deferred">("cash");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [senderName, setSenderName] = useState("");
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [receivingCity, setReceivingCity] = useState("");
  const [debitAccountId, setDebitAccountId] = useState<string | null>(null);
  const [debitAccountName, setDebitAccountName] = useState("");
  const [creditAccountId, setCreditAccountId] = useState<string | null>(null);
  const [creditAccountName, setCreditAccountName] = useState("");
  const [commType, setCommType] = useState<CommissionType>("none");
  const [commAmount, setCommAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [cities, setCities] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    const [txns, accts, sett] = await Promise.all([getTransactions(), getAccounts(), getSettings()]);
    setTransactions(txns.filter(t => t.type === "transfer" || t.type === "outgoing_transfer"));
    setAccounts(accts.filter(a => a.type !== "system"));
    setCities(sett.cities || []);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const resetForm = () => {
    setTxType("transfer");
    setPayMode("cash");
    setAmount("");
    setCurrency("USD");
    setSenderName("");
    setBeneficiaryName("");
    setReceivingCity("");
    setDebitAccountId(null);
    setDebitAccountName("");
    setCreditAccountId(null);
    setCreditAccountName("");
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
    if (!beneficiaryName.trim()) {
      alert("الرجاء إدخال اسم المستفيد");
      return;
    }
    if (payMode === "cash") {
      if (!senderName.trim()) { alert("الرجاء إدخال اسم المرسل"); return; }
      if (!creditAccountId) { alert("الرجاء اختيار مسؤول التسليم"); return; }
    } else {
      if (!debitAccountId) { alert("الرجاء اختيار حساب المرسل"); return; }
      if (!creditAccountId) { alert("الرجاء اختيار حساب المستلم"); return; }
      if (debitAccountId === creditAccountId) { alert("لا يمكن اختيار نفس الحساب"); return; }
    }
    const commVal = parseFloat(parseAmountInput(commAmount)) || 0;
    if (commType !== "none" && commVal <= 0) {
      alert("الرجاء إدخال مبلغ العمولة");
      return;
    }

    setSaving(true);
    try {
      const transactionId = generateId();
      const isIncoming = txType === "transfer";

      if (payMode === "cash") {
        await saveTransaction({
          id: transactionId,
          type: txType,
          amount: amountVal,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          toAccountId: creditAccountId!,
          toAccountName: creditAccountName,
          receivingCity: receivingCity.trim() || undefined,
          commissionType: commType !== "none" ? commType : undefined,
          commissionAmount: commType !== "none" ? commVal : undefined,
          notes: notes.trim() || undefined,
          status: "completed",
          createdAt: new Date().toISOString(),
        });
        await updateAccountCurrencyBalance(creditAccountId!, currency, amountVal);
        const cashBox = await getSystemAccount("cash_box");
        if (cashBox) {
          await updateAccountCurrencyBalance(cashBox.id, currency, isIncoming ? amountVal : -amountVal);
        }
        if (commType !== "none" && commVal > 0) {
          const commTypeVal = commType === "earned" ? "earned" : "paid";
          const desc = isIncoming
            ? `عمولة حوالة واردة نقدي - ${senderName} → ${beneficiaryName}`
            : `عمولة حوالة صادرة نقدي - ${senderName} → ${beneficiaryName}`;
          await createCommissionFromTransaction(transactionId, commTypeVal, commVal, currency, desc, creditAccountId!, creditAccountName);
        }
      } else {
        await saveTransaction({
          id: transactionId,
          type: txType,
          amount: amountVal,
          currency,
          beneficiaryName: beneficiaryName.trim(),
          accountId: debitAccountId!,
          accountName: debitAccountName,
          toAccountId: creditAccountId!,
          toAccountName: creditAccountName,
          receivingCity: receivingCity.trim() || undefined,
          commissionType: commType !== "none" ? commType : undefined,
          commissionAmount: commType !== "none" ? commVal : undefined,
          notes: notes.trim() || undefined,
          status: "completed",
          createdAt: new Date().toISOString(),
        });
        await updateAccountCurrencyBalance(debitAccountId!, currency, -amountVal);
        await updateAccountCurrencyBalance(creditAccountId!, currency, amountVal);
        if (commType !== "none" && commVal > 0) {
          const commTypeVal = commType === "earned" ? "earned" : "paid";
          const desc = isIncoming
            ? `عمولة حوالة واردة آجل - ${debitAccountName} → ${creditAccountName}`
            : `عمولة حوالة صادرة آجل - ${debitAccountName} → ${creditAccountName}`;
          await createCommissionFromTransaction(transactionId, commTypeVal, commVal, currency, desc, debitAccountId!, debitAccountName);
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

  const filteredTransfers = transactions.filter((t) => {
    const matchesSearch = (t.notes || t.beneficiaryName || t.senderName || "").toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === null || t.type === selectedType;
    return matchesSearch && matchesType;
  });

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <Pressable style={styles.addButton} onPress={() => { resetForm(); setModalOpen(true); }}>
          <Feather name="plus" size={18} color="#fff" />
          <Text style={styles.addButtonText}>إضافة حوالة</Text>
        </Pressable>
        <Text style={styles.pageTitle}>الحوالات</Text>
      </View>

      <View style={styles.topRow}>
        <GlassCard style={styles.searchCard}>
          <View style={styles.searchInputContainer}>
            <Feather name="search" size={20} color={WebColors.text.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="بحث..."
              placeholderTextColor={WebColors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </GlassCard>
      </View>

      <View style={styles.filterRow}>
        {[{ key: null, label: "الكل" }, { key: "transfer", label: "واردة" }, { key: "outgoing_transfer", label: "صادرة" }].map((type) => (
          <FilterChip
            key={type.key || "all"}
            label={type.label}
            isActive={selectedType === type.key}
            onPress={() => setSelectedType(type.key)}
          />
        ))}
      </View>

      <GlassCard style={styles.tableCard}>
        {filteredTransfers.length > 0 ? (
          filteredTransfers.map((txn, index) => (
            <TransferRowWeb key={txn.id} transaction={txn} isLast={index === filteredTransfers.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="send" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد حوالات</Text>
          </View>
        )}
      </GlassCard>

      <WebFormModal visible={modalOpen} title="إضافة حوالة" onClose={() => { setModalOpen(false); resetForm(); }}>
        <FormRow label="نوع الحوالة">
          <ToggleGroup
            options={TRANSFER_TYPES}
            value={txType}
            onChange={(k) => setTxType(k as any)}
            colorActive={txType === "transfer" ? WebColors.accent.success : WebColors.accent.error}
          />
        </FormRow>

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

        {payMode === "cash" ? (
          <>
            <FormRow label="اسم المرسل">
              <TextInput
                style={formInputStyle}
                placeholder="أدخل اسم المرسل"
                placeholderTextColor={WebColors.text.muted}
                value={senderName}
                onChangeText={setSenderName}
                textAlign="right"
              />
            </FormRow>
            <FormRow label="اسم المستفيد">
              <TextInput
                style={formInputStyle}
                placeholder="أدخل اسم المستفيد"
                placeholderTextColor={WebColors.text.muted}
                value={beneficiaryName}
                onChangeText={setBeneficiaryName}
                textAlign="right"
              />
            </FormRow>
            <FormRow label="مسؤول التسليم">
              <AccountPickerField
                accounts={accounts}
                selectedId={creditAccountId}
                onSelect={(id, name) => { setCreditAccountId(id); setCreditAccountName(name); }}
                placeholder="اختر مسؤول التسليم"
              />
            </FormRow>
          </>
        ) : (
          <>
            <FormRow label="اسم المستفيد">
              <TextInput
                style={formInputStyle}
                placeholder="أدخل اسم المستفيد"
                placeholderTextColor={WebColors.text.muted}
                value={beneficiaryName}
                onChangeText={setBeneficiaryName}
                textAlign="right"
              />
            </FormRow>
            <FormRow label="الحساب المدين (المرسل)">
              <AccountPickerField
                accounts={accounts}
                selectedId={debitAccountId}
                onSelect={(id, name) => { setDebitAccountId(id); setDebitAccountName(name); }}
                placeholder="اختر حساب المرسل"
              />
            </FormRow>
            <FormRow label="الحساب الدائن (المستلم)">
              <AccountPickerField
                accounts={accounts}
                selectedId={creditAccountId}
                onSelect={(id, name) => { setCreditAccountId(id); setCreditAccountName(name); }}
                placeholder="اختر حساب المستلم"
              />
            </FormRow>
          </>
        )}

        <FormRow label="مدينة الاستلام (اختياري)">
          <TextInput
            style={formInputStyle}
            placeholder="مثلاً: بغداد"
            placeholderTextColor={WebColors.text.muted}
            value={receivingCity}
            onChangeText={setReceivingCity}
            textAlign="right"
          />
          {cities.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
              {cities.map((c) => (
                <Pressable key={c}
                  style={{
                    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14,
                    backgroundColor: receivingCity === c ? WebColors.primary : WebColors.glass.background,
                    borderWidth: 1, borderColor: receivingCity === c ? WebColors.primary : WebColors.glass.border,
                  }}
                  onPress={() => setReceivingCity(receivingCity === c ? "" : c)}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: receivingCity === c ? "#fff" : WebColors.text.secondary }}>{c}</Text>
                </Pressable>
              ))}
            </View>
          )}
        </FormRow>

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

        <SaveButton onPress={handleSave} loading={saving} label="حفظ الحوالة" />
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

function TransferRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isIncoming = transaction.type === "transfer";
  const color = isIncoming ? WebColors.accent.success : WebColors.accent.error;
  const label = isIncoming ? "حوالة واردة" : "حوالة صادرة";
  const name = transaction.beneficiaryName || transaction.senderName || transaction.notes || "بدون وصف";

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name={isIncoming ? "arrow-down-left" : "arrow-up-right"} size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowSubtitle}>{name}</Text>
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
  topRow: { marginBottom: WebSpacing.cardGap },
  searchCard: { padding: 16, maxWidth: 400 },
  searchInputContainer: { flexDirection: "row", alignItems: "center", gap: 12 },
  searchInput: { flex: 1, ...WebTypography.body, color: WebColors.text.primary, textAlign: "right" } as any,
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
