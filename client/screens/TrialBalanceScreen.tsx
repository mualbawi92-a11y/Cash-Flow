import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Account, formatCurrency, getAccountTypeName, CURRENCIES, getCurrencySymbol } from "@/types/transaction";
import { getAccounts, getTransactions, getCommissions, getTransactionsForAccount, getCommissionsForAccount, getSettings } from "@/lib/storage";

interface TrialBalanceRow {
  accountId: string;
  accountName: string;
  accountType: string;
  debitBalance: number;
  creditBalance: number;
}

export default function TrialBalanceScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();

  const [rows, setRows] = useState<TrialBalanceRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["IQD"]);
  const [selectedCurrency, setSelectedCurrency] = useState<string>("IQD");

  const calculateAccountBalance = async (accountId: string): Promise<Record<string, number>> => {
    const [txns, comms] = await Promise.all([
      getTransactionsForAccount(accountId),
      getCommissionsForAccount(accountId),
    ]);

    const balances: Record<string, number> = {};

    txns.filter(t => t.status !== "cancelled").forEach(t => {
      if (t.type === "currency_exchange") {
        const isSell = t.notes?.includes("بيع");
        const isBuy = t.notes?.includes("شراء");
        const isClientAccount = t.accountId === accountId;
        const isTradingAccount = t.toAccountId === accountId;

        if (isClientAccount) {
          if (!balances[t.currency]) balances[t.currency] = 0;
          if (isSell) balances[t.currency] += t.amount;
          else if (isBuy) balances[t.currency] -= t.amount;
          if (t.toAmount && t.toCurrency) {
            if (!balances[t.toCurrency]) balances[t.toCurrency] = 0;
            if (isSell) balances[t.toCurrency] -= t.toAmount;
            else if (isBuy) balances[t.toCurrency] += t.toAmount;
          }
        } else if (isTradingAccount) {
          if (!balances[t.currency]) balances[t.currency] = 0;
          if (isSell) balances[t.currency] -= t.amount;
          else if (isBuy) balances[t.currency] += t.amount;
          if (t.toAmount && t.toCurrency) {
            if (!balances[t.toCurrency]) balances[t.toCurrency] = 0;
            if (isSell) balances[t.toCurrency] += t.toAmount;
            else if (isBuy) balances[t.toCurrency] -= t.toAmount;
          }
        }
      } else if (t.type === "accounting_entry" && t.journalLines) {
        t.journalLines.forEach(line => {
          if (line.accountId === accountId) {
            const lineCurrency = t.currency || "USD";
            if (!balances[lineCurrency]) balances[lineCurrency] = 0;
            balances[lineCurrency] = balances[lineCurrency] + line.credit - line.debit;
          }
        });
      } else {
        const currency = t.currency || "USD";
        if (!balances[currency]) balances[currency] = 0;

        if (t.type === "receipt") {
          if (t.accountId === accountId) balances[currency] += t.amount;
          else if (t.toAccountId === accountId) balances[currency] -= t.amount;
        } else if (t.type === "payment") {
          if (t.accountId === accountId) balances[currency] += t.amount;
          else if (t.toAccountId === accountId) balances[currency] -= t.amount;
        } else {
          if (t.accountId === accountId) balances[currency] -= t.amount;
          else if (t.toAccountId === accountId) balances[currency] += t.amount;
        }
      }
    });

    comms.filter(c => c.status === "completed").forEach(c => {
      const currency = c.currency || "USD";
      if (!balances[currency]) balances[currency] = 0;
      if (c.accountId === accountId) {
        if (c.type === "earned") balances[currency] -= c.amount;
        else balances[currency] += c.amount;
      } else if (c.commissionAccountId === accountId) {
        balances[currency] += c.amount;
      }
    });

    return balances;
  };

  const loadData = useCallback(async () => {
    const [accounts, settings] = await Promise.all([getAccounts(), getSettings()]);
    const currencies = settings.activeCurrencies || ["IQD"];
    setActiveCurrencies(currencies);
    if (!currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || "IQD");
    }

    const allRows: TrialBalanceRow[] = [];

    for (const account of accounts) {
      const balances = await calculateAccountBalance(account.id);
      const balanceKeys = Object.keys(balances);

      if (balanceKeys.length === 0) {
        allRows.push({
          accountId: account.id,
          accountName: account.name,
          accountType: account.type,
          debitBalance: 0,
          creditBalance: 0,
        });
      } else {
        allRows.push({
          accountId: account.id,
          accountName: account.name,
          accountType: account.type,
          debitBalance: 0,
          creditBalance: 0,
        });
        const row = allRows[allRows.length - 1];
        for (const cur of balanceKeys) {
          if (cur === selectedCurrency || currencies.includes(cur)) {
            const bal = balances[cur] || 0;
            if (bal > 0) row.creditBalance += bal;
            else if (bal < 0) row.debitBalance += Math.abs(bal);
          }
        }
      }
    }

    setRows(allRows);
    setLoading(false);
    setRefreshing(false);
  }, [selectedCurrency]);

  useFocusEffect(useCallback(() => {
    loadData();
  }, [loadData]));

  const filteredRows = useMemo(() => {
    return rows.map(r => {
      return r;
    }).filter(r => {
      return true;
    });
  }, [rows, selectedCurrency]);

  const currencyFilteredRows = useMemo(() => {
    return filteredRows;
  }, [filteredRows]);

  const totalDebit = useMemo(() =>
    currencyFilteredRows.reduce((sum, r) => sum + r.debitBalance, 0),
    [currencyFilteredRows]
  );

  const totalCredit = useMemo(() =>
    currencyFilteredRows.reduce((sum, r) => sum + r.creditBalance, 0),
    [currencyFilteredRows]
  );

  const reloadWithCurrency = async (currency: string) => {
    setSelectedCurrency(currency);
    setLoading(true);

    const [accounts, settings] = await Promise.all([getAccounts(), getSettings()]);
    const allRows: TrialBalanceRow[] = [];

    for (const account of accounts) {
      const balances = await calculateAccountBalance(account.id);
      const bal = balances[currency] || 0;

      allRows.push({
        accountId: account.id,
        accountName: account.name,
        accountType: account.type,
        debitBalance: bal < 0 ? Math.abs(bal) : 0,
        creditBalance: bal > 0 ? bal : 0,
      });
    }

    setRows(allRows);
    setLoading(false);
  };

  const handleExportPDF = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const settings = await getSettings();
    const company = settings.company;
    const currentDate = new Date().toLocaleDateString("en-GB");
    const currencySymbol = getCurrencySymbol(selectedCurrency);

    const activeRows = currencyFilteredRows.filter(r => r.debitBalance > 0 || r.creditBalance > 0);

    const tableRows = activeRows.map((r, idx) => `
      <tr>
        <td class="amount-col">${r.creditBalance > 0 ? r.creditBalance.toLocaleString("en-US") : "-"}</td>
        <td class="amount-col">${r.debitBalance > 0 ? r.debitBalance.toLocaleString("en-US") : "-"}</td>
        <td class="name-col">${r.accountName}</td>
        <td class="num-col">${idx + 1}</td>
      </tr>
    `).join("");

    const html = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; padding: 20px; direction: rtl; font-size: 12px; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #1e3a8a; padding-bottom: 10px; }
          .header h1 { font-size: 18px; color: #1e3a8a; }
          .header p { font-size: 11px; color: #666; margin-top: 4px; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; }
          th { background: #1e3a8a; color: white; padding: 8px 6px; font-size: 11px; }
          td { padding: 6px; border-bottom: 1px solid #e2e8f0; font-size: 11px; }
          tr:nth-child(even) { background: #f8fafc; }
          .num-col { width: 40px; text-align: center; }
          .name-col { text-align: right; }
          .amount-col { text-align: left; width: 120px; font-family: monospace; }
          .totals { font-weight: bold; background: #f1f5f9 !important; }
          .totals td { border-top: 2px solid #1e3a8a; }
          .footer { margin-top: 15px; text-align: center; font-size: 10px; color: #94a3b8; }
        </style>
      </head>
      <body>
        <div class="header">
          ${company?.name ? `<h1>${company.name}</h1>` : ""}
          <h2 style="font-size: 16px; color: #1e3a8a;">ميزان المراجعة</h2>
          <p>العملة: ${currencySymbol} ${selectedCurrency} | التاريخ: ${currentDate}</p>
        </div>
        <table>
          <thead>
            <tr>
              <th class="amount-col">رصيد الدائن</th>
              <th class="amount-col">رصيد المدين</th>
              <th class="name-col">اسم الحساب</th>
              <th class="num-col">#</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr class="totals">
              <td class="amount-col">${totalCredit.toLocaleString("en-US")}</td>
              <td class="amount-col">${totalDebit.toLocaleString("en-US")}</td>
              <td class="name-col">الإجمالي</td>
              <td class="num-col"></td>
            </tr>
          </tbody>
        </table>
        <div class="footer">
          <p>عدد الحسابات: ${activeRows.length} | فرق الطرفين: ${Math.abs(totalDebit - totalCredit).toLocaleString("en-US")}</p>
        </div>
      </body>
      </html>
    `;

    const { uri } = await Print.printToFileAsync({ html });
    await Sharing.shareAsync(uri, { UTI: ".pdf", mimeType: "application/pdf" });
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const renderRow = ({ item, index }: { item: TrialBalanceRow; index: number }) => {
    const hasBalance = item.debitBalance > 0 || item.creditBalance > 0;
    if (!hasBalance) return null;

    return (
      <View style={[styles.row, { backgroundColor: index % 2 === 0 ? theme.backgroundSecondary : theme.background }]}>
        <View style={styles.balanceCol}>
          <ThemedText style={[styles.amountText, { color: item.creditBalance > 0 ? theme.success : theme.textSecondary }]}>
            {item.creditBalance > 0 ? item.creditBalance.toLocaleString("en-US") : "-"}
          </ThemedText>
        </View>
        <View style={styles.balanceCol}>
          <ThemedText style={[styles.amountText, { color: item.debitBalance > 0 ? theme.error : theme.textSecondary }]}>
            {item.debitBalance > 0 ? item.debitBalance.toLocaleString("en-US") : "-"}
          </ThemedText>
        </View>
        <View style={styles.nameCol}>
          <ThemedText type="body" style={styles.accountName} numberOfLines={2}>
            {item.accountName}
          </ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {getAccountTypeName(item.accountType)}
          </ThemedText>
        </View>
      </View>
    );
  };

  const activeRows = currencyFilteredRows.filter(r => r.debitBalance > 0 || r.creditBalance > 0);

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
                  reloadWithCurrency(cur);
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

      <View style={[styles.tableHeader, { backgroundColor: theme.primary }]}>
        <View style={styles.balanceCol}>
          <ThemedText style={styles.headerText}>رصيد الدائن</ThemedText>
        </View>
        <View style={styles.balanceCol}>
          <ThemedText style={styles.headerText}>رصيد المدين</ThemedText>
        </View>
        <View style={styles.nameCol}>
          <ThemedText style={styles.headerText}>اسم الحساب</ThemedText>
        </View>
      </View>
    </View>
  );

  const renderFooter = () => (
    <View>
      <View style={[styles.totalRow, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
        <View style={styles.balanceCol}>
          <ThemedText type="h4" style={{ color: theme.success }}>
            {totalCredit.toLocaleString("en-US")}
          </ThemedText>
        </View>
        <View style={styles.balanceCol}>
          <ThemedText type="h4" style={{ color: theme.error }}>
            {totalDebit.toLocaleString("en-US")}
          </ThemedText>
        </View>
        <View style={styles.nameCol}>
          <ThemedText type="h4" style={{ color: theme.primary }}>الإجمالي</ThemedText>
        </View>
      </View>

      <View style={[styles.differenceRow, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          عدد الحسابات: {activeRows.length}
        </ThemedText>
        <ThemedText
          type="body"
          style={{ color: Math.abs(totalDebit - totalCredit) < 0.01 ? theme.success : theme.error, fontWeight: "600" }}
        >
          فرق الطرفين: {Math.abs(totalDebit - totalCredit).toLocaleString("en-US")}
        </ThemedText>
      </View>

      <Pressable
        onPress={handleExportPDF}
        style={[styles.exportButton, { backgroundColor: theme.primary }]}
      >
        <Feather name="file-text" size={18} color="#FFFFFF" />
        <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginRight: Spacing.sm }}>
          تصدير PDF
        </ThemedText>
      </Pressable>
    </View>
  );

  return (
    <GradientBackground>
      <FlatList
        style={styles.container}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + Spacing["3xl"],
          paddingHorizontal: Spacing.md,
        }}
        data={activeRows}
        keyExtractor={(item) => item.accountId}
        renderItem={renderRow}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={activeRows.length > 0 ? renderFooter : null}
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyContainer}>
              <Feather name="inbox" size={48} color={theme.textSecondary} />
              <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
                لا توجد أرصدة لعرضها
              </ThemedText>
            </View>
          ) : null
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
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
  tableHeader: {
    flexDirection: "row-reverse",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: 2,
  },
  headerText: {
    color: "#FFFFFF",
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  row: {
    flexDirection: "row-reverse",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.08)",
    alignItems: "center",
  },
  nameCol: {
    flex: 1.2,
    alignItems: "flex-end",
  },
  balanceCol: {
    flex: 1,
    alignItems: "center",
  },
  accountName: {
    fontWeight: "600",
    textAlign: "right",
  },
  amountText: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  totalRow: {
    flexDirection: "row-reverse",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: Spacing.xs,
    alignItems: "center",
  },
  differenceRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: Spacing.sm,
  },
  exportButton: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginTop: Spacing.lg,
    gap: Spacing.sm,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
});
