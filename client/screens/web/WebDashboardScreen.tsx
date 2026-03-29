import React, { useState, useCallback, useEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator, Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { GlassCard } from "../../components/web/GlassCard";
import {
  WebColors, WebSpacing, WebTypography, WebBorderRadius,
} from "../../constants/webTheme";
import {
  getTransactions, getAccounts, getCommissions, getSettings, AppSettings,
} from "../../lib/storage";
import { Transaction, Account, Commission, getCurrencySymbol, getExchangeRate } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

const TYPE_MAP: Record<string, { label: string; icon: keyof typeof Feather.glyphMap; color: string }> = {
  transfer: { label: "حوالة واردة", icon: "arrow-down-left", color: WebColors.accent.success },
  outgoing_transfer: { label: "حوالة صادرة", icon: "arrow-up-right", color: WebColors.accent.error },
  bank_deposit: { label: "إيداع بنكي", icon: "credit-card", color: WebColors.accent.info },
  receipt: { label: "قبض", icon: "arrow-down-left", color: WebColors.accent.success },
  payment: { label: "صرف", icon: "arrow-up-right", color: WebColors.accent.error },
  exchange: { label: "صرف عملات", icon: "repeat", color: WebColors.accent.warning },
  journal_entry: { label: "قيد مزدوج", icon: "book-open", color: WebColors.primary },
  accounting_entry: { label: "قيد محاسبي", icon: "layers", color: WebColors.primary },
};

export default function WebDashboardScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [settings, setSettings] = useState<AppSettings>({
    activeCurrencies: ["USD"],
    defaultCurrency: "USD",
    company: { name: "", address: "", phone: "" },
    cities: [],
  });
  const [loading, setLoading] = useState(true);
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    const [txns, accts, comms, sett] = await Promise.all([
      getTransactions(), getAccounts(), getCommissions(), getSettings(),
    ]);
    setTransactions(txns);
    setAccounts(accts);
    setCommissions(comms);
    setSettings(sett);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const activeCurrencies = settings.activeCurrencies || ["USD"];
  const systemCashBox = accounts.find((a) => a.type === "system" && a.systemType === "cash_box");

  const cashBalances = activeCurrencies.map((currency) => ({
    currency,
    amount: systemCashBox?.balances?.[currency] || 0,
  }));

  const totalUSD = cashBalances.reduce((sum, bal) => {
    const rate = getExchangeRate(bal.currency, "USD");
    return sum + bal.amount * rate;
  }, 0);

  const activeCurrencyForDisplay = selectedCurrency || activeCurrencies[0] || "USD";
  const cashForCurrency = systemCashBox?.balances?.[activeCurrencyForDisplay] || 0;

  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const todayTime = todayStart.getTime();
  const todayTxns = transactions.filter((t) => new Date(t.createdAt).getTime() >= todayTime);

  const filteredByTime = selectedCurrency
    ? todayTxns.filter((t) => t.currency === selectedCurrency || !t.currency)
    : todayTxns;

  const receiptsTotal = filteredByTime
    .filter((t) => t.type === "receipt" && t.status === "completed")
    .reduce((s, t) => s + t.amount, 0);

  const paymentsTotal = filteredByTime
    .filter((t) => t.type === "payment" && t.status === "completed")
    .reduce((s, t) => s + t.amount, 0);

  const filteredComm = selectedCurrency
    ? commissions.filter((c) => c.currency === selectedCurrency || !c.currency)
    : commissions;

  const earnedCommissions = filteredComm
    .filter((c) => c.type === "earned" && c.status === "completed")
    .reduce((s, c) => s + c.amount, 0);

  const paidCommissions = filteredComm
    .filter((c) => c.type === "paid" && c.status === "completed")
    .reduce((s, c) => s + c.amount, 0);

  const transfersToday = todayTxns.filter((t) => t.type === "transfer" || t.type === "outgoing_transfer").length;
  const depositsToday = todayTxns.filter((t) => t.type === "bank_deposit").length;

  const recentTransactions = transactions.slice(0, 10);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={WebColors.primary} />
        <Text style={styles.loadingText}>جاري تحميل البيانات...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      {/* Balance hero card */}
      <View style={styles.heroCard}>
        <LinearGradient
          colors={[WebColors.sidebar.top, WebColors.sidebar.mid, WebColors.sidebar.bottom]}
          start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
          style={styles.heroGradient}
        >
          <View style={styles.heroLeft}>
            <View style={styles.heroIconBox}>
              <Feather name="briefcase" size={24} color="rgba(255,255,255,0.8)" />
            </View>
            <View style={styles.heroRefreshBtn}>
              <Pressable onPress={loadData}>
                <Feather name="refresh-cw" size={15} color="rgba(255,255,255,0.7)" />
              </Pressable>
            </View>
          </View>
          <View style={styles.heroRight}>
            <Text style={styles.heroLabel}>
              {selectedCurrency ? `رصيد الصندوق - ${selectedCurrency}` : "رصيد الصندوق الإجمالي"}
            </Text>
            {selectedCurrency ? (
              <Text style={styles.heroBalance}>
                {getCurrencySymbol(selectedCurrency)} {cashForCurrency.toLocaleString("en-US")}
              </Text>
            ) : (
              <Text style={styles.heroBalance}>
                ${totalUSD.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </Text>
            )}
            <View style={styles.currencyBadges}>
              {cashBalances.filter((b) => b.amount !== 0).map((bal) => (
                <View key={bal.currency} style={styles.currencyBadge}>
                  <Text style={styles.currencyBadgeText}>
                    {getCurrencySymbol(bal.currency)} {bal.amount.toLocaleString("en-US")}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </LinearGradient>
      </View>

      {/* Currency filter */}
      {activeCurrencies.length > 1 && (
        <View style={styles.currencyFilterRow}>
          <Pressable
            style={[styles.currencyFilterTab, selectedCurrency === null && styles.currencyFilterTabActive]}
            onPress={() => setSelectedCurrency(null)}
          >
            <Text style={[styles.currencyFilterText, selectedCurrency === null && styles.currencyFilterTextActive]}>
              الكل
            </Text>
          </Pressable>
          {activeCurrencies.map((c) => (
            <Pressable
              key={c}
              style={[styles.currencyFilterTab, selectedCurrency === c && styles.currencyFilterTabActive]}
              onPress={() => setSelectedCurrency(selectedCurrency === c ? null : c)}
            >
              <Text style={[styles.currencyFilterText, selectedCurrency === c && styles.currencyFilterTextActive]}>
                {c}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {/* KPI Stats grid */}
      <View style={styles.statsGrid}>
        <KPICard
          icon="arrow-down-left"
          label="قبض اليوم"
          value={receiptsTotal.toLocaleString("en-US")}
          color={WebColors.stat.income.icon}
          bg={WebColors.stat.income.bg}
          textColor={WebColors.stat.income.text}
          onPress={() => onNavigate?.("CashTransactions")}
        />
        <KPICard
          icon="arrow-up-right"
          label="صرف اليوم"
          value={paymentsTotal.toLocaleString("en-US")}
          color={WebColors.stat.expense.icon}
          bg={WebColors.stat.expense.bg}
          textColor={WebColors.stat.expense.text}
          onPress={() => onNavigate?.("CashTransactions")}
        />
        <KPICard
          icon="trending-up"
          label="عمولات محققة"
          value={earnedCommissions.toLocaleString("en-US")}
          color={WebColors.stat.commEarned.icon}
          bg={WebColors.stat.commEarned.bg}
          textColor={WebColors.stat.commEarned.text}
          onPress={() => onNavigate?.("Transfers")}
        />
        <KPICard
          icon="trending-down"
          label="عمولات مدفوعة"
          value={paidCommissions.toLocaleString("en-US")}
          color={WebColors.stat.commPaid.icon}
          bg={WebColors.stat.commPaid.bg}
          textColor={WebColors.stat.commPaid.text}
          onPress={() => onNavigate?.("Transfers")}
        />
        <KPICard
          icon="send"
          label="حوالات اليوم"
          value={String(transfersToday)}
          suffix="معاملة"
          color={WebColors.stat.transfers.icon}
          bg={WebColors.stat.transfers.bg}
          textColor={WebColors.stat.transfers.text}
          onPress={() => onNavigate?.("Transfers")}
        />
        <KPICard
          icon="credit-card"
          label="إيداعات اليوم"
          value={String(depositsToday)}
          suffix="إيداع"
          color={WebColors.stat.deposits.icon}
          bg={WebColors.stat.deposits.bg}
          textColor={WebColors.stat.deposits.text}
          onPress={() => onNavigate?.("BankDeposits")}
        />
      </View>

      {/* Quick actions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>الوصول السريع</Text>
      </View>
      <View style={styles.quickActions}>
        {[
          { key: "Transfers", label: "الحوالات", icon: "send" as const, color: WebColors.stat.transfers },
          { key: "BankDeposits", label: "الإيداعات", icon: "credit-card" as const, color: WebColors.stat.deposits },
          { key: "CurrencyExchange", label: "صرف العملات", icon: "repeat" as const, color: WebColors.stat.commPaid },
          { key: "CashTransactions", label: "القبض والصرف", icon: "dollar-sign" as const, color: WebColors.stat.income },
          { key: "JournalEntries", label: "القيود", icon: "book-open" as const, color: WebColors.stat.commEarned },
          { key: "Accounts", label: "الحسابات", icon: "bar-chart-2" as const, color: WebColors.stat.expense },
        ].map((item) => (
          <Pressable key={item.key} onPress={() => onNavigate?.(item.key)} style={[styles.quickActionBtn, { backgroundColor: item.color.bg }]}>
            <View style={[styles.quickActionIcon, { backgroundColor: `${item.color.icon}20` }]}>
              <Feather name={item.icon} size={20} color={item.color.icon} />
            </View>
            <Text style={[styles.quickActionLabel, { color: item.color.text }]}>{item.label}</Text>
          </Pressable>
        ))}
      </View>

      {/* Recent transactions */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>آخر المعاملات</Text>
        <Pressable onPress={() => onNavigate?.("Transfers")} style={styles.viewAllBtn}>
          <Text style={styles.viewAllText}>عرض الكل</Text>
          <Feather name="chevron-left" size={14} color={WebColors.primary} />
        </Pressable>
      </View>

      <GlassCard style={styles.transactionsCard}>
        {recentTransactions.length > 0 ? (
          recentTransactions.map((txn, index) => (
            <TxnRow key={txn.id} transaction={txn} isLast={index === recentTransactions.length - 1} />
          ))
        ) : (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconBox}>
              <Feather name="inbox" size={28} color={WebColors.text.muted} />
            </View>
            <Text style={styles.emptyText}>لا توجد معاملات بعد</Text>
          </View>
        )}
      </GlassCard>

    </ScrollView>
  );
}

function KPICard({
  icon, label, value, suffix, color, bg, textColor, onPress,
}: {
  icon: keyof typeof Feather.glyphMap; label: string; value: string;
  suffix?: string; color: string; bg: string; textColor: string; onPress?: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      style={[styles.kpiCard, { backgroundColor: bg }, hovered && styles.kpiCardHover]}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
    >
      <View style={[styles.kpiIconBox, { backgroundColor: `${color}20` }]}>
        <Feather name={icon} size={18} color={color} />
      </View>
      <Text style={styles.kpiLabel}>{label}</Text>
      <View style={styles.kpiValueRow}>
        <Text style={[styles.kpiValue, { color: textColor }]}>{value}</Text>
        {suffix ? <Text style={[styles.kpiSuffix, { color }]}>{suffix}</Text> : null}
      </View>
    </Pressable>
  );
}

function TxnRow({ transaction, isLast }: { transaction: Transaction; isLast: boolean }) {
  const [hovered, setHovered] = useState(false);
  const info = TYPE_MAP[transaction.type] || { label: transaction.type, icon: "circle" as const, color: WebColors.text.muted };

  return (
    <Pressable
      style={[styles.txnRow, !isLast && styles.txnRowBorder, hovered && styles.txnRowHover]}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
    >
      <View style={[styles.txnIconBox, { backgroundColor: `${info.color}15` }]}>
        <Feather name={info.icon} size={16} color={info.color} />
      </View>
      <View style={styles.txnInfo}>
        <Text style={styles.txnType}>{info.label}</Text>
        <Text style={styles.txnNotes} numberOfLines={1}>{transaction.notes || "بدون وصف"}</Text>
      </View>
      <View style={styles.txnRight}>
        <Text style={[styles.txnAmount, { color: info.color }]}>
          {getCurrencySymbol(transaction.currency || "USD")} {transaction.amount.toLocaleString("en-US")}
        </Text>
        <Text style={styles.txnDate}>
          {new Date(transaction.createdAt).toLocaleDateString("ar-IQ")}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: {
    padding: WebSpacing.pageHorizontalPadding,
    paddingTop: WebSpacing.pageVerticalPadding,
    paddingBottom: 40,
  },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  loadingText: { ...WebTypography.body, color: WebColors.text.muted },

  // Hero
  heroCard: {
    borderRadius: WebBorderRadius.card + 2,
    overflow: "hidden",
    marginBottom: WebSpacing.cardGap,
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(12,122,102,0.20)" } : {}),
  },
  heroGradient: { padding: 28, flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  heroLeft: { gap: 8, alignItems: "flex-start" },
  heroIconBox: {
    width: 48, height: 48, borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.15)", alignItems: "center", justifyContent: "center",
  },
  heroRefreshBtn: {
    width: 32, height: 32, borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.10)", alignItems: "center", justifyContent: "center",
  },
  heroRight: { alignItems: "flex-end", flex: 1 },
  heroLabel: { fontSize: 13, color: "rgba(255,255,255,0.75)", marginBottom: 4, textAlign: "right" },
  heroBalance: { ...WebTypography.balance, marginBottom: 12, textAlign: "right" },
  currencyBadges: { flexDirection: "row", flexWrap: "wrap", gap: 6, justifyContent: "flex-end" },
  currencyBadge: {
    backgroundColor: "rgba(255,255,255,0.18)", paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16,
  },
  currencyBadgeText: { fontSize: 12, color: "#ffffff", fontWeight: "600" },

  // Currency filter
  currencyFilterRow: {
    flexDirection: "row", gap: 8, marginBottom: WebSpacing.cardGap, flexWrap: "wrap",
  },
  currencyFilterTab: {
    paddingHorizontal: 18, paddingVertical: 8, borderRadius: 20,
    backgroundColor: WebColors.glass.background, borderWidth: 1.5, borderColor: WebColors.glass.border,
  },
  currencyFilterTabActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  currencyFilterText: { fontSize: 13, color: WebColors.text.secondary, fontWeight: "600" as const },
  currencyFilterTextActive: { color: "#fff" },

  // Stats
  statsGrid: {
    flexDirection: "row", flexWrap: "wrap", gap: WebSpacing.cardGap, marginBottom: WebSpacing.sectionGap,
  },
  kpiCard: {
    flex: 1, minWidth: 160, borderRadius: WebBorderRadius.card, padding: 18,
    gap: 8, borderWidth: 1, borderColor: "transparent",
    ...(Platform.OS === "web" ? { cursor: "pointer" } as any : {}),
  },
  kpiCardHover: { ...(Platform.OS === "web" ? { transform: [{ translateY: -2 }] } : {}) },
  kpiIconBox: { width: 40, height: 40, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  kpiLabel: { fontSize: 12, color: WebColors.text.secondary, textAlign: "right" },
  kpiValueRow: { flexDirection: "row", alignItems: "baseline", gap: 4, justifyContent: "flex-end" },
  kpiValue: { fontSize: 22, fontWeight: "700", textAlign: "right" },
  kpiSuffix: { fontSize: 11, fontWeight: "500" },

  // Quick actions
  sectionHeader: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    marginBottom: 14,
  },
  sectionTitle: { ...WebTypography.sectionHeading },
  viewAllBtn: { flexDirection: "row", alignItems: "center", gap: 4 },
  viewAllText: { fontSize: 13, color: WebColors.primary, fontWeight: "600" },
  quickActions: {
    flexDirection: "row", flexWrap: "wrap", gap: 12, marginBottom: WebSpacing.sectionGap,
  },
  quickActionBtn: {
    flexDirection: "row", alignItems: "center", gap: 10,
    paddingHorizontal: 16, paddingVertical: 12,
    borderRadius: WebBorderRadius.button,
    ...(Platform.OS === "web" ? { cursor: "pointer" } as any : {}),
  },
  quickActionIcon: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  quickActionLabel: { fontSize: 13, fontWeight: "600" },

  // Transactions
  transactionsCard: { padding: 0, overflow: "hidden" },
  txnRow: { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  txnRowBorder: { borderBottomWidth: 1, borderBottomColor: WebColors.glass.border },
  txnRowHover: { backgroundColor: WebColors.primarySoft },
  txnIconBox: { width: 38, height: 38, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  txnInfo: { flex: 1 },
  txnType: { fontSize: 13, fontWeight: "600", color: WebColors.text.primary, textAlign: "right" },
  txnNotes: { fontSize: 12, color: WebColors.text.muted, textAlign: "right", marginTop: 1 },
  txnRight: { alignItems: "flex-end" },
  txnAmount: { fontSize: 13, fontWeight: "700" },
  txnDate: { fontSize: 11, color: WebColors.text.muted, marginTop: 2 },

  // Empty
  emptyState: { alignItems: "center", justifyContent: "center", padding: 48, gap: 10 },
  emptyIconBox: {
    width: 56, height: 56, borderRadius: 16,
    backgroundColor: "rgba(12,122,102,0.06)", alignItems: "center", justifyContent: "center",
  },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted },
});
