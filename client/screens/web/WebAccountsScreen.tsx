import React, { useState, useCallback, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getAccounts, getSettings, AppSettings, getTransactionsForAccount } from "../../lib/storage";
import { Account, Transaction, getCurrencySymbol } from "../../types/transaction";

type Props = { onNavigate?: (screen: string) => void };

export default function WebAccountsScreen({ onNavigate }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statementAccount, setStatementAccount] = useState<Account | null>(null);
  const [statementTxns, setStatementTxns] = useState<Transaction[]>([]);
  const [statementLoading, setStatementLoading] = useState(false);

  const loadData = useCallback(async () => {
    const [accts, sett] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    setSettings(sett);
    setLoading(false);
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const openStatement = async (account: Account) => {
    setStatementAccount(account);
    setStatementLoading(true);
    const txns = await getTransactionsForAccount(account.id);
    setStatementTxns(txns.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
    setStatementLoading(false);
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
      bank: WebColors.accent.success, system: WebColors.text.secondary,
    };
    return colors[type] || WebColors.text.secondary;
  };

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
      <Text style={styles.pageTitle}>الحسابات</Text>

      <View style={styles.searchRow}>
        <GlassCard style={styles.searchCard}>
          <View style={styles.searchInputContainer}>
            <Feather name="search" size={20} color={WebColors.text.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="بحث عن حساب..."
              placeholderTextColor={WebColors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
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
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="users" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد حسابات</Text>
          </View>
        )}
      </GlassCard>
    </ScrollView>
  );
}

