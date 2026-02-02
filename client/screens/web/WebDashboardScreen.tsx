import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography, WebBorderRadius } from "../../constants/webTheme";
import { getTransactions, getAccounts, getCommissions, getSettings, AppSettings } from "../../lib/storage";
import { Transaction, Account, Commission, CURRENCIES, getCurrencySymbol, getExchangeRate } from "../../types/transaction";

type Props = {
  onNavigate?: (screen: string) => void;
};

export default function WebDashboardScreen({ onNavigate }: Props) {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ activeCurrencies: ["USD"], defaultCurrency: "USD", company: { name: "", address: "", phone: "" }, cities: [] });
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const [txns, accts, comms, sett] = await Promise.all([
      getTransactions(),
      getAccounts(),
      getCommissions(),
      getSettings(),
    ]);
    setTransactions(txns);
    setAccounts(accts);
    setCommissions(comms);
    setSettings(sett);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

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

  const receiptsTotal = transactions
    .filter((t) => t.type === "receipt" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const paymentsTotal = transactions
    .filter((t) => t.type === "payment" && t.status === "completed")
    .reduce((sum, t) => sum + t.amount, 0);

  const earnedCommissions = commissions
    .filter((c) => c.type === "earned" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const paidCommissions = commissions
    .filter((c) => c.type === "paid" && c.status === "completed")
    .reduce((sum, c) => sum + c.amount, 0);

  const recentTransactions = transactions.slice(0, 8);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={WebColors.primary} />
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container} 
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>لوحة التحكم</Text>

      <View style={styles.heroCard}>
        <LinearGradient
          colors={[WebColors.primary, WebColors.primaryLight]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroGradient}
        >
          <View style={styles.heroContent}>
            <Text style={styles.heroLabel}>رصيد الصندوق الكلي</Text>
            <Text style={styles.heroBalance}>
              ${totalUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </Text>
            <View style={styles.currencyBadges}>
              {cashBalances.map((bal) => (
                <View key={bal.currency} style={styles.currencyBadge}>
                  <Text style={styles.currencyBadgeText}>
                    {getCurrencySymbol(bal.currency)} {bal.amount.toLocaleString()}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        </LinearGradient>
      </View>

      <View style={styles.statsGrid}>
        <StatCardWeb
          icon="arrow-down-left"
          label="القبض"
          value={receiptsTotal.toLocaleString()}
          color={WebColors.accent.success}
        />
        <StatCardWeb
          icon="arrow-up-right"
          label="الصرف"
          value={paymentsTotal.toLocaleString()}
          color={WebColors.accent.error}
        />
        <StatCardWeb
          icon="trending-up"
          label="عمولات محققة"
          value={earnedCommissions.toLocaleString()}
          color={WebColors.accent.success}
        />
        <StatCardWeb
          icon="trending-down"
          label="عمولات مدفوعة"
          value={paidCommissions.toLocaleString()}
          color={WebColors.accent.warning}
        />
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>آخر المعاملات</Text>
        <Pressable onPress={() => onNavigate?.("Transfers")}>
          <Text style={styles.viewAllLink}>عرض الكل</Text>
        </Pressable>
      </View>

      <GlassCard style={styles.transactionsCard}>
        {recentTransactions.length > 0 ? (
          recentTransactions.map((txn, index) => (
            <TransactionRowWeb 
              key={txn.id} 
              transaction={txn}
              isLast={index === recentTransactions.length - 1}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="inbox" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد معاملات بعد</Text>
          </View>
        )}
      </GlassCard>
    </ScrollView>
  );
}

function StatCardWeb({ 
  icon, 
  label, 
  value, 
  color 
}: { 
  icon: keyof typeof Feather.glyphMap; 
  label: string; 
  value: string; 
  color: string;
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <Pressable
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <GlassCard 
        style={[
          styles.statCard,
          isHovered && styles.statCardHovered,
        ]}
      >
        <View style={[styles.statIcon, { backgroundColor: `${color}20` }]}>
          <Feather name={icon} size={24} color={color} />
        </View>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </GlassCard>
    </Pressable>
  );
}

function TransactionRowWeb({ 
  transaction, 
  isLast 
}: { 
  transaction: Transaction; 
  isLast: boolean;
}) {
  const [isHovered, setIsHovered] = useState(false);

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      transfer: "حوالة واردة",
      outgoing_transfer: "حوالة صادرة",
      bank_deposit: "إيداع بنكي",
      receipt: "قبض",
      payment: "صرف",
      exchange: "صرف عملات",
      journal_entry: "قيد مزدوج",
    };
    return labels[type] || type;
  };

  const getTypeColor = (type: string) => {
    if (type === "receipt" || type === "transfer") return WebColors.accent.success;
    if (type === "payment" || type === "outgoing_transfer") return WebColors.accent.error;
    return WebColors.primaryLight;
  };

  return (
    <Pressable
      style={[
        styles.transactionRow,
        !isLast && styles.transactionRowBorder,
        isHovered && styles.transactionRowHovered,
      ]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.transactionIcon, { backgroundColor: `${getTypeColor(transaction.type)}15` }]}>
        <Feather 
          name={transaction.type === "receipt" ? "arrow-down-left" : "arrow-up-right"} 
          size={20} 
          color={getTypeColor(transaction.type)} 
        />
      </View>
      <View style={styles.transactionInfo}>
        <Text style={styles.transactionType}>{getTypeLabel(transaction.type)}</Text>
        <Text style={styles.transactionDescription}>{transaction.description || "بدون وصف"}</Text>
      </View>
      <View style={styles.transactionAmount}>
        <Text style={[styles.amountText, { color: getTypeColor(transaction.type) }]}>
          {getCurrencySymbol(transaction.currency)} {transaction.amount.toLocaleString()}
        </Text>
        <Text style={styles.transactionDate}>
          {new Date(transaction.date).toLocaleDateString("ar-IQ")}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: WebSpacing.pageHorizontalPadding,
    paddingTop: WebSpacing.pageVerticalPadding,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: {
    ...WebTypography.pageTitle,
    color: WebColors.text.primary,
    marginBottom: WebSpacing.sectionGap,
    textAlign: "right",
  },
  heroCard: {
    borderRadius: WebBorderRadius.card,
    overflow: "hidden",
    marginBottom: WebSpacing.cardGap,
  },
  heroGradient: {
    padding: 40,
    borderRadius: WebBorderRadius.card,
  },
  heroContent: {
    alignItems: "flex-end",
  },
  heroLabel: {
    ...WebTypography.body,
    color: "rgba(255, 255, 255, 0.8)",
    marginBottom: 8,
  },
  heroBalance: {
    ...WebTypography.balance,
    color: "#FFFFFF",
    marginBottom: 20,
  },
  currencyBadges: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "flex-end",
  },
  currencyBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  currencyBadgeText: {
    ...WebTypography.caption,
    color: "#FFFFFF",
    fontWeight: "600",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: WebSpacing.cardGap,
    marginBottom: WebSpacing.sectionGap,
  },
  statCard: {
    width: 200,
    alignItems: "center",
    padding: 24,
  },
  statCardHovered: {
    transform: [{ translateY: -4 }],
  },
  statIcon: {
    width: 56,
    height: 56,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  statValue: {
    ...WebTypography.sectionHeading,
    color: WebColors.text.primary,
    marginBottom: 4,
  },
  statLabel: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
  },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: WebSpacing.cardGap,
  },
  sectionTitle: {
    ...WebTypography.sectionHeading,
    color: WebColors.text.primary,
  },
  viewAllLink: {
    ...WebTypography.body,
    color: WebColors.primaryLight,
  },
  transactionsCard: {
    padding: 0,
    overflow: "hidden",
  },
  transactionRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    gap: 16,
  },
  transactionRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.06)",
  },
  transactionRowHovered: {
    backgroundColor: "rgba(59, 130, 246, 0.05)",
  },
  transactionIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  transactionInfo: {
    flex: 1,
  },
  transactionType: {
    ...WebTypography.body,
    color: WebColors.text.primary,
    fontWeight: "600",
    marginBottom: 2,
  },
  transactionDescription: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
  },
  transactionAmount: {
    alignItems: "flex-end",
  },
  amountText: {
    ...WebTypography.body,
    fontWeight: "700",
    marginBottom: 2,
  },
  transactionDate: {
    ...WebTypography.caption,
    color: WebColors.text.muted,
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    padding: 60,
  },
  emptyText: {
    ...WebTypography.body,
    color: WebColors.text.muted,
    marginTop: 16,
  },
});
