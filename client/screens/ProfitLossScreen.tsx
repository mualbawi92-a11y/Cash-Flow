import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, Modal, TextInput, Alert, Platform, ActivityIndicator, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Account, Commission, Transaction, CURRENCIES, getCurrencySymbol, formatCurrency } from "@/types/transaction";
import { getAccounts, getCommissions, getTransactions, getSettings, AppSettings, saveTransaction, updateCommission, recalculateAllBalances, generateId, deleteAllClosingEntries } from "@/lib/storage";

interface ProfitItem {
  label: string;
  amount: number;
  type: "profit" | "expense";
}

export default function ProfitLossScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();

  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ activeCurrencies: ["USD"], defaultCurrency: "USD", company: { name: "", address: "", phone: "" }, cities: [] });
  const [selectedCurrency, setSelectedCurrency] = useState<string>("IQD");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [closingModalVisible, setClosingModalVisible] = useState(false);
  const [selectedAccountId, setSelectedAccountId] = useState<string>("");
  const [closingNotes, setClosingNotes] = useState("");
  const [closingSearch, setClosingSearch] = useState("");
  const [hasPreviousClosing, setHasPreviousClosing] = useState(false);

  const loadData = useCallback(async () => {
    // فحص حالة غير متسقة: عمولات مغلقة بدون قيد إقفال → أعد فتحها تلقائياً
    const allCommsCheck = await getCommissions();
    const hasClosedComms = allCommsCheck.some(c => (c.status as string) === "closed");
    if (hasClosedComms) {
      const txnsCheck = await getTransactions();
      const hasClosingEntry = txnsCheck.some(t =>
        t.type === "accounting_entry" &&
        (t.isClosingEntry === true || t.notes?.includes("\u0625\u0642\u0641\u0627\u0644 \u0627\u0644\u0645\u0635\u0627\u0631\u064a\u0641 \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062d"))
      );
      if (!hasClosingEntry) {
        // استعادة: أعد فتح العمولات المغلقة بدون قيد إقفال
        for (const c of allCommsCheck) {
          if ((c.status as string) === "closed") {
            await updateCommission(c.id, { status: "completed" });
          }
        }
        console.log("[RECOVERY] Reopened", allCommsCheck.filter(c => (c.status as string) === "closed").length, "closed commissions (no closing entry found)");
        setHasPreviousClosing(false);
      } else {
        setHasPreviousClosing(true);
      }
    } else {
      setHasPreviousClosing(false);
    }

    await recalculateAllBalances();
    const [comms, txns, accts, sett] = await Promise.all([
      getCommissions(),
      getTransactions(),
      getAccounts(),
      getSettings(),
    ]);
    setCommissions(comms);
    setTransactions(txns);
    setAccounts(accts);
    setSettings(sett);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useFocusEffect(useCallback(() => {
    loadData();
  }, [loadData]));

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const activeCurrencies = useMemo(() => {
    const currencies = settings.activeCurrencies || ["USD"];
    return ["IQD", ...currencies.filter(c => c !== "IQD")];
  }, [settings]);

  const getBalanceForCurrency = (account: Account, currency: string): number => {
    if (account.balances && account.balances[currency] !== undefined) {
      return account.balances[currency];
    }
    if (account.currency === currency) return account.balance || 0;
    return 0;
  };

  // أرصدة حسابات العمولات من الحسابات مباشرةً (لا من جدول العمولات)
  // نبحث بـ systemType أولاً ثم بالـ ID كبديل للحسابات القديمة التي لا تحتوي systemType
  const commissionEarnedAccount = useMemo(() =>
    accounts.find(a => a.systemType === "commission_earned" || a.id === "sys_commission_earned"),
    [accounts]
  );
  const commissionPaidAccount = useMemo(() =>
    accounts.find(a => a.systemType === "commission_paid" || a.id === "sys_commission_paid"),
    [accounts]
  );

  const earnedCommissions = useMemo(() => {
    if (!commissionEarnedAccount) return 0;
    return Math.max(0, getBalanceForCurrency(commissionEarnedAccount, selectedCurrency));
  }, [commissionEarnedAccount, selectedCurrency, accounts]);

  const paidCommissions = useMemo(() => {
    if (!commissionPaidAccount) return 0;
    const bal = getBalanceForCurrency(commissionPaidAccount, selectedCurrency);
    // رصيد مدين (سالب) = مصاريف مدفوعة
    return Math.abs(Math.min(0, bal));
  }, [commissionPaidAccount, selectedCurrency, accounts]);

  const revenueAccounts = useMemo(() =>
    accounts.filter(a => a.type === "revenue"),
    [accounts]
  );

  const expenseAccounts = useMemo(() =>
    accounts.filter(a => a.type === "expense"),
    [accounts]
  );

  const totalRevenueAccounts = useMemo(() =>
    revenueAccounts.reduce((sum, acc) => sum + Math.max(0, getBalanceForCurrency(acc, selectedCurrency)), 0),
    [revenueAccounts, selectedCurrency]
  );

  const totalExpenseAccounts = useMemo(() =>
    expenseAccounts.reduce((sum, acc) => sum + Math.abs(getBalanceForCurrency(acc, selectedCurrency)), 0),
    [expenseAccounts, selectedCurrency]
  );

  const totalProfits = earnedCommissions + totalRevenueAccounts;
  const totalExpenses = paidCommissions + totalExpenseAccounts;
  const netBalance = totalProfits - totalExpenses;

  const profitItems: ProfitItem[] = useMemo(() => {
    const items: ProfitItem[] = [];
    if (earnedCommissions > 0) items.push({ label: "عمولات محققة", amount: earnedCommissions, type: "profit" });
    revenueAccounts.forEach(acc => {
      const bal = getBalanceForCurrency(acc, selectedCurrency);
      items.push({ label: acc.name, amount: Math.abs(bal), type: bal >= 0 ? "profit" : "expense" });
    });
    if (paidCommissions > 0) items.push({ label: "عمولات مدفوعة", amount: paidCommissions, type: "expense" });
    expenseAccounts.forEach(acc => {
      const bal = getBalanceForCurrency(acc, selectedCurrency);
      items.push({ label: acc.name, amount: Math.abs(bal), type: "expense" });
    });
    return items;
  }, [earnedCommissions, paidCommissions, revenueAccounts, expenseAccounts, selectedCurrency]);

  const clientAccounts = useMemo(() =>
    accounts.filter(a => a.type !== "system" && a.type !== "expense" && a.type !== "revenue"),
    [accounts]
  );

  const filteredClientAccounts = useMemo(() =>
    closingSearch.trim()
      ? clientAccounts.filter(a => a.name.toLowerCase().includes(closingSearch.toLowerCase()))
      : clientAccounts,
    [clientAccounts, closingSearch]
  );

  const closingHistory = useMemo(() =>
    transactions
      .filter(t => t.type === "accounting_entry" && (t.isClosingEntry === true || t.notes?.includes("إقفال المصاريف والأرباح")))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [transactions]
  );

  const handleUndoClosing = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // احذف قيود الإقفال وأعد فتح العمولات
    await deleteAllClosingEntries();
    const allComms = await getCommissions();
    for (const c of allComms) {
      if ((c.status as string) === "closed") {
        await updateCommission(c.id, { status: "completed" });
      }
    }
    setHasPreviousClosing(false);
    setLoading(true);
    await loadData();
  };

  const handleClosing = async () => {
    if (!selectedAccountId) return;

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    // خطوة 0: احذف جميع قيود الإقفال القديمة/الخاطئة لضمان حساب نظيف
    await deleteAllClosingEntries();

    // خطوة 1: أعد فتح أي عمولات مُغلقة سابقاً لضمان حساب صحيح
    const allCommissions = await getCommissions();
    console.log("[CLOSING] Total commissions:", allCommissions.length);
    console.log("[CLOSING] Statuses:", allCommissions.map(c => `${c.status}/${c.currency}/${c.amount}`));
    const closedComms = allCommissions.filter(
      c => (c.status as string) === "closed"
    );
    console.log("[CLOSING] Re-opening closed commissions:", closedComms.length);
    for (const c of closedComms) {
      await updateCommission(c.id, { status: "completed" });
    }

    // خطوة 2: أعد حساب الأرصدة للحصول على أرصدة حقيقية ومتسقة
    await recalculateAllBalances();

    // خطوة 3: اقرأ الأرصدة الجديدة
    const freshAccounts = await getAccounts();
    const getBal = (id: string): number => {
      const acc = freshAccounts.find(a => a.id === id);
      if (!acc) return 0;
      return getBalanceForCurrency(acc, selectedCurrency);
    };

    const targetAccount = freshAccounts.find(a => a.id === selectedAccountId);
    if (!targetAccount) return;

    const earnedAcc = freshAccounts.find(a => a.systemType === "commission_earned" || a.id === "sys_commission_earned");
    const paidAcc = freshAccounts.find(a => a.systemType === "commission_paid" || a.id === "sys_commission_paid");
    const revAccs = freshAccounts.filter(a => a.type === "revenue");
    const expAccs = freshAccounts.filter(a => a.type === "expense");

    console.log("[CLOSING] selectedCurrency:", selectedCurrency);
    console.log("[CLOSING] earnedAcc:", earnedAcc ? `${earnedAcc.name} bal=${getBal(earnedAcc.id)}` : "NOT FOUND");
    console.log("[CLOSING] paidAcc:", paidAcc ? `${paidAcc.name} bal=${getBal(paidAcc.id)}` : "NOT FOUND");

    // خطوة 4: بناء قيد الإقفال المحاسبي
    // القيد الصحيح لحسابات العمولة (3 أسطر):
    //   مدين: عمولات محققة (إقفال حساب الإيرادات)
    //   دائن: عمولات مدفوعة (إقفال حساب المصاريف)
    //   دائن: أرباح وخسائر (صافي الربح) أو مدين (صافي الخسارة)
    type JournalLine = { accountId: string; accountName: string; debit: number; credit: number; description: string };
    const journalLines: JournalLine[] = [];
    let hasEntries = false;

    const earnedBal = earnedAcc ? getBal(earnedAcc.id) : 0;
    const paidBal = paidAcc ? getBal(paidAcc.id) : 0;

    // سطر 1: مدين - عمولات محققة (إقفال حساب الإيرادات)
    if (earnedBal !== 0 && earnedAcc) {
      journalLines.push({
        accountId: earnedAcc.id,
        accountName: earnedAcc.name,
        debit: earnedBal > 0 ? earnedBal : 0,
        credit: earnedBal < 0 ? Math.abs(earnedBal) : 0,
        description: "إقفال عمولات محققة",
      });
      hasEntries = true;
    }

    // سطر 2: دائن - عمولات مدفوعة (إقفال حساب المصاريف)
    if (paidBal !== 0 && paidAcc) {
      journalLines.push({
        accountId: paidAcc.id,
        accountName: paidAcc.name,
        debit: paidBal < 0 ? Math.abs(paidBal) : 0,
        credit: paidBal > 0 ? paidBal : 0,
        description: "إقفال عمولات مدفوعة",
      });
      hasEntries = true;
    }

    // حسابات الإيرادات والمصاريف الأخرى (زوج من السطور لكل حساب)
    const addClosingPair = (accId: string, accName: string, label: string, isExpense = false) => {
      const bal = getBal(accId);
      if (bal === 0) return;
      const amt = Math.abs(bal);
      if (!isExpense && bal > 0) {
        // إيرادات (رصيد دائن) → مدين الحساب | دائن أرباح وخسائر
        journalLines.push({ accountId: accId, accountName: accName, debit: amt, credit: 0, description: label });
        journalLines.push({ accountId: selectedAccountId, accountName: targetAccount.name, debit: 0, credit: amt, description: label });
      } else if (isExpense && bal > 0) {
        // مصاريف (رصيد مدين) → مدين أرباح وخسائر | دائن الحساب
        journalLines.push({ accountId: selectedAccountId, accountName: targetAccount.name, debit: amt, credit: 0, description: label });
        journalLines.push({ accountId: accId, accountName: accName, debit: 0, credit: amt, description: label });
      } else {
        journalLines.push({ accountId: selectedAccountId, accountName: targetAccount.name, debit: amt, credit: 0, description: label });
        journalLines.push({ accountId: accId, accountName: accName, debit: 0, credit: amt, description: label });
      }
      hasEntries = true;
    };

    for (const acc of revAccs) addClosingPair(acc.id, acc.name, "إقفال إيرادات", false);
    for (const acc of expAccs) addClosingPair(acc.id, acc.name, "إقفال مصاريف", true);

    if (!hasEntries) {
      setClosingModalVisible(false);
      return;
    }

    // سطر 3 (نهائي): صافي الأرباح أو الخسائر لحساب الأرباح والخسائر
    // احسب صافي العمولات بشكل مباشر (إيرادات - مصاريف)
    const commissionNet = earnedBal - paidBal;
    // أضف أيضاً صافي الإيرادات والمصاريف الأخرى
    const otherPlLines = journalLines.filter(l => l.accountId === selectedAccountId);
    const otherPlNet = otherPlLines.reduce((s, l) => s + l.credit - l.debit, 0);
    const totalNet = commissionNet + otherPlNet;

    if (earnedBal !== 0 || paidBal !== 0) {
      // أضف سطر الأرباح والخسائر للعمولات
      if (commissionNet > 0) {
        journalLines.push({
          accountId: selectedAccountId,
          accountName: targetAccount.name,
          debit: 0,
          credit: commissionNet,
          description: "صافي أرباح العمولات",
        });
      } else if (commissionNet < 0) {
        journalLines.push({
          accountId: selectedAccountId,
          accountName: targetAccount.name,
          debit: Math.abs(commissionNet),
          credit: 0,
          description: "صافي خسائر العمولات",
        });
      }
    }

    // صافي الأرباح والخسائر الإجمالي
    const allPlLines = journalLines.filter(l => l.accountId === selectedAccountId);
    const plCredit = allPlLines.reduce((s, l) => s + l.credit, 0);
    const plDebit = allPlLines.reduce((s, l) => s + l.debit, 0);
    const net = plCredit - plDebit; // موجب = ربح، سالب = خسارة

    const closingTransaction: Transaction = {
      id: generateId(),
      type: "accounting_entry",
      amount: Math.abs(net),
      currency: selectedCurrency,
      accountId: selectedAccountId,
      accountName: targetAccount.name,
      journalLines,
      notes: closingNotes || `إقفال المصاريف والأرباح - صافي ${net >= 0 ? "ربح" : "خسارة"}: ${Math.abs(net).toLocaleString("en-US")} ${selectedCurrency}`,
      isClosingEntry: true,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(closingTransaction);

    // خطوة 6: أغلق جميع العمولات المكتملة (بصرف النظر عن العملة)
    const commsToClose = await getCommissions();
    let closedCount = 0;
    for (const c of commsToClose) {
      if ((c.status as string) === "completed") {
        await updateCommission(c.id, { status: "closed" as any });
        closedCount++;
      }
    }
    console.log("[CLOSING] Marked as closed:", closedCount, "commissions");

    // خطوة 7: إعادة الحساب النهائية — قيد الإقفال يُصفّر الحسابات تلقائياً
    await recalculateAllBalances();

    // سجل الأرصدة النهائية للتحقق
    const finalAccounts = await getAccounts();
    const finalEarned = finalAccounts.find(a => a.systemType === "commission_earned" || a.id === "sys_commission_earned");
    const finalPaid = finalAccounts.find(a => a.systemType === "commission_paid" || a.id === "sys_commission_paid");
    console.log("[CLOSING DONE] earnedAcc final bal:", finalEarned?.balances?.[selectedCurrency] ?? 0);
    console.log("[CLOSING DONE] paidAcc final bal:", finalPaid?.balances?.[selectedCurrency] ?? 0);
    console.log("[CLOSING DONE] net in P&L:", net);

    setClosingModalVisible(false);
    setSelectedAccountId("");
    setClosingNotes("");
    setClosingSearch("");
    setLoading(true);
    await loadData();
  };

  const renderSummaryCard = (title: string, amount: number, color: string, icon: "trending-up" | "trending-down") => (
    <View style={[styles.summaryCard, { backgroundColor: theme.backgroundSecondary }]}>
      <View style={[styles.summaryIconContainer, { backgroundColor: color + "20" }]}>
        <Feather name={icon} size={22} color={color} />
      </View>
      <View style={styles.summaryContent}>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>{title}</ThemedText>
        <ThemedText type="h3" style={{ color }}>
          {amount.toLocaleString("en-US")}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary, fontSize: 12 }}>
          {getCurrencySymbol(selectedCurrency)} {selectedCurrency}
        </ThemedText>
      </View>
    </View>
  );

  const renderHeader = () => (
    <View>
      <View style={styles.currencyRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>العملة:</ThemedText>
        <View style={styles.currencyButtons}>
          {activeCurrencies.map(cur => {
            const info = CURRENCIES.find(c => c.code === cur);
            return (
              <Pressable
                key={cur}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCurrency(cur);
                }}
                style={[
                  styles.currencyButton,
                  {
                    backgroundColor: selectedCurrency === cur ? theme.primary : theme.backgroundSecondary,
                    borderColor: selectedCurrency === cur ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: selectedCurrency === cur ? "#FFFFFF" : theme.text, fontWeight: "600" }}
                >
                  {info?.symbol || ""} {cur}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.summaryRow}>
        {renderSummaryCard("الأرباح", totalProfits, theme.success, "trending-up")}
        {renderSummaryCard("المصاريف", totalExpenses, theme.error, "trending-down")}
      </View>

      <View style={[styles.netCard, { backgroundColor: netBalance >= 0 ? theme.success + "15" : theme.error + "15", borderColor: netBalance >= 0 ? theme.success : theme.error }]}>
        <View style={styles.netRow}>
          <ThemedText type="h4" style={{ color: theme.text }}>الصافي</ThemedText>
          <View style={styles.netAmountRow}>
            <ThemedText type="h2" style={{ color: netBalance >= 0 ? theme.success : theme.error }}>
              {netBalance >= 0 ? "+" : "-"}{Math.abs(netBalance).toLocaleString("en-US")}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginRight: Spacing.xs }}>
              {getCurrencySymbol(selectedCurrency)}
            </ThemedText>
          </View>
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.xs }}>
          {netBalance >= 0 ? "ربح صافي" : "خسارة صافية"}
        </ThemedText>
      </View>

      {profitItems.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>التفاصيل</ThemedText>
      ) : null}
    </View>
  );

  const renderItem = ({ item }: { item: ProfitItem }) => (
    <View style={[styles.itemRow, { backgroundColor: theme.backgroundSecondary }]}>
      <View style={[styles.itemDot, { backgroundColor: item.type === "profit" ? theme.success : theme.error }]} />
      <View style={styles.itemContent}>
        <ThemedText type="body" style={{ color: theme.text }}>{item.label}</ThemedText>
      </View>
      <ThemedText
        type="body"
        style={{ color: item.type === "profit" ? theme.success : theme.error, fontWeight: "600", fontVariant: ["tabular-nums"] }}
      >
        {item.amount.toLocaleString("en-US")}
      </ThemedText>
    </View>
  );

  const renderFooter = () => (
    <View style={styles.footerContainer}>
      {Math.abs(netBalance) > 0 ? (
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setClosingModalVisible(true);
          }}
          style={[styles.closingButton, { backgroundColor: theme.primary }]}
          testID="button-closing"
        >
          <Feather name="check-circle" size={20} color="#FFFFFF" />
          <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginRight: Spacing.sm, fontSize: 16 }}>
            إقفال الحساب
          </ThemedText>
        </Pressable>
      ) : null}

      {hasPreviousClosing && Math.abs(netBalance) === 0 ? (
        <Pressable
          onPress={handleUndoClosing}
          style={[styles.closingButton, { backgroundColor: theme.warning || "#F59E0B", marginTop: netBalance !== 0 ? Spacing.md : 0 }]}
          testID="button-undo-closing"
        >
          <Feather name="refresh-ccw" size={20} color="#FFFFFF" />
          <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginRight: Spacing.sm, fontSize: 16 }}>
            إعادة الإقفال
          </ThemedText>
        </Pressable>
      ) : null}

      {closingHistory.length > 0 ? (
        <View style={{ marginTop: Spacing.xl }}>
          <ThemedText type="h4" style={[styles.sectionTitle, { marginBottom: Spacing.md }]}>
            سجل الإقفال
          </ThemedText>
          {closingHistory.map(tx => {
            const date = new Date(tx.createdAt);
            const dateStr = `${date.getFullYear()}/${String(date.getMonth() + 1).padStart(2, "0")}/${String(date.getDate()).padStart(2, "0")}`;
            const isProfit = tx.notes?.includes("ربح");
            return (
              <Pressable
                key={tx.id}
                onPress={() => navigation.navigate("TransactionDetails", { transaction: tx })}
                style={[styles.closingHistoryRow, { backgroundColor: theme.backgroundSecondary }]}
              >
                <View style={[styles.closingHistoryIcon, { backgroundColor: isProfit ? theme.success + "20" : theme.error + "20" }]}>
                  <Feather name={isProfit ? "trending-up" : "trending-down"} size={18} color={isProfit ? theme.success : theme.error} />
                </View>
                <View style={{ flex: 1, alignItems: "flex-end" }}>
                  <ThemedText type="body" style={{ color: theme.text, fontWeight: "600" }}>
                    {isProfit ? "إقفال ربح" : "إقفال خسارة"}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>{tx.toAccountName || tx.accountName}</ThemedText>
                </View>
                <View style={{ alignItems: "flex-start", marginLeft: Spacing.md }}>
                  <ThemedText type="body" style={{ color: isProfit ? theme.success : theme.error, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
                    {(isProfit ? "+" : "-")}{tx.amount.toLocaleString("en-US")}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>{tx.currency} · {dateStr}</ThemedText>
                </View>
                <Feather name="chevron-left" size={16} color={theme.textSecondary} style={{ marginLeft: Spacing.xs }} />
              </Pressable>
            );
          })}
        </View>
      ) : null}
    </View>
  );

  if (loading) {
    return (
      <GradientBackground>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <FlatList
        style={styles.container}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + Spacing["3xl"],
          paddingHorizontal: Spacing.md,
        }}
        data={profitItems}
        keyExtractor={(item, index) => `${item.label}-${index}`}
        renderItem={renderItem}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={renderFooter}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Feather name="inbox" size={48} color={theme.textSecondary} />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
              لا توجد أرباح أو مصاريف بعد
            </ThemedText>
          </View>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      />

      <Modal
        visible={closingModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => { setClosingModalVisible(false); setClosingSearch(""); }}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => { setClosingModalVisible(false); setClosingSearch(""); }}
        >
          <Pressable style={[styles.modalContent, { backgroundColor: theme.backgroundDefault }]} onPress={() => {}}>
            <ThemedText type="h4" style={[styles.modalTitle, { color: theme.text }]}>
              إقفال المصاريف والأرباح
            </ThemedText>

            <View style={[styles.modalNetSummary, { backgroundColor: netBalance >= 0 ? theme.success + "15" : theme.error + "15" }]}>
              <ThemedText type="body" style={{ color: theme.textSecondary }}>
                {netBalance >= 0 ? "صافي الربح" : "صافي الخسارة"}
              </ThemedText>
              <ThemedText type="h3" style={{ color: netBalance >= 0 ? theme.success : theme.error }}>
                {Math.abs(netBalance).toLocaleString("en-US")} {getCurrencySymbol(selectedCurrency)}
              </ThemedText>
            </View>

            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm, textAlign: "right" }}>
              اختر الحساب لتحويل الرصيد إليه:
            </ThemedText>

            <View style={[styles.searchBox, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="search" size={16} color={theme.textSecondary} />
              <TextInput
                value={closingSearch}
                onChangeText={setClosingSearch}
                placeholder="بحث عن حساب..."
                placeholderTextColor={theme.textSecondary}
                style={{ flex: 1, color: theme.text, fontSize: 14, textAlign: "right", paddingVertical: 0 }}
              />
              {closingSearch.length > 0 ? (
                <Pressable onPress={() => setClosingSearch("")}>
                  <Feather name="x" size={16} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <ScrollView style={styles.accountsList} showsVerticalScrollIndicator={false}>
              {filteredClientAccounts.length === 0 ? (
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", paddingVertical: Spacing.md }}>
                  لا توجد نتائج
                </ThemedText>
              ) : null}
              {filteredClientAccounts.map(account => (
                <Pressable
                  key={account.id}
                  onPress={() => setSelectedAccountId(account.id)}
                  style={[
                    styles.accountOption,
                    {
                      backgroundColor: selectedAccountId === account.id ? theme.primary + "20" : theme.backgroundSecondary,
                      borderColor: selectedAccountId === account.id ? theme.primary : "transparent",
                      borderWidth: selectedAccountId === account.id ? 1.5 : 1,
                    },
                  ]}
                >
                  <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: Spacing.sm, flex: 1 }}>
                    <Feather
                      name={account.type === "bank" ? "credit-card" : account.type === "cash" ? "dollar-sign" : account.type === "supplier" ? "briefcase" : "user"}
                      size={16}
                      color={selectedAccountId === account.id ? theme.primary : theme.textSecondary}
                    />
                    <ThemedText type="body" style={{ color: theme.text, flex: 1, textAlign: "right" }}>{account.name}</ThemedText>
                  </View>
                  {selectedAccountId === account.id ? (
                    <Feather name="check-circle" size={18} color={theme.primary} />
                  ) : (
                    <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: theme.border }} />
                  )}
                </Pressable>
              ))}
            </ScrollView>

            <TextInput
              value={closingNotes}
              onChangeText={setClosingNotes}
              placeholder="ملاحظات (اختياري)"
              placeholderTextColor={theme.textSecondary}
              style={[styles.notesInput, { backgroundColor: theme.backgroundSecondary, color: theme.text, borderColor: theme.border }]}
              textAlign="right"
              testID="input-closing-notes"
            />

            <View style={styles.modalButtons}>
              <Pressable
                onPress={() => setClosingModalVisible(false)}
                style={[styles.modalButton, { backgroundColor: theme.backgroundSecondary }]}
              >
                <ThemedText style={{ color: theme.text, fontWeight: "600" }}>إلغاء</ThemedText>
              </Pressable>
              <Pressable
                onPress={handleClosing}
                style={[styles.modalButton, { backgroundColor: theme.primary, opacity: selectedAccountId ? 1 : 0.5 }]}
                disabled={!selectedAccountId}
                testID="button-confirm-closing"
              >
                <ThemedText style={{ color: "#FFFFFF", fontWeight: "600" }}>تأكيد الإقفال</ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  container: {
    flex: 1,
  },
  currencyRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  currencyButtons: {
    flexDirection: "row-reverse",
    gap: Spacing.xs,
  },
  currencyButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  summaryRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  summaryCard: {
    flex: 1,
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.md,
  },
  summaryIconContainer: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryContent: {
    flex: 1,
    alignItems: "flex-end",
  },
  netCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  netRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "center",
  },
  netAmountRow: {
    flexDirection: "row",
    alignItems: "baseline",
  },
  sectionTitle: {
    marginBottom: Spacing.md,
    textAlign: "right",
  },
  itemRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xs,
  },
  itemDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginLeft: Spacing.md,
  },
  itemContent: {
    flex: 1,
    alignItems: "flex-end",
  },
  footerContainer: {
    marginTop: Spacing.lg,
  },
  closingButton: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.sm,
  },
  closingHistoryRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.xs,
    gap: Spacing.sm,
  },
  closingHistoryIcon: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  modalContent: {
    width: "100%",
    maxHeight: "80%",
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
  },
  modalTitle: {
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  modalNetSummary: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    marginBottom: Spacing.lg,
    gap: Spacing.xs,
  },
  searchBox: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  accountsList: {
    maxHeight: 200,
    marginBottom: Spacing.md,
  },
  accountOption: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  notesInput: {
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.lg,
    fontSize: 14,
  },
  modalButtons: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  modalButton: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
  },
});
