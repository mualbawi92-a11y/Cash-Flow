import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, Modal, Platform, Alert, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getTransactionTypeName, CURRENCIES, getCurrencySymbol } from "@/types/transaction";
import { getTransactionsForAccount, getAccountById, getCommissionsForAccount, getSettings } from "@/lib/storage";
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
  const [allStatements, setAllStatements] = useState<StatementEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>([initialAccount.currency]);
  
  const [selectedCurrency, setSelectedCurrency] = useState<string | null>(null);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);

  const loadData = useCallback(async () => {
    const [updatedAccount, txns, comms, settings] = await Promise.all([
      getAccountById(initialAccount.id),
      getTransactionsForAccount(initialAccount.id),
      getCommissionsForAccount(initialAccount.id),
      getSettings(),
    ]);
    
    if (updatedAccount) setAccount(updatedAccount);
    setActiveCurrencies(settings.activeCurrencies || [initialAccount.currency]);
    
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
          date: new Date(t.createdAt).toLocaleDateString("en-GB", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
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
          date: new Date(c.createdAt).toLocaleDateString("en-GB", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }),
          description,
          debit,
          credit,
          balance: runningBalance,
          commission: c,
        };
      }
    });

    setAllStatements(entries.reverse());
  }, [initialAccount.id]);

  const filteredStatements = useMemo(() => {
    let filtered = allStatements;
    
    if (selectedCurrency) {
      filtered = filtered.filter((s) => {
        if (s.transaction) return s.transaction.currency === selectedCurrency;
        if (s.commission) return s.commission.currency === selectedCurrency;
        return true;
      });
    }
    
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      filtered = filtered.filter((s) => {
        const entryDate = s.transaction 
          ? new Date(s.transaction.createdAt) 
          : s.commission 
            ? new Date(s.commission.createdAt)
            : new Date();
        return entryDate >= start;
      });
    }
    
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter((s) => {
        const entryDate = s.transaction 
          ? new Date(s.transaction.createdAt) 
          : s.commission 
            ? new Date(s.commission.createdAt)
            : new Date();
        return entryDate <= end;
      });
    }
    
    return filtered;
  }, [allStatements, selectedCurrency, startDate, endDate]);

  const generatePDF = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    const dateRange = startDate || endDate
      ? `${startDate ? startDate.toLocaleDateString("en-GB") : "البداية"} - ${endDate ? endDate.toLocaleDateString("en-GB") : "النهاية"}`
      : "جميع الفترات";
    
    const rows = filteredStatements.map((s) => `
      <tr>
        <td>${s.date}</td>
        <td>${s.description}</td>
        <td style="color: ${s.debit > 0 ? "#EF4444" : "#666"}">${s.debit > 0 ? formatCurrency(s.debit, account.currency) : "-"}</td>
        <td style="color: ${s.credit > 0 ? "#22C55E" : "#666"}">${s.credit > 0 ? formatCurrency(s.credit, account.currency) : "-"}</td>
        <td style="color: ${s.balance >= 0 ? "#22C55E" : "#EF4444"}">${formatCurrency(Math.abs(s.balance), account.currency)}</td>
      </tr>
    `).join("");

    const html = `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: Arial, sans-serif; padding: 20px; direction: rtl; }
          h1 { text-align: center; color: #333; }
          .header { text-align: center; margin-bottom: 30px; }
          .account-info { background: #f5f5f5; padding: 15px; border-radius: 8px; margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin-top: 20px; }
          th, td { border: 1px solid #ddd; padding: 10px; text-align: right; }
          th { background: #0066FF; color: white; }
          tr:nth-child(even) { background: #f9f9f9; }
          .balance { font-size: 24px; font-weight: bold; text-align: center; margin: 15px 0; }
        </style>
      </head>
      <body>
        <div class="header">
          <h1>كشف حساب</h1>
          <p>${account.name} - ${getAccountTypeName(account.type)}</p>
          <p>الفترة: ${dateRange}</p>
        </div>
        <div class="account-info">
          <p class="balance" style="color: ${account.balance >= 0 ? "#22C55E" : "#EF4444"}">
            الرصيد: ${formatCurrency(Math.abs(account.balance), account.currency)} ${account.balance >= 0 ? "(له)" : "(عليه)"}
          </p>
        </div>
        <table>
          <thead>
            <tr>
              <th>التاريخ</th>
              <th>البيان</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
          </tbody>
        </table>
      </body>
      </html>
    `;

    try {
      const { uri } = await Print.printToFileAsync({ html });
      await Sharing.shareAsync(uri, { UTI: ".pdf", mimeType: "application/pdf" });
    } catch (error) {
      Alert.alert("خطأ", "فشل في إنشاء الملف");
    }
  };

  const clearFilters = () => {
    setSelectedCurrency(null);
    setStartDate(null);
    setEndDate(null);
    setShowFilterModal(false);
  };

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

  const hasActiveFilters = selectedCurrency || startDate || endDate;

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

      <View style={styles.actionRow}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setShowFilterModal(true);
          }}
          style={[styles.actionButton, { backgroundColor: hasActiveFilters ? theme.primary : theme.backgroundSecondary }]}
        >
          <Feather name="filter" size={18} color={hasActiveFilters ? "#FFFFFF" : theme.text} />
          <ThemedText type="small" style={{ color: hasActiveFilters ? "#FFFFFF" : theme.text }}>
            فلترة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={generatePDF}
          style={[styles.actionButton, { backgroundColor: theme.success }]}
        >
          <Feather name="share" size={18} color="#FFFFFF" />
          <ThemedText type="small" style={{ color: "#FFFFFF" }}>
            تصدير PDF
          </ThemedText>
        </Pressable>
      </View>

      {hasActiveFilters ? (
        <View style={styles.activeFiltersRow}>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>الفلاتر النشطة:</ThemedText>
          {selectedCurrency ? (
            <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
              <ThemedText type="small" style={{ color: theme.primary }}>{selectedCurrency}</ThemedText>
            </View>
          ) : null}
          {startDate ? (
            <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
              <ThemedText type="small" style={{ color: theme.primary }}>
                من {startDate.toLocaleDateString("en-GB")}
              </ThemedText>
            </View>
          ) : null}
          {endDate ? (
            <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
              <ThemedText type="small" style={{ color: theme.primary }}>
                إلى {endDate.toLocaleDateString("en-GB")}
              </ThemedText>
            </View>
          ) : null}
          <Pressable onPress={clearFilters}>
            <ThemedText type="small" style={{ color: theme.error }}>مسح</ThemedText>
          </Pressable>
        </View>
      ) : null}

      {filteredStatements.length > 0 ? (
        <View style={styles.statementTitleRow}>
          <ThemedText type="h4">كشف العمليات</ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {filteredStatements.length} عملية
          </ThemedText>
        </View>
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
      style={[styles.statementCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
    >
      <View style={styles.statementHeader}>
        <View style={styles.statementDateBadge}>
          <Feather name="calendar" size={12} color={theme.textSecondary} />
          <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.date}</ThemedText>
        </View>
        <View style={[styles.balanceBadge, { backgroundColor: item.balance >= 0 ? theme.success + "15" : theme.error + "15" }]}>
          <ThemedText type="small" style={{ color: item.balance >= 0 ? theme.success : theme.error, fontWeight: "600" }}>
            {formatCurrency(Math.abs(item.balance), account.currency)}
          </ThemedText>
        </View>
      </View>
      
      <ThemedText type="body" style={styles.statementDesc} numberOfLines={2}>
        {item.description}
      </ThemedText>
      
      <View style={styles.statementAmounts}>
        {item.debit > 0 ? (
          <View style={[styles.amountBox, { backgroundColor: theme.error + "10" }]}>
            <ThemedText type="small" style={{ color: theme.error }}>مدين</ThemedText>
            <ThemedText type="body" style={{ color: theme.error, fontWeight: "600" }}>
              {formatCurrency(item.debit, account.currency)}
            </ThemedText>
          </View>
        ) : null}
        {item.credit > 0 ? (
          <View style={[styles.amountBox, { backgroundColor: theme.success + "10" }]}>
            <ThemedText type="small" style={{ color: theme.success }}>دائن</ThemedText>
            <ThemedText type="body" style={{ color: theme.success, fontWeight: "600" }}>
              {formatCurrency(item.credit, account.currency)}
            </ThemedText>
          </View>
        ) : null}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        style={styles.list}
        contentContainerStyle={{
          paddingTop: Spacing.xl,
          paddingBottom: insets.bottom + Spacing.xl,
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredStatements}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      />

      <Modal
        visible={showFilterModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">فلترة كشف الحساب</ThemedText>
            <Pressable onPress={() => setShowFilterModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.modalContent}>
            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              العملة
            </ThemedText>
            <View style={styles.currencyChips}>
              <Pressable
                onPress={() => setSelectedCurrency(null)}
                style={[styles.currencyChip, { backgroundColor: !selectedCurrency ? theme.primary : theme.backgroundSecondary, borderColor: !selectedCurrency ? theme.primary : theme.border }]}
              >
                <ThemedText type="small" style={{ color: !selectedCurrency ? "#FFFFFF" : theme.text }}>الكل</ThemedText>
              </Pressable>
              {activeCurrencies.map((code) => (
                <Pressable
                  key={code}
                  onPress={() => setSelectedCurrency(code)}
                  style={[styles.currencyChip, { backgroundColor: selectedCurrency === code ? theme.primary : theme.backgroundSecondary, borderColor: selectedCurrency === code ? theme.primary : theme.border }]}
                >
                  <ThemedText type="small" style={{ color: selectedCurrency === code ? "#FFFFFF" : theme.text }}>
                    {getCurrencySymbol(code)} {code}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              تاريخ البداية
            </ThemedText>
            <Pressable
              onPress={() => setShowStartPicker(true)}
              style={[styles.dateButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="calendar" size={18} color={theme.textSecondary} />
              <ThemedText type="body">
                {startDate ? startDate.toLocaleDateString("en-GB") : "اختر تاريخ..."}
              </ThemedText>
              {startDate ? (
                <Pressable onPress={() => setStartDate(null)}>
                  <Feather name="x" size={18} color={theme.error} />
                </Pressable>
              ) : null}
            </Pressable>
            {showStartPicker ? (
              <DateTimePicker
                value={startDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event: DateTimePickerEvent, date?: Date) => {
                  setShowStartPicker(Platform.OS === "ios");
                  if (date) setStartDate(date);
                }}
              />
            ) : null}

            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              تاريخ النهاية
            </ThemedText>
            <Pressable
              onPress={() => setShowEndPicker(true)}
              style={[styles.dateButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="calendar" size={18} color={theme.textSecondary} />
              <ThemedText type="body">
                {endDate ? endDate.toLocaleDateString("en-GB") : "اختر تاريخ..."}
              </ThemedText>
              {endDate ? (
                <Pressable onPress={() => setEndDate(null)}>
                  <Feather name="x" size={18} color={theme.error} />
                </Pressable>
              ) : null}
            </Pressable>
            {showEndPicker ? (
              <DateTimePicker
                value={endDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                onChange={(event: DateTimePickerEvent, date?: Date) => {
                  setShowEndPicker(Platform.OS === "ios");
                  if (date) setEndDate(date);
                }}
              />
            ) : null}
          </ScrollView>

          <View style={[styles.modalFooter, { paddingBottom: insets.bottom + Spacing.lg }]}>
            <Pressable onPress={clearFilters} style={[styles.clearButton, { borderColor: theme.error }]}>
              <ThemedText type="body" style={{ color: theme.error }}>مسح الفلاتر</ThemedText>
            </Pressable>
            <Button onPress={() => setShowFilterModal(false)} style={styles.applyButton}>
              تطبيق
            </Button>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { flex: 1 },
  accountCard: { borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, alignItems: "center", marginBottom: Spacing.lg },
  accountIcon: { width: 80, height: 80, borderRadius: BorderRadius.xl, alignItems: "center", justifyContent: "center", marginBottom: Spacing.lg },
  accountName: { marginBottom: Spacing.xs },
  balanceSection: { alignItems: "center", marginTop: Spacing.xl, paddingTop: Spacing.xl, borderTopWidth: 1, borderTopColor: "#E0E0E0", width: "100%", gap: Spacing.xs },
  actionRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  actionButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg },
  activeFiltersRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.md },
  filterTag: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: BorderRadius.sm },
  statementTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.md },
  statementCard: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.sm },
  statementHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.sm },
  statementDateBadge: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  balanceBadge: { paddingHorizontal: Spacing.sm, paddingVertical: Spacing.xs, borderRadius: BorderRadius.sm },
  statementDesc: { marginBottom: Spacing.sm },
  statementAmounts: { flexDirection: "row", gap: Spacing.sm },
  amountBox: { flex: 1, padding: Spacing.sm, borderRadius: BorderRadius.sm, alignItems: "center" },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  modalContent: { flex: 1, paddingHorizontal: Spacing.lg },
  filterSectionTitle: { marginTop: Spacing.lg, marginBottom: Spacing.sm },
  currencyChips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  currencyChip: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1 },
  dateButton: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  modalFooter: { flexDirection: "row", gap: Spacing.sm, padding: Spacing.lg },
  clearButton: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  applyButton: { flex: 1 },
});
