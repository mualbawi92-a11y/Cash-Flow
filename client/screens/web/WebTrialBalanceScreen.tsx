import React, { useState, useCallback, useEffect, useMemo } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getAccounts, getSettings, recalculateAllBalances } from "../../lib/storage";
import { Account, getCurrencySymbol } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

interface TrialRow {
  id: string;
  name: string;
  type: string;
  debit: number;
  credit: number;
}

const TYPE_LABELS: Record<string, string> = {
  client: "عميل", supplier: "مورد", bank: "بنك",
  cash: "صندوق", system: "نظام", expense: "مصاريف", revenue: "إيرادات",
};

export default function WebTrialBalanceScreen({ onNavigate }: Props) {
  const [allAccounts, setAllAccounts] = useState<Account[]>([]);
  const [rows, setRows] = useState<TrialRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [currencies, setCurrencies] = useState<string[]>(["IQD"]);
  const [selectedCurrency, setSelectedCurrency] = useState("IQD");

  const loadData = useCallback(async () => {
    setLoading(true);
    await recalculateAllBalances();
    const [accounts, settings] = await Promise.all([getAccounts(), getSettings()]);
    const activeCurrencies = settings.activeCurrencies || ["IQD"];
    setCurrencies(activeCurrencies);
    setAllAccounts(accounts);
    setSelectedCurrency(prev =>
      activeCurrencies.includes(prev) ? prev : (activeCurrencies[0] || "IQD")
    );
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    if (allAccounts.length === 0) return;
    const result: TrialRow[] = allAccounts
      .filter(a => {
        const bal = a.balances?.[selectedCurrency] ?? (a.currency === selectedCurrency ? a.balance ?? 0 : 0);
        return bal !== 0;
      })
      .map((a) => {
        const bal = a.balances?.[selectedCurrency] ?? (a.currency === selectedCurrency ? a.balance ?? 0 : 0);
        return {
          id: a.id,
          name: a.name,
          type: a.type,
          debit: bal < 0 ? Math.abs(bal) : 0,
          credit: bal > 0 ? bal : 0,
        };
      });
    setRows(result);
  }, [allAccounts, selectedCurrency]);

  const totalDebit = useMemo(() => rows.reduce((s, r) => s + r.debit, 0), [rows]);
  const totalCredit = useMemo(() => rows.reduce((s, r) => s + r.credit, 0), [rows]);

  const handlePrint = () => {
    if (typeof window === "undefined") return;
    const sym = getCurrencySymbol(selectedCurrency);
    const rowsHtml = rows.map(r => `
      <tr>
        <td style="text-align:right;padding:8px 12px;border-bottom:1px solid #eee">${r.name}</td>
        <td style="text-align:center;padding:8px 12px;border-bottom:1px solid #eee">${TYPE_LABELS[r.type] || r.type}</td>
        <td style="text-align:center;color:#EF4444;padding:8px 12px;border-bottom:1px solid #eee">${r.debit > 0 ? r.debit.toLocaleString("en-US") : ""}</td>
        <td style="text-align:center;color:#10B981;padding:8px 12px;border-bottom:1px solid #eee">${r.credit > 0 ? r.credit.toLocaleString("en-US") : ""}</td>
      </tr>`).join("");
    const html = `
      <html dir="rtl"><head><meta charset="utf-8"/>
      <style>body{font-family:Tajawal,Arial,sans-serif;direction:rtl;margin:20px}
      table{width:100%;border-collapse:collapse}th{background:#0C7A66;color:#fff;padding:10px 12px}
      .total{font-weight:bold;background:#f5f5f5}</style>
      <link href="https://fonts.googleapis.com/css2?family=Tajawal&display=swap" rel="stylesheet"/>
      </head><body>
      <h2 style="color:#0C7A66;text-align:center">ميزان المراجعة - ${selectedCurrency}</h2>
      <table>
        <thead><tr><th>اسم الحساب</th><th>النوع</th><th>مدين (${sym})</th><th>دائن (${sym})</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
        <tfoot><tr class="total">
          <td colspan="2" style="text-align:right;padding:10px 12px">الإجمالي</td>
          <td style="text-align:center;padding:10px 12px">${totalDebit.toLocaleString("en-US")}</td>
          <td style="text-align:center;padding:10px 12px">${totalCredit.toLocaleString("en-US")}</td>
        </tr></tfoot>
      </table></body></html>`;
    const win = window.open("", "_blank");
    if (win) { win.document.write(html); win.document.close(); win.print(); }
  };

  if (loading) {
    return <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  const sym = getCurrencySymbol(selectedCurrency);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.titleRow}>
        <View style={styles.actions}>
          <Pressable style={styles.refreshBtn} onPress={loadData}>
            <Feather name="refresh-cw" size={16} color={WebColors.primary} />
          </Pressable>
          <Pressable style={styles.printBtn} onPress={handlePrint}>
            <Feather name="printer" size={16} color="#fff" />
            <Text style={styles.printBtnText}>طباعة</Text>
          </Pressable>
        </View>
        <Text style={styles.pageTitle}>ميزان المراجعة</Text>
      </View>

      <View style={styles.currencyRow}>
        {currencies.map((c) => (
          <Pressable
            key={c}
            style={[styles.currencyTab, selectedCurrency === c && styles.currencyTabActive]}
            onPress={() => setSelectedCurrency(c)}
          >
            <Text style={[styles.currencyTabText, selectedCurrency === c && styles.currencyTabTextActive]}>{c}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.summaryRow}>
        <GlassCard style={[styles.summaryCard, { borderColor: `${WebColors.accent.error}30` }]}>
          <Text style={styles.summaryLabel}>إجمالي المدين</Text>
          <Text style={[styles.summaryValue, { color: WebColors.accent.error }]}>
            {sym} {totalDebit.toLocaleString("en-US")}
          </Text>
        </GlassCard>
        <GlassCard style={[styles.summaryCard, { borderColor: `${WebColors.accent.success}30` }]}>
          <Text style={styles.summaryLabel}>إجمالي الدائن</Text>
          <Text style={[styles.summaryValue, { color: WebColors.accent.success }]}>
            {sym} {totalCredit.toLocaleString("en-US")}
          </Text>
        </GlassCard>
        <GlassCard style={[styles.summaryCard, {
          borderColor: Math.abs(totalDebit - totalCredit) < 0.01
            ? `${WebColors.accent.success}30` : `${WebColors.accent.error}30`
        }]}>
          <Text style={styles.summaryLabel}>الميزان</Text>
          <Text style={[styles.summaryValue, {
            color: Math.abs(totalDebit - totalCredit) < 0.01 ? WebColors.accent.success : WebColors.accent.error
          }]}>
            {sym} {Math.abs(totalDebit - totalCredit).toLocaleString("en-US")}
          </Text>
        </GlassCard>
      </View>

      <GlassCard style={styles.tableCard}>
        <View style={styles.tableHeader}>
          <Text style={[styles.th, { flex: 2 }]}>اسم الحساب</Text>
          <Text style={[styles.th, { flex: 1 }]}>النوع</Text>
          <Text style={[styles.th, { flex: 1 }]}>مدين</Text>
          <Text style={[styles.th, { flex: 1 }]}>دائن</Text>
        </View>
        {rows.length > 0 ? rows.map((row, i) => (
          <View key={row.id} style={[styles.tableRow, i < rows.length - 1 && styles.tableRowBorder]}>
            <Text style={[styles.td, { flex: 2, fontWeight: "600", color: WebColors.text.primary }]} numberOfLines={1}>{row.name}</Text>
            <View style={{ flex: 1, alignItems: "center" }}>
              <View style={styles.typeBadge}>
                <Text style={styles.typeBadgeText}>{TYPE_LABELS[row.type] || row.type}</Text>
              </View>
            </View>
            <Text style={[styles.td, { flex: 1, color: row.debit > 0 ? WebColors.accent.error : WebColors.text.muted, textAlign: "center" }]}>
              {row.debit > 0 ? row.debit.toLocaleString("en-US") : "-"}
            </Text>
            <Text style={[styles.td, { flex: 1, color: row.credit > 0 ? WebColors.accent.success : WebColors.text.muted, textAlign: "center" }]}>
              {row.credit > 0 ? row.credit.toLocaleString("en-US") : "-"}
            </Text>
          </View>
        )) : (
          <View style={styles.emptyState}>
            <Feather name="bar-chart-2" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد بيانات</Text>
          </View>
        )}
        <View style={styles.totalRow}>
          <Text style={[styles.totalLabel, { flex: 3 }]}>الإجمالي</Text>
          <Text style={[styles.totalVal, { flex: 1, color: WebColors.accent.error }]}>
            {totalDebit.toLocaleString("en-US")}
          </Text>
          <Text style={[styles.totalVal, { flex: 1, color: WebColors.accent.success }]}>
            {totalCredit.toLocaleString("en-US")}
          </Text>
        </View>
      </GlassCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center" },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: WebSpacing.cardGap },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, textAlign: "right" } as any,
  actions: { flexDirection: "row", gap: 10 },
  refreshBtn: {
    width: 40, height: 40, borderRadius: 10, borderWidth: 1.5, borderColor: WebColors.glass.border,
    backgroundColor: WebColors.glass.background, alignItems: "center", justifyContent: "center",
  },
  printBtn: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: WebColors.primary,
    paddingHorizontal: 18, paddingVertical: 10, borderRadius: 10,
  },
  printBtnText: { ...WebTypography.caption, color: "#fff", fontWeight: "700" } as any,
  currencyRow: { flexDirection: "row", gap: 10, marginBottom: WebSpacing.cardGap, flexWrap: "wrap" },
  currencyTab: {
    paddingHorizontal: 20, paddingVertical: 9, borderRadius: 20,
    backgroundColor: WebColors.glass.background, borderWidth: 1.5, borderColor: WebColors.glass.border,
  },
  currencyTabActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  currencyTabText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  currencyTabTextActive: { color: "#fff" },
  summaryRow: { flexDirection: "row", gap: WebSpacing.cardGap, marginBottom: WebSpacing.cardGap },
  summaryCard: { flex: 1, padding: 20, borderWidth: 1.5 },
  summaryLabel: { ...WebTypography.caption, color: WebColors.text.secondary, textAlign: "center", marginBottom: 6 } as any,
  summaryValue: { ...WebTypography.sectionHeading, textAlign: "center", fontWeight: "700" } as any,
  tableCard: { padding: 0, overflow: "hidden" },
  tableHeader: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "rgba(12,122,102,0.06)",
    paddingHorizontal: 20, paddingVertical: 14,
  },
  th: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "700", textAlign: "right" } as any,
  tableRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14 },
  tableRowBorder: { borderBottomWidth: 1, borderBottomColor: "rgba(0,0,0,0.05)" },
  td: { ...WebTypography.caption, color: WebColors.text.secondary, textAlign: "right" } as any,
  typeBadge: {
    backgroundColor: WebColors.primarySoft, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
  },
  typeBadgeText: { ...WebTypography.caption, color: WebColors.primary, fontSize: 11 } as any,
  totalRow: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 20, paddingVertical: 14,
    backgroundColor: "rgba(12,122,102,0.06)", borderTopWidth: 1, borderTopColor: "rgba(12,122,102,0.12)",
  },
  totalLabel: { ...WebTypography.caption, color: WebColors.text.primary, fontWeight: "700", textAlign: "right" } as any,
  totalVal: { ...WebTypography.caption, fontWeight: "700", textAlign: "center" } as any,
  emptyState: { alignItems: "center", justifyContent: "center", padding: 60 },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted, marginTop: 16 } as any,
});
