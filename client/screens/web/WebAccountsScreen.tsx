import React, { useState, useCallback, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator, Switch } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { WebFormModal, FormRow, SaveButton, CurrencySelect } from "../../components/web/WebFormModal";
import { getAccounts, getSettings, AppSettings, getTransactionsForAccount, saveAccount, updateAccount, generateId } from "../../lib/storage";
import { Account, Transaction, getCurrencySymbol } from "../../types/transaction";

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
    const txns = await getTransactionsForAccount(account.id);
    setStatementTxns(txns.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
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

function StatementView({
  account, transactions, loading, settings, onBack,
}: {
  account: Account; transactions: Transaction[];
  loading: boolean; settings: AppSettings | null; onBack: () => void;
}) {
  const activeCurrencies = settings?.activeCurrencies || ["USD", "IQD"];

  const getBalanceDisplay = () => {
    if (account.balances) {
      return activeCurrencies
        .filter((c) => account.balances?.[c] !== undefined && account.balances[c] !== 0)
        .map((c) => `${getCurrencySymbol(c)} ${(account.balances?.[c] || 0).toLocaleString("en-US")}`)
        .join("  |  ") || "0";
    }
    return `${getCurrencySymbol(account.currency || "USD")} ${(account.balance || 0).toLocaleString("en-US")}`;
  };

  const getTxLabel = (tx: Transaction) => {
    const map: Record<string, string> = {
      transfer: "حوالة واردة", outgoing_transfer: "حوالة صادرة", bank_deposit: "إيداع بنكي",
      journal_entry: "قيد مزدوج", accounting_entry: "قيد محاسبي", receipt: "قبض",
      payment: "صرف", currency_exchange: "صرف عملات",
    };
    return map[tx.type] || tx.type;
  };

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const rowsHtml = transactions.map(tx => {
      const isDebit = tx.accountId === account.id;
      const amtStr = `${getCurrencySymbol(tx.currency)} ${tx.amount.toLocaleString("en-US")}`;
      return `<tr>
        <td>${new Date(tx.createdAt).toLocaleDateString("en-GB")}</td>
        <td>${getTxLabel(tx)}</td>
        <td>${tx.notes || ""}</td>
        <td style="color:${isDebit ? "#EF4444" : "#10B981"}">${isDebit ? amtStr : ""}</td>
        <td style="color:${isDebit ? "#EF4444" : "#10B981"}">${!isDebit ? amtStr : ""}</td>
      </tr>`;
    }).join("");
    const html = `<html dir="rtl"><head><meta charset="utf-8"/>
      <style>body{font-family:Tajawal,Arial,sans-serif;direction:rtl;margin:20px}
      table{width:100%;border-collapse:collapse;margin-top:20px}
      th{background:#0C7A66;color:#fff;padding:10px}td{padding:8px 10px;border-bottom:1px solid #eee}
      h2{color:#0C7A66}</style>
      <link href="https://fonts.googleapis.com/css2?family=Tajawal&display=swap" rel="stylesheet"/>
      </head><body>
      <h2>كشف حساب: ${account.name}</h2>
      <p>الرصيد الحالي: ${getBalanceDisplay()}</p>
      <table><thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>مدين</th><th>دائن</th></tr></thead>
      <tbody>${rowsHtml}</tbody></table></body></html>`;
    const win = window.open("", "_blank");
    if (win) { win.document.write(html); win.document.close(); win.print(); }
  };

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
          <Text style={styles.statHeaderBadgeText}>{transactions.length} حركة</Text>
        </View>
      </GlassCard>

      {loading ? (
        <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>
      ) : (
        <GlassCard style={styles.statTable}>
          <View style={styles.statTableHeader}>
            <Text style={[styles.statTh, { flex: 1.5 }]}>التاريخ</Text>
            <Text style={[styles.statTh, { flex: 2 }]}>النوع</Text>
            <Text style={[styles.statTh, { flex: 3 }]}>البيان</Text>
            <Text style={[styles.statTh, { flex: 1.5 }]}>مدين</Text>
            <Text style={[styles.statTh, { flex: 1.5 }]}>دائن</Text>
          </View>
          {transactions.length > 0 ? (
            transactions.map((tx, i) => {
              const isDebit = tx.accountId === account.id || tx.type === "payment";
              const amtStr = `${getCurrencySymbol(tx.currency)} ${tx.amount.toLocaleString("en-US")}`;
              return (
                <View key={tx.id} style={[styles.statRow, i < transactions.length - 1 && styles.statRowBorder]}>
                  <Text style={[styles.statCell, { flex: 1.5 }]}>
                    {new Date(tx.createdAt).toLocaleDateString("en-GB")}
                  </Text>
                  <View style={{ flex: 2 }}>
                    <View style={styles.txTypeBadge}>
                      <Text style={styles.txTypeText}>{getTxLabel(tx)}</Text>
                    </View>
                  </View>
                  <Text style={[styles.statCell, { flex: 3 }]} numberOfLines={1}>{tx.notes || "-"}</Text>
                  <Text style={[styles.statCellBold, { flex: 1.5, color: isDebit ? WebColors.accent.error : WebColors.text.muted }]}>
                    {isDebit ? amtStr : "-"}
                  </Text>
                  <Text style={[styles.statCellBold, { flex: 1.5, color: !isDebit ? WebColors.accent.success : WebColors.text.muted }]}>
                    {!isDebit ? amtStr : "-"}
                  </Text>
                </View>
              );
            })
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
  filterChip: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 24, backgroundColor: WebColors.glass.background, borderWidth: 1, borderColor: WebColors.glass.border },
  filterChipActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  filterChipHovered: { backgroundColor: WebColors.primarySoft },
  filterChipText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "500" } as any,
  filterChipTextActive: { color: "#FFFFFF" },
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
  statTable: { padding: 0, overflow: "hidden" },
  statTableHeader: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(12,122,102,0.06)", paddingHorizontal: 20, paddingVertical: 12,
  },
  statTh: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "700", textAlign: "right" } as any,
  statRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14 },
  statRowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)" },
  statCell: { ...WebTypography.caption, color: WebColors.text.secondary, textAlign: "right" } as any,
  statCellBold: { ...WebTypography.caption, color: WebColors.text.primary, fontWeight: "600", textAlign: "right" } as any,
  txTypeBadge: { backgroundColor: WebColors.primarySoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3, alignSelf: "flex-start" },
  txTypeText: { ...WebTypography.caption, color: WebColors.primary, fontSize: 11 } as any,
});
