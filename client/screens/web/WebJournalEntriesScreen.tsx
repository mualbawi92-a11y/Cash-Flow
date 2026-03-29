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
  updateAccountCurrencyBalance, recalculateAllBalances, getSystemAccount,
} from "../../lib/storage";
import { Transaction, Account, JournalLine, CommissionType, getCurrencySymbol, parseAmountInput, formatAmountInput } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const COMM_TYPES = [
  { key: "none", label: "بدون" },
  { key: "earned", label: "محصّلة" },
  { key: "paid", label: "علينا" },
];

interface LineItem {
  id: string;
  accountId: string | null;
  accountName: string;
  debit: string;
  credit: string;
  description: string;
}

const createEmptyLine = (): LineItem => ({
  id: generateId(),
  accountId: null,
  accountName: "",
  debit: "",
  credit: "",
  description: "",
});

export default function WebJournalEntriesScreen({ onNavigate }: Props) {
  const [activeTab, setActiveTab] = useState<"double" | "accounting">("double");
  const [entries, setEntries] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [accounts, setAccounts] = useState<Account[]>([]);

  const [doubleModalOpen, setDoubleModalOpen] = useState(false);
  const [accountingModalOpen, setAccountingModalOpen] = useState(false);

  const [jAmount, setJAmount] = useState("");
  const [jCurrency, setJCurrency] = useState("USD");
  const [jFromId, setJFromId] = useState<string | null>(null);
  const [jFromName, setJFromName] = useState("");
  const [jToId, setJToId] = useState<string | null>(null);
  const [jToName, setJToName] = useState("");
  const [jDebitComm, setJDebitComm] = useState<CommissionType>("none");
  const [jDebitCommAmt, setJDebitCommAmt] = useState("");
  const [jCreditComm, setJCreditComm] = useState<CommissionType>("none");
  const [jCreditCommAmt, setJCreditCommAmt] = useState("");
  const [jNotes, setJNotes] = useState("");
  const [jSaving, setJSaving] = useState(false);

  const [aCurrency, setACurrency] = useState("IQD");
  const [aNotes, setANotes] = useState("");
  const [aLines, setALines] = useState<LineItem[]>([createEmptyLine(), createEmptyLine(), createEmptyLine(), createEmptyLine()]);
  const [aPickerOpen, setAPickerOpen] = useState<number | null>(null);
  const [aPickerSearch, setAPickerSearch] = useState("");
  const [aSaving, setASaving] = useState(false);

  const loadData = useCallback(async () => {
    const [txns, accts] = await Promise.all([getTransactions(), getAccounts()]);
    setEntries(txns.filter(t => t.type === "journal_entry" || t.type === "accounting_entry"));
    setAccounts(accts);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredEntries = entries.filter(e =>
    activeTab === "double" ? e.type === "journal_entry" : e.type === "accounting_entry"
  );

  const resetDoubleForm = () => {
    setJAmount(""); setJCurrency("USD");
    setJFromId(null); setJFromName(""); setJToId(null); setJToName("");
    setJDebitComm("none"); setJDebitCommAmt(""); setJCreditComm("none"); setJCreditCommAmt("");
    setJNotes("");
  };

  const handleDoubleSubmit = async () => {
    const amountVal = parseFloat(parseAmountInput(jAmount));
    if (!jAmount || isNaN(amountVal) || amountVal <= 0) { alert("الرجاء إدخال مبلغ صحيح"); return; }
    if (!jFromId) { alert("الرجاء اختيار الحساب المدين"); return; }
    if (!jToId) { alert("الرجاء اختيار الحساب الدائن"); return; }
    if (jFromId === jToId) { alert("لا يمكن اختيار نفس الحساب"); return; }
    const debitCommAmt = parseFloat(parseAmountInput(jDebitCommAmt)) || 0;
    const creditCommAmt = parseFloat(parseAmountInput(jCreditCommAmt)) || 0;
    if (jDebitComm !== "none" && debitCommAmt <= 0) { alert("الرجاء إدخال مبلغ عمولة المدين"); return; }
    if (jCreditComm !== "none" && creditCommAmt <= 0) { alert("الرجاء إدخال مبلغ عمولة الدائن"); return; }

    setJSaving(true);
    try {
      const hasComm = (jDebitComm !== "none" && debitCommAmt > 0) || (jCreditComm !== "none" && creditCommAmt > 0);
      const transactionId = generateId();

      if (!hasComm) {
        await saveTransaction({
          id: transactionId,
          type: "journal_entry",
          amount: amountVal,
          currency: jCurrency,
          accountId: jFromId,
          accountName: jFromName,
          toAccountId: jToId,
          toAccountName: jToName,
          notes: jNotes.trim() || undefined,
          status: "completed",
          createdAt: new Date().toISOString(),
        });
        await updateAccountCurrencyBalance(jFromId, jCurrency, -amountVal);
        await updateAccountCurrencyBalance(jToId, jCurrency, amountVal);
      } else {
        const [sysEarned, sysPaid] = await Promise.all([
          getSystemAccount("commission_earned"),
          getSystemAccount("commission_paid"),
        ]);
        const journalLines: JournalLine[] = [
          { accountId: jFromId, accountName: jFromName, debit: amountVal, credit: 0, description: "مدين" },
          { accountId: jToId, accountName: jToName, debit: 0, credit: amountVal, description: "دائن" },
        ];
        if (jDebitComm === "earned" && debitCommAmt > 0 && sysEarned) {
          journalLines.push({ accountId: jFromId, accountName: jFromName, debit: debitCommAmt, credit: 0, description: "عمولة محصلة" });
          journalLines.push({ accountId: sysEarned.id, accountName: sysEarned.name, debit: 0, credit: debitCommAmt, description: "عمولة محققة" });
        } else if (jDebitComm === "paid" && debitCommAmt > 0 && sysPaid) {
          journalLines.push({ accountId: sysPaid.id, accountName: sysPaid.name, debit: debitCommAmt, credit: 0, description: "عمولة مدفوعة" });
          journalLines.push({ accountId: jFromId, accountName: jFromName, debit: 0, credit: debitCommAmt, description: "عمولة علينا" });
        }
        if (jCreditComm === "earned" && creditCommAmt > 0 && sysEarned) {
          journalLines.push({ accountId: jToId, accountName: jToName, debit: creditCommAmt, credit: 0, description: "عمولة محصلة" });
          journalLines.push({ accountId: sysEarned.id, accountName: sysEarned.name, debit: 0, credit: creditCommAmt, description: "عمولة محققة" });
        } else if (jCreditComm === "paid" && creditCommAmt > 0 && sysPaid) {
          journalLines.push({ accountId: sysPaid.id, accountName: sysPaid.name, debit: creditCommAmt, credit: 0, description: "عمولة مدفوعة" });
          journalLines.push({ accountId: jToId, accountName: jToName, debit: 0, credit: creditCommAmt, description: "عمولة علينا" });
        }
        await saveTransaction({
          id: transactionId, type: "journal_entry", amount: amountVal, currency: jCurrency,
          accountId: jFromId, accountName: jFromName, toAccountId: jToId, toAccountName: jToName,
          journalLines, notes: jNotes.trim() || undefined, status: "completed", createdAt: new Date().toISOString(),
        });
        for (const line of journalLines) {
          await updateAccountCurrencyBalance(line.accountId, jCurrency, line.credit - line.debit);
        }
      }
      await recalculateAllBalances();
      setDoubleModalOpen(false);
      resetDoubleForm();
      await loadData();
    } catch (e) { alert("حدث خطأ أثناء الحفظ"); }
    finally { setJSaving(false); }
  };

  const aTotalDebit = aLines.reduce((s, l) => s + (parseFloat(parseAmountInput(l.debit)) || 0), 0);
  const aTotalCredit = aLines.reduce((s, l) => s + (parseFloat(parseAmountInput(l.credit)) || 0), 0);
  const aDiff = Math.abs(aTotalDebit - aTotalCredit);

  const resetAccountingForm = () => {
    setACurrency("IQD"); setANotes("");
    setALines([createEmptyLine(), createEmptyLine(), createEmptyLine(), createEmptyLine()]);
  };

  const updateALine = (i: number, field: keyof LineItem, value: string) => {
    const updated = [...aLines];
    if (field === "debit" || field === "credit") {
      updated[i] = { ...updated[i], [field]: formatAmountInput(value) };
      if (field === "debit" && value && parseFloat(parseAmountInput(value)) > 0) updated[i].credit = "";
      if (field === "credit" && value && parseFloat(parseAmountInput(value)) > 0) updated[i].debit = "";
    } else {
      updated[i] = { ...updated[i], [field]: value };
    }
    setALines(updated);
  };

  const handleAccountingSubmit = async () => {
    const validLines = aLines.filter(l => l.accountId && ((parseFloat(parseAmountInput(l.debit)) || 0) > 0 || (parseFloat(parseAmountInput(l.credit)) || 0) > 0));
    if (validLines.length < 2) { alert("الرجاء إدخال بندين على الأقل"); return; }
    if (aDiff > 0.001) { alert("إجمالي المدين لا يساوي إجمالي الدائن"); return; }

    setASaving(true);
    try {
      const journalLines: JournalLine[] = validLines.map(l => ({
        accountId: l.accountId!,
        accountName: l.accountName,
        debit: parseFloat(parseAmountInput(l.debit)) || 0,
        credit: parseFloat(parseAmountInput(l.credit)) || 0,
        description: l.description.trim() || undefined,
      }));
      await saveTransaction({
        id: generateId(), type: "accounting_entry", amount: aTotalDebit, currency: aCurrency,
        journalLines, notes: aNotes.trim() || undefined, status: "completed", createdAt: new Date().toISOString(),
      });
      for (const line of journalLines) {
        const net = line.credit - line.debit;
        if (net !== 0) await updateAccountCurrencyBalance(line.accountId, aCurrency, net);
      }
      await recalculateAllBalances();
      setAccountingModalOpen(false);
      resetAccountingForm();
      await loadData();
    } catch (e) { alert("حدث خطأ أثناء الحفظ"); }
    finally { setASaving(false); }
  };

  const filteredPickerAccounts = aPickerSearch
    ? accounts.filter(a => a.name.includes(aPickerSearch))
    : accounts;

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <Pressable
          style={styles.addButton}
          onPress={() => { if (activeTab === "double") { resetDoubleForm(); setDoubleModalOpen(true); } else { resetAccountingForm(); setAccountingModalOpen(true); } }}
        >
          <Feather name="plus" size={18} color="#fff" />
          <Text style={styles.addButtonText}>{activeTab === "double" ? "قيد مزدوج" : "قيد محاسبي"}</Text>
        </Pressable>
        <Text style={styles.pageTitle}>القيود</Text>
      </View>

      <View style={styles.tabRow}>
        <Pressable
          style={[styles.tab, activeTab === "double" && styles.tabActive]}
          onPress={() => setActiveTab("double")}
        >
          <Feather name="git-branch" size={15} color={activeTab === "double" ? "#fff" : WebColors.text.secondary} />
          <Text style={[styles.tabText, activeTab === "double" && styles.tabTextActive]}>القيد المزدوج</Text>
        </Pressable>
        <Pressable
          style={[styles.tab, activeTab === "accounting" && styles.tabActive]}
          onPress={() => setActiveTab("accounting")}
        >
          <Feather name="list" size={15} color={activeTab === "accounting" ? "#fff" : WebColors.text.secondary} />
          <Text style={[styles.tabText, activeTab === "accounting" && styles.tabTextActive]}>القيود المحاسبية</Text>
        </Pressable>
      </View>

      <GlassCard style={styles.tableCard}>
        {filteredEntries.length > 0 ? (
          filteredEntries.map((entry, index) => (
            <EntryRowWeb key={entry.id} transaction={entry} isLast={index === filteredEntries.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="book" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>{activeTab === "double" ? "لا توجد قيود مزدوجة" : "لا توجد قيود محاسبية"}</Text>
          </View>
        )}
      </GlassCard>

      {/* قيد مزدوج modal */}
      <WebFormModal visible={doubleModalOpen} title="قيد مزدوج" onClose={() => { setDoubleModalOpen(false); resetDoubleForm(); }}>
        <FormRow label="المبلغ والعملة">
          <View style={{ flexDirection: "row", gap: 12 }}>
            <CurrencySelect value={jCurrency} onChange={setJCurrency} />
            <View style={{ flex: 1 }}>
              <TextInput
                style={formInputStyle}
                placeholder="0.00"
                placeholderTextColor={WebColors.text.muted}
                keyboardType="decimal-pad"
                value={jAmount}
                onChangeText={(t) => setJAmount(formatAmountInput(t))}
                textAlign="right"
              />
            </View>
          </View>
        </FormRow>

        <FormRow label="الحساب المدين (من)">
          <AccountPickerField accounts={accounts} selectedId={jFromId}
            onSelect={(id, name) => { setJFromId(id); setJFromName(name); }}
            placeholder="اختر الحساب المدين" />
        </FormRow>

        <FormRow label="الحساب الدائن (إلى)">
          <AccountPickerField accounts={accounts} selectedId={jToId}
            onSelect={(id, name) => { setJToId(id); setJToName(name); }}
            placeholder="اختر الحساب الدائن" />
        </FormRow>

        <FormRow label="عمولة الحساب المدين">
          <ToggleGroup options={COMM_TYPES} value={jDebitComm} onChange={(k) => setJDebitComm(k as CommissionType)} />
        </FormRow>
        {jDebitComm !== "none" && (
          <FormRow label="مبلغ عمولة المدين">
            <TextInput style={formInputStyle} placeholder="0.00" placeholderTextColor={WebColors.text.muted}
              keyboardType="decimal-pad" value={jDebitCommAmt}
              onChangeText={(t) => setJDebitCommAmt(formatAmountInput(t))} textAlign="right" />
          </FormRow>
        )}

        <FormRow label="عمولة الحساب الدائن">
          <ToggleGroup options={COMM_TYPES} value={jCreditComm} onChange={(k) => setJCreditComm(k as CommissionType)} />
        </FormRow>
        {jCreditComm !== "none" && (
          <FormRow label="مبلغ عمولة الدائن">
            <TextInput style={formInputStyle} placeholder="0.00" placeholderTextColor={WebColors.text.muted}
              keyboardType="decimal-pad" value={jCreditCommAmt}
              onChangeText={(t) => setJCreditCommAmt(formatAmountInput(t))} textAlign="right" />
          </FormRow>
        )}

        <FormRow label="ملاحظات (اختياري)">
          <TextInput style={[formInputStyle, { height: 72, textAlignVertical: "top", paddingTop: 12 }]}
            placeholder="أضف ملاحظة..." placeholderTextColor={WebColors.text.muted}
            value={jNotes} onChangeText={setJNotes} multiline textAlign="right" />
        </FormRow>
        <SaveButton onPress={handleDoubleSubmit} loading={jSaving} label="حفظ القيد" />
      </WebFormModal>

      {/* قيود محاسبية modal */}
      <WebFormModal visible={accountingModalOpen} title="قيد محاسبي متعدد" onClose={() => { setAccountingModalOpen(false); resetAccountingForm(); }} width={700}>
        <View style={{ flexDirection: "row", gap: 16, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <Text style={labelStyle}>العملة</Text>
            <CurrencySelect value={aCurrency} onChange={setACurrency} />
          </View>
          <View style={{ flex: 2 }}>
            <Text style={labelStyle}>الوصف العام</Text>
            <TextInput style={formInputStyle} placeholder="وصف القيد..."
              placeholderTextColor={WebColors.text.muted}
              value={aNotes} onChangeText={setANotes} textAlign="right" />
          </View>
        </View>

        <View style={styles.tableHeader}>
          <Text style={[styles.thText, { flex: 2 }]}>الحساب</Text>
          <Text style={[styles.thText, { flex: 1 }]}>مدين</Text>
          <Text style={[styles.thText, { flex: 1 }]}>دائن</Text>
          <Text style={[styles.thText, { flex: 1.5 }]}>بيان</Text>
          <View style={{ width: 32 }} />
        </View>

        {aLines.map((line, i) => (
          <View key={line.id} style={styles.lineRow}>
            <View style={{ flex: 2, zIndex: aPickerOpen === i ? 999 : 1 }}>
              <Pressable
                style={styles.lineAccountBtn}
                onPress={() => { setAPickerOpen(aPickerOpen === i ? null : i); setAPickerSearch(""); }}
              >
                <Text style={[styles.lineAccountText, !line.accountId && { color: WebColors.text.muted }]} numberOfLines={1}>
                  {line.accountId ? line.accountName : "اختر حساباً"}
                </Text>
                <Feather name="chevron-down" size={13} color={WebColors.text.muted} />
              </Pressable>
              {aPickerOpen === i && (
                <View style={styles.lineDropdown}>
                  <TextInput
                    style={styles.lineDropdownSearch}
                    placeholder="بحث..." placeholderTextColor={WebColors.text.muted}
                    value={aPickerSearch} onChangeText={setAPickerSearch}
                    autoFocus textAlign="right"
                  />
                  <ScrollView style={{ maxHeight: 160 }}>
                    {filteredPickerAccounts.map((a) => (
                      <Pressable key={a.id} style={[styles.lineDropdownItem, a.id === line.accountId && styles.lineDropdownItemActive]}
                        onPress={() => {
                          updateALine(i, "accountId", a.id);
                          updateALine(i, "accountName" as any, a.name);
                          const updated = [...aLines];
                          updated[i] = { ...updated[i], accountId: a.id, accountName: a.name };
                          setALines(updated);
                          setAPickerOpen(null);
                        }}>
                        <Text style={[styles.lineDropdownText, a.id === line.accountId && { color: WebColors.primary }]}>{a.name}</Text>
                      </Pressable>
                    ))}
                  </ScrollView>
                </View>
              )}
            </View>
            <TextInput style={[styles.lineInput, { flex: 1 }]} placeholder="0" placeholderTextColor={WebColors.text.muted}
              keyboardType="decimal-pad" value={line.debit} onChangeText={(v) => updateALine(i, "debit", v)} textAlign="center" />
            <TextInput style={[styles.lineInput, { flex: 1 }]} placeholder="0" placeholderTextColor={WebColors.text.muted}
              keyboardType="decimal-pad" value={line.credit} onChangeText={(v) => updateALine(i, "credit", v)} textAlign="center" />
            <TextInput style={[styles.lineInput, { flex: 1.5 }]} placeholder="بيان" placeholderTextColor={WebColors.text.muted}
              value={line.description} onChangeText={(v) => updateALine(i, "description", v)} textAlign="right" />
            <Pressable style={styles.lineRemoveBtn} onPress={() => { if (aLines.length > 2) setALines(aLines.filter((_, idx) => idx !== i)); }}>
              <Feather name="trash-2" size={14} color={aLines.length <= 2 ? WebColors.text.muted : WebColors.accent.error} />
            </Pressable>
          </View>
        ))}

        <Pressable style={styles.addLineBtn} onPress={() => setALines([...aLines, createEmptyLine()])}>
          <Feather name="plus" size={15} color={WebColors.primary} />
          <Text style={styles.addLineBtnText}>إضافة بند</Text>
        </Pressable>

        <View style={styles.totalsRow}>
          <Text style={styles.totalLabel}>إجمالي المدين: <Text style={styles.totalValue}>{aTotalDebit.toLocaleString("en-US")}</Text></Text>
          <Text style={[styles.totalLabel, { marginHorizontal: 16 }]}>إجمالي الدائن: <Text style={styles.totalValue}>{aTotalCredit.toLocaleString("en-US")}</Text></Text>
          <Text style={[styles.totalLabel, { color: aDiff > 0.001 ? WebColors.accent.error : WebColors.accent.success }]}>
            الفرق: <Text style={styles.totalValue}>{aDiff.toLocaleString("en-US")}</Text>
          </Text>
        </View>

        <SaveButton onPress={handleAccountingSubmit} loading={aSaving} label="حفظ القيد المحاسبي" />
      </WebFormModal>
    </ScrollView>
  );
}

function EntryRowWeb({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [isHovered, setIsHovered] = useState(false);
  const isAccounting = transaction.type === "accounting_entry";
  const color = isAccounting ? WebColors.accent.info : WebColors.primary;
  const label = isAccounting ? `قيد محاسبي #${transaction.entryNumber || ""}` : "قيد مزدوج";
  const subtitle = transaction.notes || (transaction.accountName && transaction.toAccountName
    ? `${transaction.accountName} → ${transaction.toAccountName}` : "");

  return (
    <Pressable
      style={[styles.row, !isLast && styles.rowBorder, isHovered && styles.rowHovered]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.rowIcon, { backgroundColor: `${color}15` }]}>
        <Feather name={isAccounting ? "list" : "git-branch"} size={20} color={color} />
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowTitle}>{label}</Text>
        <Text style={styles.rowSubtitle}>{subtitle}</Text>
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
  height: 48, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)",
  borderRadius: 12, paddingHorizontal: 16, fontSize: 15,
  color: WebColors.text.primary, backgroundColor: "#FAFCFB",
} as const;

const labelStyle = {
  fontSize: 13, color: WebColors.text.secondary, fontWeight: "600" as const,
  textAlign: "right" as const, marginBottom: 8,
};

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
  tabRow: { flexDirection: "row", gap: 12, marginBottom: WebSpacing.cardGap },
  tab: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 20, paddingVertical: 11, borderRadius: 12,
    backgroundColor: WebColors.glass.background, borderWidth: 1.5, borderColor: WebColors.glass.border,
  },
  tabActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  tabText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  tabTextActive: { color: "#fff" },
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
  tableHeader: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: "rgba(12,122,102,0.06)", paddingHorizontal: 12, paddingVertical: 10,
    borderRadius: 10, marginBottom: 8,
  },
  thText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "700", textAlign: "center" } as any,
  lineRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8, zIndex: 1 },
  lineAccountBtn: {
    flex: 1, height: 40, flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", borderRadius: 10,
    paddingHorizontal: 10, backgroundColor: "#FAFCFB",
  },
  lineAccountText: { ...WebTypography.caption, color: WebColors.text.primary, flex: 1 } as any,
  lineInput: {
    height: 40, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", borderRadius: 10,
    paddingHorizontal: 8, fontSize: 14, color: WebColors.text.primary, backgroundColor: "#FAFCFB",
  },
  lineRemoveBtn: { width: 32, height: 40, alignItems: "center", justifyContent: "center" },
  lineDropdown: {
    position: "absolute" as any, top: 44, left: 0, right: 0, zIndex: 999,
    backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "rgba(12,122,102,0.15)",
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.12, shadowRadius: 16, elevation: 10,
  },
  lineDropdownSearch: {
    height: 38, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.06)",
    fontSize: 13, color: WebColors.text.primary,
  },
  lineDropdownItem: { paddingVertical: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.04)" },
  lineDropdownItemActive: { backgroundColor: WebColors.primarySoft },
  lineDropdownText: { ...WebTypography.caption, color: WebColors.text.primary, textAlign: "right" } as any,
  addLineBtn: {
    flexDirection: "row", alignItems: "center", gap: 6, justifyContent: "center",
    paddingVertical: 10, borderRadius: 10, borderWidth: 1.5, borderStyle: "dashed" as any,
    borderColor: WebColors.primary, marginBottom: 16,
  },
  addLineBtnText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  totalsRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "flex-end",
    backgroundColor: WebColors.primarySoft, borderRadius: 10, padding: 12, marginBottom: 16,
  },
  totalLabel: { ...WebTypography.caption, color: WebColors.text.secondary } as any,
  totalValue: { fontWeight: "700", color: WebColors.text.primary },
});
