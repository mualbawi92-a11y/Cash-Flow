import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getTransactionTypeName } from "@/types/transaction";
import { getTransactionsForAccount, getAccountById, getCommissionsForAccount } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type AccountDetailsRouteProp = RouteProp<RootStackParamList, "AccountDetails">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface StatementEntry {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  transaction?: Transaction;
  commission?: Commission;
}

export default function AccountDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const route = useRoute<AccountDetailsRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const { account: initialAccount } = route.params;

  const [account, setAccount] = useState<Account>(initialAccount);
  const [statements, setStatements] = useState<StatementEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    const updatedAccount = await getAccountById(initialAccount.id);
    if (updatedAccount) setAccount(updatedAccount);

    const txns = await getTransactionsForAccount(initialAccount.id);
    const comms = await getCommissionsForAccount(initialAccount.id);
    
    const allEntries: { type: 'transaction' | 'commission'; data: Transaction | Commission; date: Date }[] = [];
    
    txns.filter((t) => t.status !== "cancelled").forEach((t) => {
      allEntries.push({ type: 'transaction', data: t, date: new Date(t.createdAt) });
    });
    
    comms.filter((c) => c.status === "completed").forEach((c) => {
      allEntries.push({ type: 'commission', data: c, date: new Date(c.createdAt) });
    });
    
    allEntries.sort((a, b) => a.date.getTime() - b.date.getTime());

    let runningBalance = 0;
    const entries: StatementEntry[] = allEntries.map((entry) => {
      let debit = 0;
      let credit = 0;
      let description = "";

      if (entry.type === 'transaction') {
        const t = entry.data as Transaction;
        description = getTransactionTypeName(t.type);

        if (t.accountId === initialAccount.id) {
          debit = t.amount;
          if (t.toAccountName) description += ` → ${t.toAccountName}`;
          if (t.beneficiaryName) description += ` (${t.beneficiaryName})`;
        } else if (t.toAccountId === initialAccount.id) {
          credit = t.amount;
          if (t.accountName) description += ` ← ${t.accountName}`;
          else if (t.senderName) description += ` ← ${t.senderName}`;
        }

        runningBalance = runningBalance - debit + credit;

        return {
          id: t.id,
          date: new Date(t.createdAt).toLocaleDateString("ar-SA", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }),
          description,
          debit,
          credit,
          balance: runningBalance,
          transaction: t,
        };
      } else {
        const c = entry.data as Commission;
        
        if (c.accountId === initialAccount.id) {
          if (c.type === "earned") {
            debit = c.amount;
            description = `عمولة محصلة - ${c.description}`;
          } else {
            credit = c.amount;
            description = `عمولة مدفوعة - ${c.description}`;
          }
        } else if (c.commissionAccountId === initialAccount.id) {
          credit = c.amount;
          description = c.type === "earned" ? "عمولة محققة" : "عمولة مدفوعة";
          if (c.accountName) description += ` - ${c.accountName}`;
        }

        runningBalance = runningBalance - debit + credit;

        return {
          id: c.id,
          date: new Date(c.createdAt).toLocaleDateString("ar-SA", {
            year: "numeric",
            month: "short",
            day: "numeric",
          }),
          description,
          debit,
          credit,
          balance: runningBalance,
          commission: c,
        };
      }
    });

    setStatements(entries.reverse());
  }, [initialAccount.id]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const getTypeIcon = () => {
    switch (account.type) {
      case "client": return "user";
      case "supplier": return "truck";
      case "bank": return "credit-card";
      case "cash": return "dollar-sign";
      case "system": return "settings";
      default: return "folder";
    }
  };

  const getTypeColor = () => {
    switch (account.type) {
      case "client": return theme.primary;
      case "supplier": return theme.warning;
      case "bank": return theme.success;
      case "cash": return "#9C27B0";
      case "system": return theme.textSecondary;
      default: return theme.textSecondary;
    }
  };

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const renderHeader = () => (
    <View>
      <View
        style={[styles.accountCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
      >
        <View style={[styles.accountIcon, { backgroundColor: getTypeColor() + "15" }]}>
          <Feather name={getTypeIcon()} size={32} color={getTypeColor()} />
        </View>

        <ThemedText type="h2" style={styles.accountName}>{account.name}</ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          {getAccountTypeName(account.type, account.systemType)}
        </ThemedText>

        <View style={styles.balanceSection}>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>الرصيد الحالي</ThemedText>
          <ThemedText type="h1" style={{ color: account.balance >= 0 ? theme.success : theme.error }}>
            {formatCurrency(Math.abs(account.balance), account.currency)}
          </ThemedText>
          <ThemedText type="body" style={{ color: theme.textSecondary }}>
            {account.balance >= 0 ? "له" : "عليه"}
          </ThemedText>
        </View>
      </View>

      {statements.length > 0 ? (
        <>
          <ThemedText type="h4" style={styles.sectionTitle}>كشف العمليات</ThemedText>

          <View style={[styles.tableHeader, { backgroundColor: theme.backgroundSecondary }]}>
            <ThemedText type="small" style={[styles.colDate, { color: theme.textSecondary }]}>التاريخ</ThemedText>
            <ThemedText type="small" style={[styles.colDesc, { color: theme.textSecondary }]}>البيان</ThemedText>
            <ThemedText type="small" style={[styles.colAmount, { color: theme.error }]}>مدين</ThemedText>
            <ThemedText type="small" style={[styles.colAmount, { color: theme.success }]}>دائن</ThemedText>
            <ThemedText type="small" style={[styles.colBalance, { color: theme.textSecondary }]}>الرصيد</ThemedText>
          </View>
        </>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transfers.png")}
      title="لا توجد عمليات"
      description="لم يتم تسجيل أي عمليات لهذا الحساب بعد"
    />
  );

  const renderItem = ({ item }: { item: StatementEntry }) => (
    <View
      style={[styles.tableRow, { borderBottomColor: theme.border }]}
    >
      <ThemedText type="small" style={[styles.colDate, { color: theme.textSecondary }]}>{item.date}</ThemedText>
      <ThemedText type="small" style={[styles.colDesc]} numberOfLines={2}>{item.description}</ThemedText>
      <ThemedText type="small" style={[styles.colAmount, { color: item.debit > 0 ? theme.error : "transparent" }]}>
        {item.debit > 0 ? formatCurrency(item.debit, account.currency) : "-"}
      </ThemedText>
      <ThemedText type="small" style={[styles.colAmount, { color: item.credit > 0 ? theme.success : "transparent" }]}>
        {item.credit > 0 ? formatCurrency(item.credit, account.currency) : "-"}
      </ThemedText>
      <ThemedText
        type="small"
        style={[styles.colBalance, { color: item.balance >= 0 ? theme.success : theme.error }]}
      >
        {formatCurrency(Math.abs(item.balance), account.currency)}
      </ThemedText>
    </View>
  );

  return (
    <FlatList
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
        flexGrow: 1,
      }}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
      data={statements}
      keyExtractor={(item) => item.id}
      ListHeaderComponent={renderHeader}
      ListEmptyComponent={renderEmpty}
      renderItem={renderItem}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  accountCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, alignItems: "center", marginBottom: Spacing.xl },
  accountIcon: { width: 80, height: 80, borderRadius: BorderRadius.xl, alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg },
  accountName: { marginBottom: Spacing.xs },
  balanceSection: { alignItems: "center", marginTop: Spacing.xl, paddingTop: Spacing.xl, borderTopWidth: 1, borderTopColor: "#E0E0E0", width: "100%", gap: Spacing.xs },
  sectionTitle: { marginBottom: Spacing.md },
  tableHeader: { flexDirection: "row", padding: Spacing.md, borderRadius: BorderRadius.md, marginBottom: Spacing.xs },
  tableRow: { flexDirection: "row", paddingVertical: Spacing.md, borderBottomWidth: 1 },
  colDate: { width: 60 },
  colDesc: { flex: 1, marginHorizontal: Spacing.xs },
  colAmount: { width: 65, textAlign: "right" },
  colBalance: { width: 70, textAlign: "right" },
});