function StatementView({
  account, transactions, loading, settings, onBack,
}: {
  account: Account;
  transactions: Transaction[];
  loading: boolean;
  settings: AppSettings | null;
  onBack: () => void;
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
    switch (tx.type) {
      case "transfer": return "حوالة واردة";
      case "outgoing_transfer": return "حوالة صادرة";
      case "bank_deposit": return "إيداع بنكي";
      case "journal_entry": return "قيد مزدوج";
      case "accounting_entry": return "قيد محاسبي";
      case "receipt": return "قبض";
      case "payment": return "صرف";
      case "currency_exchange": return "صرف عملات";
      default: return tx.type;
    }
  };

  const getTxAmount = (tx: Transaction) => {
    const isDebit = tx.accountId === account.id || (tx.type === "receipt" && tx.accountId === account.id);
    return { amount: tx.amount, currency: tx.currency, isDebit };
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.backRow}>
        <Pressable style={styles.backBtn} onPress={onBack}>
          <Feather name="chevron-right" size={18} color={WebColors.primary} />
          <Text style={styles.backText}>العودة للحسابات</Text>
        </Pressable>
      </View>

      <GlassCard style={styles.statementHeader}>
        <View style={styles.statHeaderLeft}>
          <Text style={styles.statAccountName}>{account.name}</Text>
          <Text style={styles.statBalance}>{getBalanceDisplay()}</Text>
        </View>
        <View style={styles.statHeaderBadge}>
          <Text style={styles.statHeaderBadgeText}>كشف حساب</Text>
        </View>
      </GlassCard>

      {loading ? (
        <View style={styles.loadingContainer}><ActivityIndicator size="large" color={WebColors.primary} /></View>
      ) : (
        <GlassCard style={styles.statTable}>
          <View style={styles.statTableHeader}>
            <Text style={[styles.statTh, { flex: 2 }]}>التاريخ</Text>
            <Text style={[styles.statTh, { flex: 3 }]}>البيان</Text>
            <Text style={[styles.statTh, { flex: 2 }]}>العملة</Text>
            <Text style={[styles.statTh, { flex: 2 }]}>المبلغ</Text>
          </View>
          {transactions.length > 0 ? (
            transactions.map((tx, i) => {
              const { amount, currency, isDebit } = getTxAmount(tx);
              const color = isDebit ? WebColors.accent.error : WebColors.accent.success;
              return (
                <View key={tx.id} style={[styles.statRow, i < transactions.length - 1 && styles.statRowBorder]}>
                  <Text style={[styles.statCell, { flex: 2 }]}>
                    {new Date(tx.createdAt).toLocaleDateString("en-GB")}
                  </Text>
                  <View style={{ flex: 3 }}>
                    <Text style={styles.statCellBold}>{getTxLabel(tx)}</Text>
                    {tx.notes ? <Text style={styles.statCellSub}>{tx.notes}</Text> : null}
                  </View>
                  <Text style={[styles.statCell, { flex: 2 }]}>{getCurrencySymbol(currency)} ({currency})</Text>
                  <Text style={[styles.statCellBold, { flex: 2, color, textAlign: "left" }]}>
                    {amount.toLocaleString("en-US")}
                  </Text>
                </View>
              );
            })
          ) : (
            <View style={styles.emptyState}>
              <Feather name="file-text" size={40} color={WebColors.text.muted} />
              <Text style={styles.emptyText}>لا توجد حركات لهذا الحساب</Text>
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
    <Pressable
      style={[styles.filterChip, isActive && styles.filterChipActive, isHovered && !isActive && styles.filterChipHovered]}
      onPress={onPress}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>{label}</Text>
    </Pressable>
  );
}

function AccountRowWeb({
  account, settings, isLast, typeIcon, typeColor, onStatement,
}: {
  account: Account; settings: AppSettings | null; isLast: boolean;
  typeIcon: keyof typeof Feather.glyphMap; typeColor: string;
  onStatement: () => void;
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
    <View
      style={[styles.accountRow, !isLast && styles.accountRowBorder, isHovered && styles.accountRowHovered]}
    >
      <View style={[styles.accountIcon, { backgroundColor: `${typeColor}15` }]}>
        <Feather name={typeIcon} size={20} color={typeColor} />
      </View>
      <View style={styles.accountInfo}>
        <Text style={styles.accountName}>{account.name}</Text>
        <Text style={styles.accountType}>
          {account.type === "client" ? "عميل" : account.type === "supplier" ? "مورد" : account.type === "bank" ? "بنك" : account.type === "cash" ? "صندوق" : "نظام"}
        </Text>
      </View>
      <Text style={styles.accountBalance}>{getBalanceDisplay()}</Text>
      <Pressable style={styles.statementBtn} onPress={onStatement}>
        <Feather name="file-text" size={14} color={WebColors.primary} />
        <Text style={styles.statementBtnText}>كشف</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding },
  loadingContainer: { flex: 1, alignItems: "center", justifyContent: "center", padding: 60 },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, marginBottom: WebSpacing.cardGap, textAlign: "right" } as any,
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
  statementBtn: {
    flexDirection: "row", alignItems: "center", gap: 6,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 10,
    backgroundColor: WebColors.primarySoft, borderWidth: 1, borderColor: WebColors.glass.border,
  },
  statementBtnText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  emptyState: { alignItems: "center", justifyContent: "center", padding: 60 },
  emptyText: { ...WebTypography.body, color: WebColors.text.muted, marginTop: 16 } as any,
  backRow: { marginBottom: 16 },
  backBtn: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-end" },
  backText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  statementHeader: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    padding: 24, marginBottom: WebSpacing.cardGap,
  },
  statHeaderLeft: { flex: 1 },
  statAccountName: { ...WebTypography.sectionHeading, color: WebColors.text.primary, marginBottom: 6, textAlign: "right" } as any,
  statBalance: { ...WebTypography.body, color: WebColors.primary, fontWeight: "700", textAlign: "right" } as any,
  statHeaderBadge: {
    backgroundColor: WebColors.primarySoft, borderRadius: 10,
    paddingHorizontal: 14, paddingVertical: 8,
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
  statCellSub: { ...WebTypography.caption, color: WebColors.text.muted, fontSize: 11, textAlign: "right" } as any,
});
