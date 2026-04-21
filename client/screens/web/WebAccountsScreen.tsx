import React, { useState, useCallback, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Switch } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { WebFormModal, FormRow, SaveButton, CurrencySelect } from "../../components/web/WebFormModal";
import { getAccounts, getSettings, AppSettings, getTransactionsForAccount, getCommissionsForAccount, saveAccount, updateAccount, generateId, recalculateAllBalances } from "../../lib/storage";
import { Account, Transaction, Commission, getCurrencySymbol } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const TYPE_OPTIONS = [
  { key: "client", label: "عميل" },
  { key: "supplier", label: "مورد" },
  { key: "bank", label: "بنك" },
  { key: "cash", label: "صندوق" },
];

export default function WebAccountsScreen({ onNavigate }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statementAccount, setStatementAccount] = useState<Account | null>(null);
  const [statementTxns, setStatementTxns] = useState<Transaction[]>([]);
  const [statementComms, setStatementComms] = useState<Commission[]>([]);
  const [statementLoading, setStatementLoading] = useState(false);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [saving, setSaving] = useState(false);

  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState<Account["type"]>("client");
  const [formCurrency, setFormCurrency] = useState("USD");
  const [formSelectedCurrencies, setFormSelectedCurrencies] = useState<string[]>(["USD"]);
  const [formPhone, setFormPhone] = useState("");
  const [formAddress, setFormAddress] = useState("");
  const [formIsEssential, setFormIsEssential] = useState(false);

  const loadData = useCallback(async () => {
    await recalculateAllBalances();
    const [accts, sett] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    setSettings(sett);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const activeCurrencies = settings?.activeCurrencies || ["USD", "IQD"];

  const openStatement = async (account: Account) => {
    setStatementAccount(account);
    setStatementLoading(true);
    const [txns, comms] = await Promise.all([
      getTransactionsForAccount(account.id),
      getCommissionsForAccount(account.id),
    ]);
    setStatementTxns(txns);
    setStatementComms(comms);
    setStatementLoading(false);
  };

  const resetForm = () => {
    setFormName(""); setFormType("client"); setFormPhone(""); setFormAddress("");
    setFormIsEssential(false);
    const defaultCurrency = settings?.defaultCurrency || activeCurrencies[0] || "USD";
    setFormCurrency(defaultCurrency);
    setFormSelectedCurrencies([defaultCurrency]);
  };

  const openAddModal = () => { resetForm(); setAddModalOpen(true); };

  const openEditModal = (account: Account) => {
    setEditingAccount(account);
    setFormName(account.name);
    setFormType(account.type as any);
    setFormPhone(account.phone || "");
    setFormAddress(account.address || "");
    setFormIsEssential(account.isEssential || false);
    setFormCurrency(account.currency || "USD");
    setFormSelectedCurrencies(account.currencies || [account.currency || "USD"]);
    setEditModalOpen(true);
  };

  const toggleFormCurrency = (c: string) => {
    if (formSelectedCurrencies.includes(c)) {
      if (formSelectedCurrencies.length <= 1) return;
      const updated = formSelectedCurrencies.filter((x) => x !== c);
      setFormSelectedCurrencies(updated);
      if (formCurrency === c) setFormCurrency(updated[0]);
    } else {
      setFormSelectedCurrencies([...formSelectedCurrencies, c]);
    }
  };

  const handleAddAccount = async () => {
    if (!formName.trim()) { alert("الرجاء إدخال اسم الحساب"); return; }
    setSaving(true);
    try {
      await saveAccount({
        id: generateId(),
        name: formName.trim(),
        type: formType,
        currency: formCurrency,
        currencies: formSelectedCurrencies,
        balance: 0,
        phone: formPhone.trim() || undefined,
        address: formAddress.trim() || undefined,
        isEssential: formIsEssential,
        createdAt: new Date().toISOString(),
      });
      setAddModalOpen(false);
      resetForm();
      await loadData();
    } catch { alert("حدث خطأ"); }
    finally { setSaving(false); }
  };

  const handleEditAccount = async () => {
    if (!editingAccount || !formName.trim()) { alert("الرجاء إدخال اسم الحساب"); return; }
    setSaving(true);
    try {
      await updateAccount(editingAccount.id, {
        name: formName.trim(),
        type: formType,
        currency: formCurrency,
        currencies: formSelectedCurrencies,
        phone: formPhone.trim() || undefined,
        address: formAddress.trim() || undefined,
        isEssential: formIsEssential,
      });
      setEditModalOpen(false);
      setEditingAccount(null);
      resetForm();
      await loadData();
    } catch { alert("حدث خطأ"); }
    finally { setSaving(false); }
  };

  const accountTypes = [
    { key: null, label: "الكل" },
    { key: "client", label: "عملاء" },
    { key: "supplier", label: "موردين" },
    { key: "bank", label: "بنوك" },
    { key: "system", label: "حسابات النظام" },
  ];

  const filteredAccounts = accounts.filter((account) => {
    const matchesSearch = account.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === null || account.type === selectedType;
    return matchesSearch && matchesType;
  });

  const getTypeIcon = (type: string): keyof typeof Feather.glyphMap => {
    const icons: Record<string, keyof typeof Feather.glyphMap> = {
      client: "user", supplier: "truck", bank: "credit-card", system: "settings", cash: "dollar-sign",
    };
    return icons[type] || "folder";
  };

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      client: WebColors.primaryLight, supplier: WebColors.accent.warning,
      bank: WebColors.accent.success, system: WebColors.text.secondary, cash: WebColors.accent.info,
    };
    return colors[type] || WebColors.text.secondary;
  };

  const AccountFormContent = () => (
    <>
      <FormRow label="اسم الحساب">
        <TextInput style={formInputStyle} placeholder="اسم الحساب..." placeholderTextColor={WebColors.text.muted}
          value={formName} onChangeText={setFormName} textAlign="right" autoFocus />
      </FormRow>

      <FormRow label="نوع الحساب">
        <View style={styles.typeGrid}>
          {TYPE_OPTIONS.map((t) => (
            <Pressable key={t.key}
              style={[styles.typeBtn, formType === t.key && styles.typeBtnActive]}
              onPress={() => setFormType(t.key as Account["type"])}>
              <Text style={[styles.typeBtnText, formType === t.key && styles.typeBtnTextActive]}>{t.label}</Text>
            </Pressable>
          ))}
        </View>
      </FormRow>

      <FormRow label="العملات المدعومة">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          {activeCurrencies.map((c) => (
            <Pressable key={c}
              style={[styles.currencyTag, formSelectedCurrencies.includes(c) && styles.currencyTagActive]}
              onPress={() => toggleFormCurrency(c)}>
              {formSelectedCurrencies.includes(c) && <Feather name="check" size={12} color="#fff" />}
              <Text style={[styles.currencyTagText, formSelectedCurrencies.includes(c) && styles.currencyTagTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </View>
      </FormRow>

      {formSelectedCurrencies.length > 1 && (
        <FormRow label="العملة الافتراضية">
          <CurrencySelect value={formCurrency} onChange={setFormCurrency} currencies={formSelectedCurrencies} />
        </FormRow>
      )}

      <FormRow label="رقم الهاتف (اختياري)">
        <TextInput style={formInputStyle} placeholder="07xxxxxxxxx" placeholderTextColor={WebColors.text.muted}
          value={formPhone} onChangeText={setFormPhone} keyboardType="phone-pad" textAlign="right" />
      </FormRow>

      <FormRow label="العنوان (اختياري)">
        <TextInput style={formInputStyle} placeholder="العنوان..." placeholderTextColor={WebColors.text.muted}
          value={formAddress} onChangeText={setFormAddress} textAlign="right" />
      </FormRow>

      <FormRow label="حساب أساسي">
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <Text style={{ color: WebColors.text.secondary, fontSize: 13 }}>
            {formIsEssential ? "نعم (يظهر في التقارير دائماً)" : "عادي"}
          </Text>
          <Switch value={formIsEssential} onValueChange={setFormIsEssential}
            trackColor={{ false: WebColors.glass.border, true: WebColors.primary }}
            thumbColor="#fff" />
        </View>
      </FormRow>
    </>
  );

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  if (statementAccount) {
    return (
      <StatementView
        account={statementAccount}
        transactions={statementTxns}
        commissions={statementComms}
        loading={statementLoading}
        settings={settings}
        onBack={() => setStatementAccount(null)}
      />
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <Pressable style={styles.addButton} onPress={openAddModal}>
          <Feather name="plus" size={18} color="#fff" />
          <Text style={styles.addButtonText}>حساب جديد</Text>
        </Pressable>
        <Text style={styles.pageTitle}>إدارة الحسابات</Text>
      </View>

      <View style={styles.searchRow}>
        <GlassCard style={styles.searchCard}>
          <View style={styles.searchInputContainer}>
            <Feather name="search" size={20} color={WebColors.text.muted} />
            <TextInput style={styles.searchInput} placeholder="بحث عن حساب..."
              placeholderTextColor={WebColors.text.muted} value={searchQuery} onChangeText={setSearchQuery} />
          </View>
        </GlassCard>
      </View>

      <View style={styles.filterRow}>
        {accountTypes.map((type) => (
          <FilterChip key={type.key || "all"} label={type.label}
            isActive={selectedType === type.key} onPress={() => setSelectedType(type.key)} />
        ))}
      </View>

      <GlassCard style={styles.accountsCard}>
        {filteredAccounts.length > 0 ? (
          filteredAccounts.map((account, index) => (
            <AccountRowWeb
              key={account.id}
              account={account}
              settings={settings}
              isLast={index === filteredAccounts.length - 1}
              typeIcon={getTypeIcon(account.type)}
              typeColor={getTypeColor(account.type)}
              onStatement={() => openStatement(account)}
              onEdit={() => openEditModal(account)}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="users" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد حسابات</Text>
          </View>
        )}
      </GlassCard>

      <WebFormModal visible={addModalOpen} title="إضافة حساب جديد" onClose={() => { setAddModalOpen(false); resetForm(); }}>
        <AccountFormContent />
        <SaveButton onPress={handleAddAccount} loading={saving} label="إنشاء الحساب" />
      </WebFormModal>

      <WebFormModal visible={editModalOpen} title="تعديل الحساب" onClose={() => { setEditModalOpen(false); setEditingAccount(null); resetForm(); }}>
        <AccountFormContent />
        <SaveButton onPress={handleEditAccount} loading={saving} label="حفظ التعديلات" />
      </WebFormModal>
    </ScrollView>
  );
}

interface StatementEntry {
  id: string;
  date: string;
  dateObj: Date;
  txType: string;
  typeBadge: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  currency: string;
  isCancelled?: boolean;
}

const TX_TYPE_LABELS: Record<string, string> = {
  transfer: "حوالة واردة", outgoing_transfer: "حوالة صادرة", bank_deposit: "إيداع بنكي",
  journal_entry: "قيد مزدوج", accounting_entry: "قيد محاسبي", receipt: "قبض",
  payment: "صرف", currency_exchange: "صرف عملات",
};

function buildStatementEntries(account: Account, transactions: Transaction[], commissions: Commission[]): StatementEntry[] {
  const allItems: { date: Date; isComm: boolean; tx?: Transaction; comm?: Commission }[] = [];
  transactions.forEach(t => allItems.push({ date: new Date(t.createdAt), isComm: false, tx: t }));
  const embeddedIds = new Set(
    transactions.filter(t => (t.type === "accounting_entry" || t.type === "journal_entry") && t.journalLines?.length).map(t => t.id)
  );
  // خريطة المعاملات لربط العمولة بتاريخ ووصف المعاملة الأم
  const txnMap = new Map(transactions.map(t => [t.id, t]));
  commissions.filter(c => c.status === "completed" && !embeddedIds.has(c.transactionId || ""))
    .forEach(c => {
      const parentTxn = c.transactionId ? txnMap.get(c.transactionId) : undefined;
      const commDate = parentTxn ? new Date(parentTxn.createdAt) : new Date(c.createdAt);
      allItems.push({ date: commDate, isComm: true, comm: c });
    });
  // نفس التاريخ: المعاملة أولاً → بعد عرض الجدول (من الأقدم للأحدث) العمولة تأتي بعدها مباشرة
  allItems.sort((a, b) => {
    const diff = a.date.getTime() - b.date.getTime();
    if (diff !== 0) return diff;
    if (!a.isComm && b.isComm) return -1;
    if (a.isComm && !b.isComm) return 1;
    return 0;
  });

  let runningBalance = 0;
  const results: StatementEntry[] = [];

  for (const item of allItems) {
    if (item.isComm && item.comm) {
      const c = item.comm;
      let debit = 0; let credit = 0;
      let desc = "";
      // رقم/نوع المعاملة الأم لربط العمولة بقيدها
      const parentTxn = c.transactionId ? txnMap.get(c.transactionId) : undefined;
      const refSuffix = parentTxn?.entryNumber
        ? ` #${parentTxn.entryNumber}`
        : parentTxn
        ? ` - ${TX_TYPE_LABELS[parentTxn.type] || parentTxn.type}`
        : "";
      if (c.accountId === account.id) {
        if (c.type === "earned") { debit = c.amount; desc = `عمولة محصلة${refSuffix}`; }
        else { credit = c.amount; desc = `عمولة مدفوعة${refSuffix}`; }
      } else if (c.commissionAccountId === account.id) {
        if (c.type === "earned") { credit = c.amount; } else { debit = c.amount; }
        desc = (c.type === "earned" ? "عمولة محققة" : "عمولة مدفوعة") + (c.accountName ? ` - ${c.accountName}` : "") + refSuffix;
      }
      runningBalance = runningBalance - debit + credit;
      results.push({ id: c.id, date: item.date.toLocaleDateString("en-GB"), dateObj: item.date, txType: "commission", typeBadge: "عمولة", description: desc, debit, credit, balance: runningBalance, currency: c.currency || account.currency || "USD" });
      continue;
    }
    if (!item.tx) continue;
    const t = item.tx;
    const cancelled = t.status === "cancelled";
    const dateStr = item.date.toLocaleDateString("en-GB");
    const txLabel = TX_TYPE_LABELS[t.type] || t.type;

    if ((t.type === "accounting_entry" || (t.type === "journal_entry" && t.journalLines?.length)) && t.journalLines) {
      const lines = t.journalLines.filter(l => l.accountId === account.id);
      const prefix = t.type === "accounting_entry" ? `قيد محاسبي #${t.entryNumber || ""}` : "قيد مزدوج";
      for (const line of lines) {
        if (!cancelled) runningBalance = runningBalance + line.credit - line.debit;
        const desc = cancelled ? `${prefix} ${line.description || t.notes || ""} (ملغية)` : `${prefix} ${line.description || t.notes || ""}`;
        results.push({ id: t.id + "-" + line.accountId + "-" + (line.description || ""), date: dateStr, dateObj: item.date, txType: t.type, typeBadge: TX_TYPE_LABELS[t.type] || t.type, description: desc, debit: line.debit, credit: line.credit, balance: runningBalance, currency: t.currency, isCancelled: cancelled });
      }
      continue;
    }

    if (t.type === "currency_exchange") {
      const isSell = t.notes?.includes("بيع");
      const isBuy = t.notes?.includes("شراء");
      const isClient = t.accountId === account.id;
      const isTrading = t.toAccountId === account.id || account.id === "sys_currency_trading";
      const isCash = account.id === "sys_cash_box" && t.notes?.includes("نقدي");
      let debit = 0; let credit = 0;
      let desc = isSell ? `صرف عملات - بيع ${t.currency}` : `صرف عملات - شراء ${t.currency}`;
      if (isCash || isClient) {
        if (isSell) credit = t.amount; else if (isBuy) debit = t.amount;
      } else if (isTrading) {
        if (isSell) debit = t.amount; else if (isBuy) credit = t.amount;
      }
      if (!cancelled) runningBalance = runningBalance - debit + credit;
      results.push({ id: t.id + "-fx", date: dateStr, dateObj: item.date, txType: t.type, typeBadge: "صرف عملات", description: cancelled ? `${desc} (ملغية)` : desc, debit, credit, balance: runningBalance, currency: t.currency, isCancelled: cancelled });
      if (t.toAmount && t.toAmount > 0) {
        let d2 = 0; let c2 = 0;
        const d2label = isSell ? `مقابل بيع ${t.currency} (${t.toCurrency})` : `مقابل شراء ${t.currency} (${t.toCurrency})`;
        if (isCash || isClient) { if (isSell) d2 = t.toAmount; else if (isBuy) c2 = t.toAmount; }
        else if (isTrading) { if (isSell) c2 = t.toAmount; else if (isBuy) d2 = t.toAmount; }
        if (!cancelled) runningBalance = runningBalance - d2 + c2;
        results.push({ id: t.id + "-iqd", date: dateStr, dateObj: item.date, txType: t.type, typeBadge: "صرف عملات", description: cancelled ? `صرف عملات - ${d2label} (ملغية)` : `صرف عملات - ${d2label}`, debit: d2, credit: c2, balance: runningBalance, currency: t.toCurrency || "IQD", isCancelled: cancelled });
      }
      continue;
    }

    let debit = 0; let credit = 0;
    let description = txLabel;
    if (t.type === "receipt") {
      if (t.accountId === account.id) { credit = t.amount; description += ` ← ${t.toAccountName || "الصندوق"}`; }
      else if (t.toAccountId === account.id) { debit = t.amount; if (t.accountName) description += ` ← ${t.accountName}`; }
    } else if (t.type === "payment") {
      if (t.accountId === account.id) { credit = t.amount; description += ` → ${t.toAccountName || ""}`; }
      else if (t.toAccountId === account.id) { debit = t.amount; if (t.accountName) description += ` ← ${t.accountName}`; }
    } else {
      const isCashTx = !!(t.senderName && !t.accountId);
      const isCashBoxView = account.id === "sys_cash_box";
      if (isCashBoxView && isCashTx) {
        if (t.type === "transfer") { credit = t.amount; description = `حوالة واردة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`; }
        else if (t.type === "outgoing_transfer") { debit = t.amount; description = `حوالة صادرة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`; }
        else if (t.type === "bank_deposit") { debit = t.amount; description = `إيداع بنكي نقدي - ${t.toAccountName || t.bankName || ""}`; }
      } else if (!isCashBoxView && isCashTx && t.type === "bank_deposit" && t.toAccountId === account.id) {
        credit = t.amount; description = `إيداع بنكي نقدي - ${t.senderName || ""}`;
      } else if (t.accountId === account.id) {
        debit = t.amount;
        if (t.toAccountName) description += ` → ${t.toAccountName}`;
        if (t.beneficiaryName) description += ` (${t.beneficiaryName})`;
      } else if (t.toAccountId === account.id) {
        credit = t.amount;
        if (t.accountName) description += ` ← ${t.accountName}`;
        else if (t.senderName) description += ` ← ${t.senderName}`;
      }
    }

    if (!cancelled) runningBalance = runningBalance - debit + credit;
    const finalDesc = cancelled ? `${description} (ملغية)` : description;
    results.push({ id: t.id, date: dateStr, dateObj: item.date, txType: t.type, typeBadge: txLabel, description: finalDesc, debit, credit, balance: runningBalance, currency: t.currency, isCancelled: cancelled });
  }

  return results;
}

const ALL_TX_TYPES = [
  { key: "all", label: "الكل" },
  { key: "transfer", label: "حوالة واردة" },
  { key: "outgoing_transfer", label: "حوالة صادرة" },
  { key: "bank_deposit", label: "إيداع بنكي" },
  { key: "receipt", label: "قبض" },
  { key: "payment", label: "صرف" },
  { key: "journal_entry", label: "قيد مزدوج" },
  { key: "accounting_entry", label: "قيد محاسبي" },
  { key: "currency_exchange", label: "صرف عملات" },
  { key: "commission", label: "عمولة" },
];

function StatementView({
  account, transactions, commissions, loading, settings, onBack,
}: {
  account: Account; transactions: Transaction[]; commissions: Commission[];
  loading: boolean; settings: AppSettings | null; onBack: () => void;
}) {
  const activeCurrencies = settings?.activeCurrencies || ["USD", "IQD"];
  const [filterCurrency, setFilterCurrency] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [typeDropOpen, setTypeDropOpen] = useState(false);

  const allEntries = useMemo(
    () => buildStatementEntries(account, transactions, commissions),
    [account, transactions, commissions]
  );

  const filteredEntries = useMemo(() => {
    let list = allEntries;
    if (filterCurrency !== "all") list = list.filter(e => e.currency === filterCurrency);
    if (filterType !== "all") list = list.filter(e => e.txType === filterType);
    if (fromDate) { const d = new Date(fromDate); list = list.filter(e => e.dateObj >= d); }
    if (toDate) { const d = new Date(toDate); d.setHours(23, 59, 59); list = list.filter(e => e.dateObj <= d); }
    return list;
  }, [allEntries, filterCurrency, filterType, fromDate, toDate]);

  const getBalanceDisplay = () => {
    if (account.balances) {
      return activeCurrencies
        .filter(c => account.balances?.[c] !== undefined && account.balances![c] !== 0)
        .map(c => `${getCurrencySymbol(c)} ${(account.balances![c] || 0).toLocaleString("en-US")}`)
        .join("  |  ") || "0";
    }
    return `${getCurrencySymbol(account.currency || "USD")} ${(account.balance || 0).toLocaleString("en-US")}`;
  };

  const totalDebit = filteredEntries.reduce((s, e) => s + e.debit, 0);
  const totalCredit = filteredEntries.reduce((s, e) => s + e.credit, 0);
  const dominantCurrency = filterCurrency !== "all" ? filterCurrency : (account.currency || "USD");

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const sym = getCurrencySymbol(dominantCurrency);
    const dateRangeText = (fromDate || toDate)
      ? `الفترة: ${fromDate || "البداية"} — ${toDate || "الآن"}`
      : "جميع الفترات";
    const filterTypeText = filterType !== "all"
      ? (ALL_TX_TYPES.find(t => t.key === filterType)?.label || "")
      : "";

    const rowsHtml = filteredEntries.map((e, i) => {
      const eSym = getCurrencySymbol(e.currency);
      const balanceColor = e.balance < 0 ? "color:#EF4444" : "color:#0C7A66";
      return `<tr${e.isCancelled ? ' class="cancelled"' : ""}>
        <td style="text-align:center;color:#888;font-size:12px">${i + 1}</td>
        <td style="white-space:nowrap">${e.date}</td>
        <td><span class="badge">${e.typeBadge}</span></td>
        <td style="color:#10B981;text-align:center;font-weight:600">${e.credit > 0 ? `${eSym} ${e.credit.toLocaleString("en-US")}` : "-"}</td>
        <td style="color:#EF4444;text-align:center;font-weight:600">${e.debit > 0 ? `${eSym} ${e.debit.toLocaleString("en-US")}` : "-"}</td>
        <td style="font-weight:700;text-align:center;${balanceColor}">${eSym} ${e.balance.toLocaleString("en-US")}</td>
        <td style="color:#444;font-size:13px">${e.description || "-"}</td>
      </tr>`;
    }).join("");

    const html = `<html dir="rtl"><head><meta charset="utf-8"/>
      <link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700&display=swap" rel="stylesheet"/>
      <style>
        *{box-sizing:border-box}
        body{font-family:Tajawal,Arial,sans-serif;direction:rtl;margin:0;padding:24px;background:#fff;color:#1A1A1A}
        .header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0C7A66;padding-bottom:16px;margin-bottom:16px}
        .header-title{font-size:22px;font-weight:700;color:#0C7A66;margin:0}
        .header-sub{font-size:14px;color:#555;margin-top:4px}
        .meta-grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:10px;margin-bottom:16px}
        .meta-card{background:#F0F7F5;border-radius:8px;padding:10px 14px}
        .meta-label{font-size:11px;color:#777;margin-bottom:2px}
        .meta-value{font-size:14px;font-weight:700;color:#1A1A1A}
        table{width:100%;border-collapse:collapse;font-size:13px}
        thead tr{background:#0C7A66}
        thead th{color:#fff;padding:10px 12px;text-align:right;font-weight:600;font-size:13px}
        thead th:nth-child(1){text-align:center;width:42px}
        tbody tr:nth-child(even){background:#F8FAFA}
        tbody tr:hover{background:#E8F5F1}
        td{padding:9px 12px;border-bottom:1px solid #E8EEEC;vertical-align:middle}
        td.num{text-align:center}
        .badge{background:#E6F4F1;color:#0C7A66;border-radius:12px;padding:2px 10px;font-size:12px;font-weight:600;white-space:nowrap}
        .cancelled{opacity:0.45}
        tfoot tr{background:#E8F5F1}
        tfoot td{padding:10px 12px;font-weight:700;border-top:2px solid #0C7A66}
        .footer{margin-top:20px;text-align:center;font-size:11px;color:#aaa}
        @media print{body{padding:10px}.header-title{font-size:18px}}
      </style>
      </head><body>
      <div class="header">
        <div>
          <p class="header-title">كشف الحساب</p>
          <p class="header-sub">${account.name}${account.phone ? " | " + account.phone : ""}</p>
        </div>
        <div style="text-align:left;font-size:12px;color:#777">
          <div>${new Date().toLocaleDateString("en-GB")}</div>
          <div>${dateRangeText}</div>
          ${filterTypeText ? `<div>نوع: ${filterTypeText}</div>` : ""}
        </div>
      </div>
      <div class="meta-grid">
        <div class="meta-card">
          <div class="meta-label">الرصيد الحالي</div>
          <div class="meta-value">${getBalanceDisplay()}</div>
        </div>
        <div class="meta-card">
          <div class="meta-label">إجمالي المدين</div>
          <div class="meta-value" style="color:#EF4444">${sym} ${totalDebit.toLocaleString("en-US")}</div>
        </div>
        <div class="meta-card">
          <div class="meta-label">إجمالي الدائن</div>
          <div class="meta-value" style="color:#10B981">${sym} ${totalCredit.toLocaleString("en-US")}</div>
        </div>
      </div>
      <table>
        <thead><tr>
          <th style="text-align:center">#</th>
          <th>التاريخ</th>
          <th>نوع القيد</th>
          <th style="text-align:center">دائن</th>
          <th style="text-align:center">مدين</th>
          <th style="text-align:center">الرصيد</th>
          <th>التفاصيل</th>
        </tr></thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot><tr>
          <td colspan="3">الإجمالي (${filteredEntries.length} حركة)</td>
          <td style="text-align:center;color:#10B981">${sym} ${totalCredit.toLocaleString("en-US")}</td>
          <td style="text-align:center;color:#EF4444">${sym} ${totalDebit.toLocaleString("en-US")}</td>
          <td colspan="2"></td>
        </tr></tfoot>
      </table>
      <div class="footer">تم إنشاء هذا الكشف بتاريخ ${new Date().toLocaleDateString("ar-IQ")}</div>
      </body></html>`;
    const win = window.open("", "_blank");
    if (win) { win.document.write(html); win.document.close(); win.print(); }
  };

  const selectedTypeLabel = ALL_TX_TYPES.find(t => t.key === filterType)?.label || "الكل";

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.backRow}>
        <View style={styles.backActions}>
          <Pressable style={styles.printBtn} onPress={handlePrint}>
            <Feather name="printer" size={15} color="#fff" />
            <Text style={styles.printBtnText}>طباعة</Text>
          </Pressable>
          <Pressable style={styles.backBtn} onPress={onBack}>
            <Feather name="chevron-right" size={18} color={WebColors.primary} />
            <Text style={styles.backText}>العودة</Text>
          </Pressable>
        </View>
        <Text style={styles.pageTitle}>كشف الحساب</Text>
      </View>

      <GlassCard style={styles.statementHeader}>
        <View style={styles.statHeaderLeft}>
          <Text style={styles.statAccountName}>{account.name}</Text>
          <Text style={styles.statBalance}>{getBalanceDisplay()}</Text>
        </View>
        <View style={styles.statHeaderBadge}>
          <Text style={styles.statHeaderBadgeText}>{filteredEntries.length} حركة</Text>
        </View>
      </GlassCard>

      {/* ── Filters ── */}
      <GlassCard style={styles.filtersCard}>
        {/* Currency filter */}
        <View style={styles.filterSection}>
          <Text style={styles.filterLabel}>العملة</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterChipsRow}>
            <Pressable style={[styles.filterChip, filterCurrency === "all" && styles.filterChipActive]} onPress={() => setFilterCurrency("all")}>
              <Text style={[styles.filterChipText, filterCurrency === "all" && styles.filterChipTextActive]}>الكل</Text>
            </Pressable>
            {activeCurrencies.map(c => (
              <Pressable key={c} style={[styles.filterChip, filterCurrency === c && styles.filterChipActive]} onPress={() => setFilterCurrency(c)}>
                <Text style={[styles.filterChipText, filterCurrency === c && styles.filterChipTextActive]}>{c}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Date + Type row */}
        <View style={styles.filterRow2}>
          <View style={styles.filterDateGroup}>
            <Text style={styles.filterLabel}>من تاريخ</Text>
            <TextInput
              style={styles.dateInput} placeholder="YYYY-MM-DD"
              placeholderTextColor={WebColors.text.muted}
              value={fromDate} onChangeText={setFromDate}
            />
          </View>
          <View style={styles.filterDateGroup}>
            <Text style={styles.filterLabel}>إلى تاريخ</Text>
            <TextInput
              style={styles.dateInput} placeholder="YYYY-MM-DD"
              placeholderTextColor={WebColors.text.muted}
              value={toDate} onChangeText={setToDate}
            />
          </View>
          <View style={styles.filterDateGroup}>
            <Text style={styles.filterLabel}>نوع الحركة</Text>
            <Pressable style={styles.typeDropBtn} onPress={() => setTypeDropOpen(!typeDropOpen)}>
              <Text style={styles.typeDropText}>{selectedTypeLabel}</Text>
              <Feather name={typeDropOpen ? "chevron-up" : "chevron-down"} size={14} color={WebColors.text.muted} />
            </Pressable>
            {typeDropOpen && (
              <View style={styles.typeDropList}>
                {ALL_TX_TYPES.map(t => (
                  <Pressable key={t.key} style={[styles.typeDropItem, filterType === t.key && styles.typeDropItemActive]} onPress={() => { setFilterType(t.key); setTypeDropOpen(false); }}>
                    <Text style={[styles.typeDropItemText, filterType === t.key && styles.typeDropItemTextActive]}>{t.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          {(fromDate || toDate || filterType !== "all") && (
            <Pressable style={styles.clearBtn} onPress={() => { setFromDate(""); setToDate(""); setFilterType("all"); }}>
              <Feather name="x" size={14} color={WebColors.accent.error} />
              <Text style={styles.clearBtnText}>مسح</Text>
            </Pressable>
          )}
        </View>
      </GlassCard>

      {loading ? (
        <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>
      ) : (
        <GlassCard style={styles.statTable}>
          {/* Table Header */}
          <View style={styles.statTableHeader}>
            <Text style={[styles.statTh, { flex: 1.4 }]}>التاريخ</Text>
            <Text style={[styles.statTh, { flex: 1.6 }]}>نوع الحركة</Text>
            <Text style={[styles.statTh, { flex: 3 }]}>التفاصيل</Text>
            <Text style={[styles.statTh, { flex: 1.5, color: WebColors.accent.error }]}>مدين</Text>
            <Text style={[styles.statTh, { flex: 1.5, color: WebColors.accent.success }]}>دائن</Text>
            <Text style={[styles.statTh, { flex: 1.5 }]}>الرصيد</Text>
          </View>

          {filteredEntries.length > 0 ? (
            <>
              {filteredEntries.map((entry, i) => {
                const sym = getCurrencySymbol(entry.currency);
                const isLast = i === filteredEntries.length - 1;
                return (
                  <View key={entry.id} style={[styles.statRow, !isLast && styles.statRowBorder, entry.isCancelled && { opacity: 0.5 }]}>
                    <Text style={[styles.statCell, { flex: 1.4 }]}>{entry.date}</Text>
                    <View style={{ flex: 1.6 }}>
                      <View style={styles.txTypeBadge}>
                        <Text style={styles.txTypeText} numberOfLines={1}>{entry.typeBadge}</Text>
                      </View>
                    </View>
                    <Text style={[styles.statCell, { flex: 3 }]} numberOfLines={2}>{entry.description || "-"}</Text>
                    <Text style={[styles.statCellNum, { flex: 1.5, color: entry.debit > 0 ? WebColors.accent.error : WebColors.text.muted }]}>
                      {entry.debit > 0 ? `${sym} ${entry.debit.toLocaleString("en-US")}` : "-"}
                    </Text>
                    <Text style={[styles.statCellNum, { flex: 1.5, color: entry.credit > 0 ? WebColors.accent.success : WebColors.text.muted }]}>
                      {entry.credit > 0 ? `${sym} ${entry.credit.toLocaleString("en-US")}` : "-"}
                    </Text>
                    <Text style={[styles.statCellNum, { flex: 1.5, color: entry.balance < 0 ? WebColors.accent.error : WebColors.primary, fontWeight: "700" }]}>
                      {`${sym} ${entry.balance.toLocaleString("en-US")}`}
                    </Text>
                  </View>
                );
              })}
              {/* Totals Row */}
              <View style={styles.statTotalsRow}>
                <Text style={[styles.statTh, { flex: 1.4 }]}>الإجمالي</Text>
                <View style={{ flex: 1.6 + 3 }} />
                <Text style={[styles.statCellNum, { flex: 1.5, color: WebColors.accent.error, fontWeight: "700" }]}>
                  {`${getCurrencySymbol(dominantCurrency)} ${totalDebit.toLocaleString("en-US")}`}
                </Text>
                <Text style={[styles.statCellNum, { flex: 1.5, color: WebColors.accent.success, fontWeight: "700" }]}>
                  {`${getCurrencySymbol(dominantCurrency)} ${totalCredit.toLocaleString("en-US")}`}
                </Text>
                <View style={{ flex: 1.5 }} />
              </View>
            </>
          ) : (
            <View style={styles.emptyState}>
              <Feather name="file-text" size={40} color={WebColors.text.muted} />
              <Text style={styles.emptyText}>لا توجد حركات</Text>
            </View>
          )}
        </GlassCard>
      )}
    </ScrollView>
  );
}

function FilterChip({ label, isActive, onPress }: { label: string; isActive: boolean; onPress: () => void }) {
  const [isHovered, setIsHovered] = useState(false);
  return (
    <Pressable style={[styles.filterChip, isActive && styles.filterChipActive, isHovered && !isActive && styles.filterChipHovered]}
      onPress={onPress} onHoverIn={() => setIsHovered(true)} onHoverOut={() => setIsHovered(false)}>
      <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function AccountRowWeb({ account, settings, isLast, typeIcon, typeColor, onStatement, onEdit }: {
  account: Account; settings: AppSettings | null; isLast: boolean;
  typeIcon: keyof typeof Feather.glyphMap; typeColor: string;
  onStatement: () => void; onEdit: () => void;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const activeCurrencies = settings?.activeCurrencies || ["USD"];

  const getBalanceDisplay = () => {
    if (account.balances) {
      return activeCurrencies
        .filter((c) => account.balances?.[c] !== undefined && account.balances[c] !== 0)
        .map((c) => `${getCurrencySymbol(c)} ${(account.balances?.[c] || 0).toLocaleString("en-US")}`)
        .join(" | ") || "0";
    }
    return `${getCurrencySymbol(account.currency || "USD")} ${(account.balance || 0).toLocaleString("en-US")}`;
  };

  return (
    <View style={[styles.accountRow, !isLast && styles.accountRowBorder, isHovered && styles.accountRowHovered]}
      onPointerEnter={() => setIsHovered(true)} onPointerLeave={() => setIsHovered(false)}>
      <View style={[styles.accountIcon, { backgroundColor: `${typeColor}15` }]}>
        <Feather name={typeIcon} size={20} color={typeColor} />
      </View>
      <View style={styles.accountInfo}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={styles.accountName}>{account.name}</Text>
          {account.isEssential && (
            <View style={styles.essentialBadge}><Text style={styles.essentialText}>أساسي</Text></View>
          )}
        </View>
        <Text style={styles.accountType}>
          {account.type === "client" ? "عميل" : account.type === "supplier" ? "مورد" : account.type === "bank" ? "بنك" : account.type === "cash" ? "صندوق" : "نظام"}
        </Text>
      </View>
      <Text style={styles.accountBalance}>{getBalanceDisplay()}</Text>
      <View style={styles.rowActions}>
        {account.type !== "system" && (
          <Pressable style={styles.editBtn} onPress={onEdit}>
            <Feather name="edit-2" size={14} color={WebColors.text.secondary} />
          </Pressable>
        )}
        <Pressable style={styles.statementBtn} onPress={onStatement}>
          <Feather name="file-text" size={14} color={WebColors.primary} />
          <Text style={styles.statementBtnText}>كشف</Text>
        </Pressable>
      </View>
    </View>
  );
}

const formInputStyle = {
  height: 48, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)",
  borderRadius: 12, paddingHorizontal: 16, fontSize: 15,
  color: WebColors.text.primary, backgroundColor: "#FAFCFB",
} as const;

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", padding: 60 },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: WebSpacing.cardGap },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, textAlign: "right" } as any,
  addButton: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: WebColors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12,
  },
  addButtonText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  searchRow: { marginBottom: WebSpacing.cardGap },
  searchCard: { padding: 16, maxWidth: 400 },
  searchInputContainer: { flexDirection: "row", alignItems: "center", gap: 12 },
  searchInput: { flex: 1, ...WebTypography.body, color: WebColors.text.primary, textAlign: "right" } as any,
  filterRow: { flexDirection: "row", gap: 12, marginBottom: WebSpacing.cardGap, flexWrap: "wrap" },
  filterChipHovered: { backgroundColor: WebColors.primarySoft },
  accountsCard: { padding: 0, overflow: "hidden" },
  accountRow: { flexDirection: "row", alignItems: "center", padding: 20, gap: 16 },
  accountRowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0, 0, 0, 0.06)" },
  accountRowHovered: { backgroundColor: WebColors.primarySoft },
  accountIcon: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  accountInfo: { flex: 1 },
  accountName: { ...WebTypography.body, color: WebColors.text.primary, fontWeight: "600", marginBottom: 2 } as any,
  accountType: { ...WebTypography.caption, color: WebColors.text.secondary } as any,
  accountBalance: { ...WebTypography.body, color: WebColors.primary, fontWeight: "600" } as any,
  rowActions: { flexDirection: "row", gap: 8 },
  editBtn: {
    width: 34, height: 34, borderRadius: 9, alignItems: "center", justifyContent: "center",
    backgroundColor: WebColors.glass.background, borderWidth: 1, borderColor: WebColors.glass.border,
  },
  statementBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10,
    backgroundColor: WebColors.primarySoft, borderWidth: 1, borderColor: WebColors.glass.border,
  },
  statementBtnText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  emptyState: { alignItems: "center", justifyContent: "center", padding: 60 },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted, marginTop: 16 } as any,
  essentialBadge: { backgroundColor: WebColors.primarySoft, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  essentialText: { fontSize: 10, color: WebColors.primary, fontWeight: "700" },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  typeBtn: {
    paddingHorizontal: 16, paddingVertical: 9, borderRadius: 10,
    borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", backgroundColor: "#FAFCFB",
  },
  typeBtnActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  typeBtnText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  typeBtnTextActive: { color: "#fff" },
  currencyTag: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20,
    borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", backgroundColor: "#FAFCFB",
  },
  currencyTagActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  currencyTagText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  currencyTagTextActive: { color: "#fff" },
  backRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  backActions: { flexDirection: "row", gap: 10, alignItems: "center" },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  backText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  printBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: WebColors.primary, paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10,
  },
  printBtnText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  statementHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: 24, marginBottom: WebSpacing.cardGap,
  },
  statHeaderLeft: { flex: 1 },
  statAccountName: { ...WebTypography.sectionHeading, color: WebColors.text.primary, marginBottom: 6, textAlign: "right" } as any,
  statBalance: { ...WebTypography.body, color: WebColors.primary, fontWeight: "700", textAlign: "right" } as any,
  statHeaderBadge: {
    backgroundColor: WebColors.primarySoft, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 8,
  },
  statHeaderBadgeText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "700" } as any,
  filtersCard: { padding: 20, marginBottom: WebSpacing.cardGap },
  filterSection: { marginBottom: 16 },
  filterLabel: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "700", marginBottom: 8, textAlign: "right" } as any,
  filterChipsRow: { flexDirection: "row", gap: 8 },
  filterChip: { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, backgroundColor: WebColors.glass.background, borderWidth: 1, borderColor: WebColors.glass.border },
  filterChipActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  filterChipText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "500" } as any,
  filterChipTextActive: { color: "#fff" },
  filterRow2: { flexDirection: "row", alignItems: "flex-end", gap: 16, flexWrap: "wrap" },
  filterDateGroup: { flex: 1, minWidth: 160 },
  dateInput: {
    height: 40, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.2)", borderRadius: 10,
    paddingHorizontal: 12, fontSize: 13, color: WebColors.text.primary, backgroundColor: "#FAFCFB", textAlign: "right",
  },
  typeDropBtn: {
    height: 40, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.2)", borderRadius: 10,
    paddingHorizontal: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    backgroundColor: "#FAFCFB",
  },
  typeDropText: { ...WebTypography.caption, color: WebColors.text.primary } as any,
  typeDropList: {
    marginTop: 4, borderWidth: 1, borderColor: WebColors.glass.border,
    borderRadius: 10, backgroundColor: "#fff", overflow: "hidden",
  },
  typeDropItem: { paddingHorizontal: 14, paddingVertical: 10 },
  typeDropItemActive: { backgroundColor: WebColors.primarySoft },
  typeDropItemText: { ...WebTypography.caption, color: WebColors.text.secondary } as any,
  typeDropItemTextActive: { color: WebColors.primary, fontWeight: "700" },
  clearBtn: {
    flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 12, paddingVertical: 7,
    borderRadius: 10, borderWidth: 1, borderColor: "rgba(239,68,68,0.2)", backgroundColor: "rgba(239,68,68,0.05)",
    alignSelf: "flex-end", marginBottom: 1,
  },
  clearBtnText: { ...WebTypography.caption, color: WebColors.accent.error, fontWeight: "600" } as any,
  statTable: { padding: 0, overflow: "hidden" },
  statTableHeader: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(12,122,102,0.06)", paddingHorizontal: 20, paddingVertical: 12,
  },
  statTh: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "700", textAlign: "right" } as any,
  statRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14 },
  statRowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)" },
  statTotalsRow: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14,
    backgroundColor: "rgba(12,122,102,0.05)", borderTopWidth: 1.5, borderTopColor: "rgba(12,122,102,0.15)",
  },
  statCell: { ...WebTypography.caption, color: WebColors.text.secondary, textAlign: "right" } as any,
  statCellBold: { ...WebTypography.caption, color: WebColors.text.primary, fontWeight: "600", textAlign: "right" } as any,
  statCellNum: { ...WebTypography.caption, color: WebColors.text.primary, fontWeight: "600", textAlign: "right" } as any,
  txTypeBadge: { backgroundColor: WebColors.primarySoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" },
  txTypeText: { ...WebTypography.caption, color: WebColors.primary, fontSize: 11 } as any,
});
