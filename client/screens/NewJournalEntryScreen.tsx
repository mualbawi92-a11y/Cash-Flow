import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { DatePickerField } from "@/components/DatePickerField";
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName, formatCurrency, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance, updateTransaction, createCommissionFromTransaction } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "NewJournalEntry">;

export default function NewJournalEntryScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;
  const isEditing = !!editTransaction;
  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();

  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [fromAccount, setFromAccount] = useState<Account | null>(null);
  const [toAccount, setToAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [fromAccountModalVisible, setFromAccountModalVisible] = useState(false);
  const [toAccountModalVisible, setToAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [debitCommissionType, setDebitCommissionType] = useState<CommissionType>("none");
  const [debitCommissionAmount, setDebitCommissionAmount] = useState("");
  const [creditCommissionType, setCreditCommissionType] = useState<CommissionType>("none");
  const [creditCommissionAmount, setCreditCommissionAmount] = useState("");

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      setAmount(editTransaction.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
      setCurrency(editTransaction.currency || "USD");
      setNotes(editTransaction.notes || "");
      setTransactionDate(new Date(editTransaction.createdAt));
      const fromAcct = accounts.find(a => a.id === editTransaction.accountId);
      const toAcct = accounts.find(a => a.id === editTransaction.toAccountId);
      if (fromAcct) setFromAccount(fromAcct);
      if (toAcct) setToAccount(toAcct);
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts);
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!fromAccount) {
      Alert.alert("خطأ", "الرجاء اختيار الحساب المدين (من)");
      return;
    }

    if (!toAccount) {
      Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن (إلى)");
      return;
    }

    if (fromAccount.id === toAccount.id) {
      Alert.alert("خطأ", "لا يمكن النقل من وإلى نفس الحساب");
      return;
    }

    const debitCommAmt = parseFloat(parseAmountInput(debitCommissionAmount)) || 0;
    const creditCommAmt = parseFloat(parseAmountInput(creditCommissionAmount)) || 0;

    if (debitCommissionType !== "none" && debitCommAmt <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ عمولة الحساب المدين");
      return;
    }
    if (creditCommissionType !== "none" && creditCommAmt <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ عمولة الحساب الدائن");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const amountValue = parseFloat(parseAmountInput(amount));

    if (isEditing && editTransaction) {
      const oldCurrency = editTransaction.currency || "USD";
      if (editTransaction.accountId) {
        await updateAccountCurrencyBalance(editTransaction.accountId, oldCurrency, editTransaction.amount);
      }
      if (editTransaction.toAccountId) {
        await updateAccountCurrencyBalance(editTransaction.toAccountId, oldCurrency, -editTransaction.amount);
      }

      await updateTransaction(editTransaction.id, {
        amount: amountValue,
        currency,
        accountId: fromAccount.id,
        accountName: fromAccount.name,
        toAccountId: toAccount.id,
        toAccountName: toAccount.name,
        notes: notes.trim() || undefined,
        createdAt: transactionDate.toISOString(),
      });

      await updateAccountCurrencyBalance(fromAccount.id, currency, -amountValue);
      await updateAccountCurrencyBalance(toAccount.id, currency, amountValue);
    } else {
      const transactionId = generateId();
      const transaction: Transaction = {
        id: transactionId,
        type: "journal_entry",
        amount: amountValue,
        currency,
        accountId: fromAccount.id,
        accountName: fromAccount.name,
        toAccountId: toAccount.id,
        toAccountName: toAccount.name,
        notes: notes.trim() || undefined,
        status: "completed",
        createdAt: transactionDate.toISOString(),
      };

      await saveTransaction(transaction);

      await updateAccountCurrencyBalance(fromAccount.id, currency, -amountValue);
      await updateAccountCurrencyBalance(toAccount.id, currency, amountValue);

      if (debitCommissionType !== "none" && debitCommAmt > 0) {
        const commType = debitCommissionType === "earned" ? "earned" : "paid";
        await createCommissionFromTransaction(
          transactionId,
          commType,
          debitCommAmt,
          currency,
          `عمولة قيد مزدوج (مدين) - ${fromAccount.name}`,
          fromAccount.id,
          fromAccount.name
        );
      }

      if (creditCommissionType !== "none" && creditCommAmt > 0) {
        const commType = creditCommissionType === "earned" ? "earned" : "paid";
        await createCommissionFromTransaction(
          transactionId,
          commType,
          creditCommAmt,
          currency,
          `عمولة قيد مزدوج (دائن) - ${toAccount.name}`,
          toAccount.id,
          toAccount.name
        );
      }
    }

    setLoading(false);
    navigation.goBack();
  };

  const renderAccountModal = (
    visible: boolean,
    onClose: () => void,
    onSelect: (account: Account) => void,
    selectedAccount: Account | null,
    title: string
  ) => {
    const filteredList = accounts.filter((a) => !accountSearch || a.name.includes(accountSearch));
    
    return (
      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setAccountSearch(""); onClose(); }}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">{title}</ThemedText>
            <Pressable onPress={() => { setAccountSearch(""); onClose(); }}>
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
            data={filteredList}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSelect(item);
                  setAccountSearch("");
                  onClose();
                }}
                style={[styles.accountItem, { backgroundColor: selectedAccount?.id === item.id ? theme.primary + "15" : theme.backgroundDefault, borderColor: selectedAccount?.id === item.id ? theme.primary : theme.border }]}
              >
                <View style={styles.accountItemContent}>
                  <View>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(item.type)}</ThemedText>
                  </View>
                  <ThemedText type="body" style={{ color: item.balance >= 0 ? theme.success : theme.error }}>
                    {formatCurrency(Math.abs(item.balance), item.currency)}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    );
  };

  return (
    <GradientBackground>
    <KeyboardAwareScrollViewCompat
      style={styles.container}
      contentContainerStyle={{
        paddingTop: Spacing.lg,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={[styles.headerCard, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
        <Feather name="book-open" size={24} color={theme.primary} />
        <View>
          <ThemedText type="h4" style={{ color: theme.primary }}>قيد مزدوج</ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>نقل مبلغ بين حسابين</ThemedText>
        </View>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          التاريخ
        </ThemedText>
        <DatePickerField value={transactionDate} onChange={setTransactionDate} label="التاريخ" />
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          المبلغ
        </ThemedText>
        <View style={[styles.amountInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <TextInput
            style={[styles.amountText, { color: theme.text }]}
            placeholder="0.00"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={(t) => setAmount(formatAmountInput(t))}
            textAlign="right"
          />
        </View>
      </View>

      <CurrencyPicker value={currency} onChange={setCurrency} label="العملة" />

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          من حساب (مدين)
        </ThemedText>
        <Pressable
          onPress={() => setFromAccountModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: theme.error + "10", borderColor: theme.error }]}
        >
          <View style={styles.accountSelectorContent}>
            <Feather name="arrow-up-right" size={20} color={theme.error} />
            {fromAccount ? (
              <View>
                <ThemedText type="body">{fromAccount.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(fromAccount.type)}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الحساب المدين...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.commissionSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          عمولة الحساب المدين
        </ThemedText>
        <View style={styles.commissionTypeRow}>
          {COMMISSION_TYPES.map((ct) => (
            <Pressable
              key={`debit-${ct.code}`}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setDebitCommissionType(ct.code as CommissionType);
              }}
              style={[
                styles.commissionTypeButton,
                {
                  backgroundColor: debitCommissionType === ct.code
                    ? (ct.code === "earned" ? theme.success : ct.code === "paid" ? theme.error : theme.backgroundSecondary)
                    : theme.backgroundSecondary,
                },
              ]}
            >
              <ThemedText
                type="small"
                style={{ color: debitCommissionType === ct.code ? "#FFFFFF" : theme.textSecondary, fontWeight: "600" }}
              >
                {ct.name}
              </ThemedText>
            </Pressable>
          ))}
        </View>
        {debitCommissionType !== "none" ? (
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text, marginTop: Spacing.sm }]}
            placeholder="مبلغ العمولة"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            value={debitCommissionAmount}
            onChangeText={(t) => setDebitCommissionAmount(formatAmountInput(t))}
            textAlign="right"
          />
        ) : null}
      </View>

      <View style={styles.arrowContainer}>
        <View style={[styles.arrowLine, { backgroundColor: theme.border }]} />
        <View style={[styles.arrowIcon, { backgroundColor: theme.backgroundDefault }]}>
          <Feather name="arrow-down" size={24} color={theme.primary} />
        </View>
        <View style={[styles.arrowLine, { backgroundColor: theme.border }]} />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          إلى حساب (دائن)
        </ThemedText>
        <Pressable
          onPress={() => setToAccountModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: theme.success + "10", borderColor: theme.success }]}
        >
          <View style={styles.accountSelectorContent}>
            <Feather name="arrow-down-left" size={20} color={theme.success} />
            {toAccount ? (
              <View>
                <ThemedText type="body">{toAccount.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(toAccount.type)}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الحساب الدائن...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.commissionSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          عمولة الحساب الدائن (علينا)
        </ThemedText>
        <View style={styles.commissionTypeRow}>
          {[
            { code: "paid", name: "علينا" },
            { code: "none", name: "بدون عمولة" },
          ].map((ct) => (
            <Pressable
              key={`credit-${ct.code}`}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setCreditCommissionType(ct.code as CommissionType);
              }}
              style={[
                styles.commissionTypeButton,
                {
                  backgroundColor: creditCommissionType === ct.code
                    ? (ct.code === "paid" ? theme.error : theme.backgroundSecondary)
                    : theme.backgroundSecondary,
                },
              ]}
            >
              <ThemedText
                type="small"
                style={{ color: creditCommissionType === ct.code ? "#FFFFFF" : theme.textSecondary, fontWeight: "600" }}
              >
                {ct.name}
              </ThemedText>
            </Pressable>
          ))}
        </View>
        {creditCommissionType === "paid" ? (
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text, marginTop: Spacing.sm }]}
            placeholder="مبلغ العمولة"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            value={creditCommissionAmount}
            onChangeText={(t) => setCreditCommissionAmount(formatAmountInput(t))}
            textAlign="right"
          />
        ) : null}
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          ملاحظات (اختياري)
        </ThemedText>
        <TextInput
          style={[styles.textInput, styles.notesInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
          placeholder="أضف ملاحظة..."
          placeholderTextColor={theme.textSecondary}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          textAlign="right"
          textAlignVertical="top"
        />
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الإنشاء..." : "تسجيل القيد"}
      </Button>

      {renderAccountModal(fromAccountModalVisible, () => setFromAccountModalVisible(false), setFromAccount, fromAccount, "اختر الحساب المدين")}
      {renderAccountModal(toAccountModalVisible, () => setToAccountModalVisible(false), setToAccount, toAccount, "اختر الحساب الدائن")}
    </KeyboardAwareScrollViewCompat>
    <SubscriptionModal visible={showModal} onClose={closeModal} onActivated={refresh} isTrialExceeded={status.isTrialExceeded} isExpired={status.isExpired} operationCount={status.operationCount} trialLimit={status.trialLimit} />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerCard: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.xl },
  amountSection: { marginBottom: Spacing.lg },
  label: { marginBottom: Spacing.sm },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, minHeight: 56 },
  amountText: { fontSize: 32, fontWeight: "700", paddingVertical: 4 },
  inputSection: { marginBottom: Spacing.lg },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40 },
  notesInput: { minHeight: 80, height: undefined },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, height: 40 },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  arrowContainer: { alignItems: "center", marginVertical: Spacing.md },
  arrowLine: { width: 2, height: 20 },
  arrowIcon: { padding: Spacing.sm, borderRadius: BorderRadius.full },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
  commissionSection: { marginBottom: Spacing.lg },
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, alignItems: "center" },
});
