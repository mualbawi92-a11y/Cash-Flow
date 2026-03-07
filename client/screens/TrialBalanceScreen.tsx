import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, Platform } from "react-native";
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
import { getAccounts, getSettings, recalculateAllBalances } from "@/lib/storage";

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

  const loadData = useCallback(async () => {
    await recalculateAllBalances();
    const [accounts, settings] = await Promise.all([getAccounts(), getSettings()]);
    const currencies = settings.activeCurrencies || ["IQD"];
    setActiveCurrencies(currencies);
    if (!currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || "IQD");
    }

    const allRows: TrialBalanceRow[] = [];

    for (const account of accounts) {
      const bal = account.balances?.[selectedCurrency] ?? (account.currency === selectedCurrency ? account.balance : 0);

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

    await recalculateAllBalances();
    const accounts = await getAccounts();
    const allRows: TrialBalanceRow[] = [];

    for (const account of accounts) {
      const bal = account.balances?.[currency] ?? (account.currency === currency ? account.balance : 0);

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

  const buildTrialBalanceHtml = async () => {
    const settings = await getSettings();
    const company = settings.company;
    const currentDate = new Date().toLocaleDateString("en-GB");
    const currencySymbol = getCurrencySymbol(selectedCurrency);

    const activeRows = currencyFilteredRows.filter(r => r.debitBalance > 0 || r.creditBalance > 0);

    const tableRows = activeRows.map((r, idx) => `
      <tr>
        <td class="num-col">${idx + 1}</td>
        <td class="name-col">${r.accountName}</td>
        <td class="type-col">${getAccountTypeName(r.accountType)}</td>
        <td class="amount-col debit">${r.debitBalance > 0 ? r.debitBalance.toLocaleString("en-US") : "-"}</td>
        <td class="amount-col credit">${r.creditBalance > 0 ? r.creditBalance.toLocaleString("en-US") : "-"}</td>
      </tr>
    `).join("");

    const differenceValue = Math.abs(totalDebit - totalCredit);
    const differenceColor = differenceValue < 0.01 ? '#16a34a' : '#dc2626';

    return `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page { margin: 10mm; }
          body {
            font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
            padding: 10px;
            direction: rtl;
            background: white;
            font-size: 11px;
            color: #1f2937;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 12px;
            padding: 12px 15px;
            background: linear-gradient(135deg, #065f46 0%, #047857 50%, #059669 100%);
            border-radius: 8px;
            color: white;
          }
          .company-info {
            text-align: right;
            flex: 1;
          }
          .company-name {
            font-size: 18px;
            font-weight: 800;
            margin-bottom: 4px;
            letter-spacing: 0.5px;
          }
          .company-detail {
            font-size: 10px;
            opacity: 0.9;
            margin-bottom: 2px;
          }
          .logo-section {
            flex-shrink: 0;
            margin: 0 15px;
          }
          .logo-section img {
            max-height: 65px;
            max-width: 90px;
            border-radius: 6px;
          }
          .logo-placeholder {
            width: 55px;
            height: 55px;
            background: rgba(255,255,255,0.2);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
            font-weight: bold;
          }
          .info-box {
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            border-radius: 6px;
            padding: 10px 14px;
            margin-bottom: 12px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .info-label {
            font-size: 10px;
            color: #6b7280;
            font-weight: 500;
          }
          .info-value {
            font-size: 11px;
            font-weight: 600;
            color: #065f46;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
            border-radius: 6px;
            overflow: hidden;
            border: 1px solid #d1d5db;
          }
          thead th {
            background: #065f46;
            color: white;
            padding: 8px 6px;
            font-weight: 600;
            text-align: center;
            font-size: 10px;
            border: none;
            border-left: 1px solid rgba(255,255,255,0.15);
          }
          thead th:last-child { border-left: none; }
          td {
            padding: 6px;
            text-align: center;
            border-bottom: 1px solid #e5e7eb;
            border-left: 1px solid #e5e7eb;
          }
          td:last-child { border-left: none; }
          tr:nth-child(even) { background: #f9fafb; }
          tr:nth-child(odd) { background: white; }
          tr:hover { background: #f0fdf4; }
          .num-col { width: 28px; color: #9ca3af; font-size: 9px; }
          .name-col { text-align: right; padding-right: 10px; min-width: 140px; font-size: 10px; font-weight: 500; }
          .type-col { width: 70px; font-size: 9px; color: #6b7280; }
          .amount-col { width: 90px; font-weight: 500; }
          .amount-col.debit { color: #dc2626; }
          .amount-col.credit { color: #16a34a; }
          .totals-row td {
            background: #f0fdf4;
            font-weight: 700;
            font-size: 10.5px;
            border-top: 2px solid #065f46;
            padding: 8px 6px;
          }
          .summary-box {
            margin-top: 10px;
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            border-radius: 6px;
            padding: 8px 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
          }
          .summary-item {
            text-align: center;
          }
          .summary-label {
            font-size: 9px;
            color: #6b7280;
          }
          .summary-value {
            font-size: 11px;
            font-weight: 700;
          }
          .footer {
            margin-top: 10px;
            text-align: center;
            font-size: 8px;
            color: #9ca3af;
            padding-top: 8px;
            border-top: 1px solid #e5e7eb;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-name">${company?.name || ''}</div>
            ${company?.address ? `<div class="company-detail">${company.address}</div>` : ''}
            ${company?.phone ? `<div class="company-detail">${company.phone}</div>` : ''}
          </div>
          <div class="logo-section">
            ${company?.logo ? `<img src="${company.logo}" alt="Logo" />` : `<div class="logo-placeholder">${(company?.name || '').charAt(0)}</div>`}
          </div>
        </div>

        <div class="info-box">
          <div><span class="info-label">التقرير: </span><span class="info-value">ميزان المراجعة</span></div>
          <div><span class="info-label">العملة: </span><span class="info-value">${currencySymbol} ${selectedCurrency}</span></div>
          <div><span class="info-label">التاريخ: </span><span class="info-value">${currentDate}</span></div>
          <div><span class="info-label">عدد الحسابات: </span><span class="info-value">${activeRows.length}</span></div>
        </div>

        <table>
          <thead>
            <tr>
              <th>م</th>
              <th>اسم الحساب</th>
              <th>النوع</th>
              <th>مدين</th>
              <th>دائن</th>
            </tr>
          </thead>
          <tbody>
            ${tableRows}
            <tr class="totals-row">
              <td colspan="3" style="text-align: center; font-size: 10px;">المجموع</td>
              <td style="color: #dc2626;">${totalDebit.toLocaleString("en-US")}</td>
              <td style="color: #16a34a;">${totalCredit.toLocaleString("en-US")}</td>
            </tr>
          </tbody>
        </table>

        <div class="summary-box">
          <div class="summary-item">
            <div class="summary-label">إجمالي المدين</div>
            <div class="summary-value" style="color: #dc2626;">${totalDebit.toLocaleString("en-US")}</div>
          </div>
          <div class="summary-item">
            <div class="summary-label">إجمالي الدائن</div>
            <div class="summary-value" style="color: #16a34a;">${totalCredit.toLocaleString("en-US")}</div>
          </div>
          <div class="summary-item">
            <div class="summary-label">فرق الطرفين</div>
            <div class="summary-value" style="color: ${differenceColor};">${differenceValue.toLocaleString("en-US")}</div>
          </div>
        </div>

        <div class="footer">
          تم الاستخراج بتاريخ ${currentDate}${company?.name ? ` - ${company.name}` : ''}
        </div>
      </body>
      </html>
    `;
  };

  const handleSharePDF = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const html = await buildTrialBalanceHtml();
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { UTI: ".pdf", mimeType: "application/pdf" });
      }
    } catch (error) {
      console.error("Share PDF error:", error);
    }
  };

  const handlePrintPDF = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const html = await buildTrialBalanceHtml();
      await Print.printAsync({ html });
    } catch (error) {
      console.error("Print error:", error);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const renderRow = ({ item, index }: { item: TrialBalanceRow; index: number }) => {
    const hasBalance = item.debitBalance > 0 || item.creditBalance > 0;
    if (!hasBalance) return null;

    return (
      <View style={[styles.row, { backgroundColor: index % 2 === 0 ? theme.backgroundSecondary : theme.backgroundDefault }]}>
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

      <View style={styles.exportButtonsRow}>
        <Pressable
          onPress={handleSharePDF}
          style={[styles.exportButton, { backgroundColor: theme.primary, flex: 1 }]}
        >
          <Feather name="share-2" size={18} color="#FFFFFF" />
          <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginRight: Spacing.sm }}>
            مشاركة PDF
          </ThemedText>
        </Pressable>
        <Pressable
          onPress={handlePrintPDF}
          style={[styles.exportButton, { backgroundColor: theme.success, flex: 1 }]}
        >
          <Feather name="printer" size={18} color="#FFFFFF" />
          <ThemedText style={{ color: "#FFFFFF", fontWeight: "600", marginRight: Spacing.sm }}>
            طباعة
          </ThemedText>
        </Pressable>
      </View>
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
  exportButtonsRow: {
    flexDirection: "row-reverse",
    gap: Spacing.sm,
    marginTop: Spacing.lg,
  },
  exportButton: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    gap: Spacing.sm,
  },
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
});
