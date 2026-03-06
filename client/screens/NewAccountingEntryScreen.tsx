import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Platform, FlatList, Modal, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { DatePickerField } from "@/components/DatePickerField";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Transaction, Account, JournalLine, getAccountTypeName, formatCurrency, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance, getTransactions, updateTransaction, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type AccountingEntryRouteProp = RouteProp<RootStackParamList, "NewAccountingEntry">;

interface LineItem {
  id: string;
  account: Account | null;
  debit: string;
  credit: string;
  description: string;
}

const createEmptyLine = (): LineItem => ({
  id: generateId(),
  account: null,
  debit: "",
  credit: "",
  description: "",
});

export default function NewAccountingEntryScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<AccountingEntryRouteProp>();
  const editTransaction = route.params?.transaction;
  const isEditing = !!editTransaction;
  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();

  const [currency, setCurrency] = useState("IQD");
  const [notes, setNotes] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [entryNumber, setEntryNumber] = useState(0);
  const [loading, setLoading] = useState(false);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [lines, setLines] = useState<LineItem[]>([createEmptyLine(), createEmptyLine(), createEmptyLine(), createEmptyLine()]);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [activeLineIndex, setActiveLineIndex] = useState<number>(0);
  const [accountSearch, setAccountSearch] = useState("");

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      setCurrency(editTransaction.currency || "IQD");
      setNotes(editTransaction.notes || "");
      setEntryNumber(editTransaction.entryNumber || 0);
      setTransactionDate(new Date(editTransaction.createdAt));
      if (editTransaction.journalLines && editTransaction.journalLines.length > 0) {
        const editLines: LineItem[] = editTransaction.journalLines.map(jl => {
          const acct = accounts.find(a => a.id === jl.accountId);
          return {
            id: generateId(),
            account: acct || { id: jl.accountId, name: jl.accountName || "", type: "client" as const, currency: editTransaction.currency || "IQD", balance: 0, createdAt: "" },
            debit: jl.debit > 0 ? jl.debit.toString() : "",
            credit: jl.credit > 0 ? jl.credit.toString() : "",
            description: jl.description || "",
          };
        });
        setLines(editLines);
      }
    }
  }, [editTransaction, accounts]);

  const loadData = async () => {
    const accts = await getAccounts();
    setAccounts(accts);
    const txns = await getTransactions();
    const accountingEntries = txns.filter(t => t.type === "accounting_entry");
    if (!editTransaction) {
      setEntryNumber(accountingEntries.length + 1);
    }
  };

  const totalDebit = lines.reduce((sum, l) => sum + (parseFloat(parseAmountInput(l.debit)) || 0), 0);
  const totalCredit = lines.reduce((sum, l) => sum + (parseFloat(parseAmountInput(l.credit)) || 0), 0);
  const difference = totalDebit - totalCredit;

  const openAccountPicker = (lineIndex: number) => {
    setActiveLineIndex(lineIndex);
    setAccountSearch("");
    setAccountModalVisible(true);
  };

  const selectAccount = (account: Account) => {
    const updated = [...lines];
    updated[activeLineIndex] = { ...updated[activeLineIndex], account };
    setLines(updated);
    setAccountModalVisible(false);
    setAccountSearch("");
  };

  const updateLine = (index: number, field: keyof LineItem, value: string) => {
    const updated = [...lines];
    if (field === "debit" || field === "credit") {
      updated[index] = { ...updated[index], [field]: formatAmountInput(value) };
      if (field === "debit" && value && parseFloat(parseAmountInput(value)) > 0) {
        updated[index] = { ...updated[index], credit: "" };
      } else if (field === "credit" && value && parseFloat(parseAmountInput(value)) > 0) {
        updated[index] = { ...updated[index], debit: "" };
      }
    } else {
      updated[index] = { ...updated[index], [field]: value };
    }
    setLines(updated);
  };

  const addLine = () => {
    setLines([...lines, createEmptyLine()]);
  };

  const removeLine = (index: number) => {
    if (lines.length <= 2) return;
    const updated = lines.filter((_, i) => i !== index);
    setLines(updated);
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    const validLines = lines.filter(l => l.account && ((parseFloat(parseAmountInput(l.debit)) || 0) > 0 || (parseFloat(parseAmountInput(l.credit)) || 0) > 0));

    if (validLines.length < 2) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    if (Math.abs(difference) > 0.001) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const journalLines: JournalLine[] = validLines.map(l => ({
      accountId: l.account!.id,
      accountName: l.account!.name,
      debit: parseFloat(parseAmountInput(l.debit)) || 0,
      credit: parseFloat(parseAmountInput(l.credit)) || 0,
      description: l.description.trim() || undefined,
    }));

    if (isEditing && editTransaction) {
      await updateTransaction(editTransaction.id, {
        amount: totalDebit,
        currency,
        journalLines,
        entryNumber,
        notes: notes.trim() || undefined,
        createdAt: transactionDate.toISOString(),
      });
      await recalculateAllBalances();
      setLoading(false);
      navigation.goBack();
      return;
    }

    const transaction: Transaction = {
      id: generateId(),
      type: "accounting_entry",
      amount: totalDebit,
      currency,
      journalLines,
      entryNumber,
      notes: notes.trim() || undefined,
      status: "completed",
      createdAt: transactionDate.toISOString(),
    };

    await saveTransaction(transaction);

    for (const line of journalLines) {
      const netAmount = line.credit - line.debit;
      if (netAmount !== 0) {
        await updateAccountCurrencyBalance(line.accountId, currency, netAmount);
      }
    }

    setLoading(false);
    navigation.goBack();
  };

  const filteredAccounts = accounts.filter((a) => !accountSearch || a.name.includes(accountSearch));

  const formatNumber = (num: number) => {
    if (num === 0) return "0";
    const hasDecimals = num % 1 !== 0;
    return num.toLocaleString("en-US", {
      minimumFractionDigits: hasDecimals ? 2 : 0,
      maximumFractionDigits: 2,
    });
  };

  return (
    <GradientBackground>
      <KeyboardAwareScrollViewCompat
        style={styles.container}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + 120,
          paddingHorizontal: Spacing.md,
        }}
      >
        <View style={[styles.headerCard, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
          <Feather name="layers" size={24} color={theme.primary} />
          <View>
            <ThemedText type="h4" style={{ color: theme.primary }}>{isEditing ? "تعديل قيد محاسبي" : "قيد محاسبي"}</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>{isEditing ? "تعديل القيد الحالي" : "قيد متعدد الأطراف"}</ThemedText>
          </View>
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
            التاريخ
          </ThemedText>
          <DatePickerField value={transactionDate} onChange={setTransactionDate} label="التاريخ" />
        </View>

        <View style={styles.headerRow}>
          <View style={styles.headerField}>
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>رقم القيد</ThemedText>
            <View style={[styles.smallInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <TextInput
                style={[styles.inputText, { color: theme.text, textAlign: "center" }]}
                value={entryNumber.toString()}
                onChangeText={(t) => setEntryNumber(parseInt(t) || 0)}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <View style={[styles.headerField, { flex: 1 }]}>
            <CurrencyPicker value={currency} onChange={setCurrency} label="العملة" />
          </View>
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>البيان</ThemedText>
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
            placeholder="وصف القيد المحاسبي..."
            placeholderTextColor={theme.textSecondary}
            value={notes}
            onChangeText={setNotes}
            textAlign="right"
          />
        </View>

        <View style={[styles.tableHeader, { backgroundColor: theme.primary }]}>
          <ThemedText type="small" style={[styles.thText, { flex: 0.8 }]}>البيان</ThemedText>
          <ThemedText type="small" style={[styles.thText, { flex: 1 }]}>دائن</ThemedText>
          <ThemedText type="small" style={[styles.thText, { flex: 1 }]}>مدين</ThemedText>
          <ThemedText type="small" style={[styles.thText, { flex: 1.5 }]}>الحسابات</ThemedText>
        </View>

        {lines.map((line, index) => (
          <View key={line.id} style={[styles.tableRow, { backgroundColor: index % 2 === 0 ? theme.backgroundDefault : theme.backgroundSecondary, borderColor: theme.border }]}>
            <View style={[styles.cellDescription, { flex: 0.8 }]}>
              <TextInput
                style={[styles.cellInput, { color: theme.text, fontSize: 11, textAlign: "right" }]}
                placeholder=""
                placeholderTextColor={theme.textSecondary}
                value={line.description}
                onChangeText={(t) => updateLine(index, "description", t)}
              />
            </View>

            <View style={[styles.cell, { flex: 1 }]}>
              <TextInput
                style={[styles.cellInput, { color: theme.text, textAlign: "center" }]}
                placeholder="0"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                value={line.credit}
                onChangeText={(t) => updateLine(index, "credit", t)}
              />
            </View>

            <View style={[styles.cell, { flex: 1 }]}>
              <TextInput
                style={[styles.cellInput, { color: theme.text, textAlign: "center" }]}
                placeholder="0"
                placeholderTextColor={theme.textSecondary}
                keyboardType="decimal-pad"
                value={line.debit}
                onChangeText={(t) => updateLine(index, "debit", t)}
              />
            </View>

            <View style={[styles.cellAccount, { flex: 1.5 }]}>
              <Pressable
                onPress={() => openAccountPicker(index)}
                style={styles.accountButton}
              >
                <ThemedText
                  type="small"
                  style={{ color: line.account ? theme.text : theme.textSecondary, textAlign: "right", fontSize: 11 }}
                  numberOfLines={2}
                >
                  {line.account ? line.account.name : "اختر حساب"}
                </ThemedText>
              </Pressable>
              {lines.length > 2 ? (
                <Pressable onPress={() => removeLine(index)} style={styles.removeButton}>
                  <Feather name="x" size={14} color={theme.error} />
                </Pressable>
              ) : null}
            </View>
          </View>
        ))}

        <Pressable onPress={addLine} style={[styles.addLineButton, { borderColor: theme.primary }]}>
          <Feather name="plus" size={18} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary }}>إضافة سطر</ThemedText>
        </Pressable>

        <View style={[styles.totalsContainer, { borderColor: theme.border }]}>
          <View style={[styles.totalItem, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>اجمالي المدين</ThemedText>
            <ThemedText type="h4" style={{ color: theme.primary }}>{formatNumber(totalDebit)}</ThemedText>
          </View>
          <View style={[styles.totalItem, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>اجمالي الدائن</ThemedText>
            <ThemedText type="h4" style={{ color: theme.primary }}>{formatNumber(totalCredit)}</ThemedText>
          </View>
          <View style={[styles.totalItem, { backgroundColor: Math.abs(difference) < 0.001 ? theme.success + "15" : theme.error + "15", borderColor: Math.abs(difference) < 0.001 ? theme.success : theme.error }]}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>فرق الطرفين</ThemedText>
            <ThemedText type="h4" style={{ color: Math.abs(difference) < 0.001 ? theme.success : theme.error }}>{formatNumber(difference)}</ThemedText>
          </View>
        </View>

        <Button
          onPress={handleSubmit}
          disabled={loading || Math.abs(difference) > 0.001 || lines.filter(l => l.account).length < 2}
          style={styles.submitButton}
          testID="button-save-accounting-entry"
        >
          {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : "حفظ"}
        </Button>
      </KeyboardAwareScrollViewCompat>

      <Modal
        visible={accountModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { setAccountSearch(""); setAccountModalVisible(false); }}
      >
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر حساب</ThemedText>
            <Pressable onPress={() => { setAccountSearch(""); setAccountModalVisible(false); }}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.searchContainer}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث عن حساب..."
              placeholderTextColor={theme.textSecondary}
              value={accountSearch}
              onChangeText={setAccountSearch}
              textAlign="right"
            />
            {accountSearch ? (
              <Pressable onPress={() => setAccountSearch("")}>
                <Feather name="x" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <FlatList
            data={filteredAccounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={
              <View style={styles.emptyAccounts}>
                <ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  selectAccount(item);
                }}
                style={[styles.accountItem, {
                  backgroundColor: lines[activeLineIndex]?.account?.id === item.id ? theme.primary + "15" : theme.backgroundDefault,
                  borderColor: lines[activeLineIndex]?.account?.id === item.id ? theme.primary : theme.border,
                }]}
              >
                <View style={styles.accountItemContent}>
                  <View>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(item.type, item.systemType)}</ThemedText>
                  </View>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>
      <SubscriptionModal visible={showModal} onClose={closeModal} onActivated={refresh} isTrialExceeded={status.isTrialExceeded} isExpired={status.isExpired} operationCount={status.operationCount} trialLimit={status.trialLimit} />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerCard: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  headerRow: { flexDirection: "row", gap: Spacing.md, marginBottom: Spacing.sm },
  headerField: {},
  label: { marginBottom: Spacing.xs },
  smallInput: { borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, height: 40, width: 80, justifyContent: "center" },
  inputText: { fontSize: 14, fontWeight: "600" },
  inputSection: { marginBottom: Spacing.md },
  textInput: { borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40 },
  tableHeader: { flexDirection: "row", borderRadius: BorderRadius.md, borderBottomLeftRadius: 0, borderBottomRightRadius: 0, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.xs },
  thText: { color: "#FFFFFF", fontWeight: "600", fontSize: 12, textAlign: "center" },
  tableRow: { flexDirection: "row", borderWidth: 1, borderTopWidth: 0, paddingVertical: 2, paddingHorizontal: Spacing.xs, minHeight: 48, alignItems: "center" },
  cell: { paddingHorizontal: 2 },
  cellDescription: { paddingHorizontal: 2 },
  cellInput: { fontSize: 12, paddingVertical: 4 },
  cellAccount: { flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 2 },
  accountButton: { flex: 1, paddingVertical: 4 },
  removeButton: { padding: 4 },
  addLineButton: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, paddingVertical: Spacing.sm, borderWidth: 1, borderStyle: "dashed", borderRadius: BorderRadius.md, marginTop: Spacing.sm, marginBottom: Spacing.md },
  totalsContainer: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  totalItem: { flex: 1, alignItems: "center", paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1 },
  submitButton: { marginTop: Spacing.sm },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
});
