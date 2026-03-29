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

const EXCHANGE_TYPES = [
  { key: "sell", label: "بيع عملة" },
  { key: "buy", label: "شراء عملة" },
];
const PAYMENT_MODES = [
  { key: "cash", label: "نقدي" },
  { key: "deferred", label: "آجل" },
];
const LOCAL_CURRENCY = "IQD";

export default function WebCurrencyExchangeScreen({ onNavigate }: Props) {
  const [exchanges, setExchanges] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [exchangeType, setExchangeType] = useState<"sell" | "buy">("sell");
  const [payMode, setPayMode] = useState<"cash" | "deferred">("cash");
  const [foreignCurrency, setForeignCurrency] = useState("USD");
  const [amount, setAmount] = useState("");
  const [exchangeRate, setExchangeRate] = useState("");
  const [clientAccountId, setClientAccountId] = useState<string | null>(null);
  const [clientAccountName, setClientAccountName] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, accts] = await Promise.all([getTransactions(), getAccounts()]);
    setExchanges(txns.filter(t => t.type === "currency_exchange" || t.type === "exchange"));
    setAccounts(accts.filter(a => a.type !== "system"));
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const foreignAmountVal = parseFloat(parseAmountInput(amount)) || 0;
  const rateVal = parseFloat(parseAmountInput(exchangeRate)) || 0;
  const iqdTotal = foreignAmountVal * rateVal;

  const resetForm = () => {
    setExchangeType("sell");
    setPayMode("cash");
    setForeignCurrency("USD");
    setAmount("");
    setExchangeRate("");
    setClientAccountId(null);
    setClientAccountName("");
    setNotes("");
  };

  const handleSave = async () => {
    if (!amount || foreignAmountVal <= 0) { alert("الرجاء إدخال الكمية"); return; }
    if (!exchangeRate || rateVal <= 0) { alert("الرجاء إدخال سعر الصرف بالدينار"); return; }
    if (payMode === "deferred" && !clientAccountId) { alert("الرجاء اختيار حساب العميل"); return; }

    setSaving(true);
    try {
      const cashBox = await getSystemAccount("cash_box");
      const currencyTrading = await getSystemAccount("currency_trading");

      const targetAccount = payMode === "cash" ? cashBox : { id: clientAccountId!, name: clientAccountName };
      const operationLabel = exchangeType === "sell" ? "بيع" : "شراء";
      const modeLabel = payMode === "cash" ? "نقدي" : "آجل";

      await saveTransaction({
        id: generateId(),
        type: "currency_exchange",
        amount: foreignAmountVal,
        currency: foreignCurrency,
        toCurrency: LOCAL_CURRENCY,
        toAmount: iqdTotal,
        exchangeRate: rateVal,
        accountId: targetAccount?.id,
        accountName: targetAccount?.name,
        toAccountId: currencyTrading?.id,
        toAccountName: currencyTrading?.name,
        notes: `${operationLabel} ${foreignCurrency} - ${modeLabel}${notes ? " - " + notes.trim() : ""}`,
        status: "completed",
        createdAt: new Date().toISOString(),
      });

      if (exchangeType === "sell") {
        if (payMode === "deferred" && currencyTrading) {
          await updateAccountCurrencyBalance(currencyTrading.id, foreignCurrency, -foreignAmountVal);
          await updateAccountCurrencyBalance(clientAccountId!, foreignCurrency, foreignAmountVal);
          await updateAccountCurrencyBalance(clientAccountId!, LOCAL_CURRENCY, -iqdTotal);
          await updateAccountCurrencyBalance(currencyTrading.id, LOCAL_CURRENCY, iqdTotal);
        } else if (payMode === "cash" && cashBox && currencyTrading) {
          await updateAccountCurrencyBalance(currencyTrading.id, foreignCurrency, -foreignAmountVal);
          await updateAccountCurrencyBalance(cashBox.id, foreignCurrency, foreignAmountVal);
          await updateAccountCurrencyBalance(currencyTrading.id, LOCAL_CURRENCY, iqdTotal);
          await updateAccountCurrencyBalance(cashBox.id, LOCAL_CURRENCY, -iqdTotal);
        }
      } else {
        if (payMode === "deferred" && currencyTrading) {
          await updateAccountCurrencyBalance(clientAccountId!, foreignCurrency, -foreignAmountVal);
          await updateAccountCurrencyBalance(currencyTrading.id, foreignCurrency, foreignAmountVal);
          await updateAccountCurrencyBalance(currencyTrading.id, LOCAL_CURRENCY, -iqdTotal);
          await updateAccountCurrencyBalance(clientAccountId!, LOCAL_CURRENCY, iqdTotal);
        } else if (payMode === "cash" && cashBox && currencyTrading) {
          await updateAccountCurrencyBalance(currencyTrading.id, foreignCurrency, foreignAmountVal);
          await updateAccountCurrencyBalance(cashBox.id, foreignCurrency, -foreignAmountVal);
          await updateAccountCurrencyBalance(currencyTrading.id, LOCAL_CURRENCY, -iqdTotal);
          await updateAccountCurrencyBalance(cashBox.id, LOCAL_CURRENCY, iqdTotal);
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
          <Text style={styles.addButtonText}>إضافة عملية</Text>
        </Pressable>
        <Text style={styles.pageTitle}>صرف العملات</Text>
      </View>

      <GlassCard style={styles.tableCard}>
        {exchanges.length > 0 ? (
          exchanges.map((exchange, index) => (
            <ExchangeRowWeb key={exchange.id} transaction={exchange} isLast={index === exchanges.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="repeat" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد عمليات صرف</Text>
          </View>
        )}
      </GlassCard>

      <WebFormModal visible={modalOpen} title="صرف عملة" onClose={() => { setModalOpen(false); resetForm(); }}>
        <FormRow label="نوع العملية">
          <ToggleGroup
            options={EXCHANGE_TYPES}
            value={exchangeType}
            onChange={(k) => setExchangeType(k as any)}
            colorActive={exchangeType === "sell" ? WebColors.accent.error : WebColors.accent.success}
          />
        </FormRow>

        <FormRow label="طريقة الدفع">
          <ToggleGroup options={PAYMENT_MODES} value={payMode} onChange={(k) => setPayMode(k as any)} />
        </FormRow>

        <FormRow label="العملة والكمية">
          <View style={{ flexDirection: "row", gap: 12 }}>
            <CurrencySelect value={foreignCurrency} onChange={setForeignCurrency} />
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

        <FormRow label="سعر الصرف (بالدينار العراقي)">
          <TextInput
            style={formInputStyle}
            placeholder="مثلاً: 1480"
            placeholderTextColor={WebColors.text.muted}
            keyboardType="decimal-pad"
            value={exchangeRate}
            onChangeText={(t) => setExchangeRate(formatAmountInput(t))}
            textAlign="right"
          />
        </FormRow>

        {iqdTotal > 0 && (
          <View style={styles.calcBox}>
            <Text style={styles.calcLabel}>الإجمالي بالدينار</Text>
            <Text style={styles.calcValue}>{iqdTotal.toLocaleString("en-US")} IQD</Text>
          </View>
        )}

        {payMode === "deferred" && (
          <FormRow label="حساب العميل">
            <AccountPickerField
              accounts={accounts}
              selectedId={clientAccountId}
              onSelect={(id, name) => { setClientAccountId(id); setClientAccountName(name); }}
              placeholder="اختر حساب العميل"
            />
          </FormRow>
        )}

        <FormRow label="ملاحظات (اختياري)">
          <TextInput
            style={[formInputStyle, { height: 72, textAlignVertical: "top", paddingTop: 12 }]}
            placeholder="أضف ملاحظة..."
            placeholderTextColor={WebColors.text.muted}
            value={notes}
            onChangeText={setNotes}
            multiline
            textAlign="right"
          />
        </FormRow>

        <SaveButton onPress={handleSave} loading={saving} label="حفظ العملية" />
      </WebFormModal>
    </ScrollView>
  );
}

function ExchangeRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const color = WebColors.primaryLight;
  const desc = transaction.notes || `${transaction.currency} ↔ IQD`;

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name="repeat" size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{desc}</Text>
        <Text style={styles.rowSubtitle}>
          {transaction.exchangeRate ? `سعر: ${transaction.exchangeRate.toLocaleString("en-US")} IQD` : ""}
          {transaction.toAmount ? ` | إجمالي: ${transaction.toAmount.toLocaleString("en-US")} IQD` : ""}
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
    backgroundColor: WebColors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12,
  },
  addButtonText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  calcBox: {
    backgroundColor: WebColors.primarySoft, borderRadius: 12,
    padding: 16, flexDirection: "row", justifyContent: "space-between", alignItems: "center",
  },
  calcLabel: { ...WebTypography.caption, color: WebColors.text.secondary } as any,
  calcValue: { ...WebTypography.body, color: WebColors.primary, fontWeight: "700" } as any,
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
