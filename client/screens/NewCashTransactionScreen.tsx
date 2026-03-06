import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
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
import { Transaction, Account, getAccountTypeName, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance, getSystemAccount, getAccountById, updateTransaction, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type CashTransactionRouteProp = RouteProp<RootStackParamList, "NewCashTransaction">;

export default function NewCashTransactionScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<CashTransactionRouteProp>();
  const passedType = route.params?.type;
  const editTransaction = route.params?.transaction;

  const [type, setType] = useState<"receipt" | "payment">(passedType || "receipt");
  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();
  const isEditing = !!editTransaction;
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notes, setNotes] = useState("");
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction) {
      setAmount(editTransaction.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
      setCurrency(editTransaction.currency || "USD");
      setNotes(editTransaction.notes || "");
      const accountId = editTransaction.type === "receipt" ? editTransaction.accountId : editTransaction.toAccountId;
      if (accountId && accounts.length > 0) {
        const acct = accounts.find(a => a.id === accountId);
        if (acct) setSelectedAccount(acct);
      }
      setTransactionDate(new Date(editTransaction.createdAt));
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter(a => a.type !== "system"));
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!selectedAccount) {
      Alert.alert("خطأ", "الرجاء اختيار حساب");
      return;
    }

    const amountValue = parseFloat(parseAmountInput(amount));
    const cashBox = await getSystemAccount("cash_box");

    if (type === "payment" && cashBox) {
      const currentCashBox = await getAccountById(cashBox.id);
      const currencyBalance = currentCashBox?.balances?.[currency] || 0;
      if (currencyBalance >= 0) {
        Alert.alert("خطأ", `الصندوق الرئيسي لا يحتوي على رصيد بعملة ${currency}`);
        return;
      }
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    if (isEditing && editTransaction) {
      await updateTransaction(editTransaction.id, {
        amount: amountValue,
        currency,
        accountId: type === "receipt" ? selectedAccount.id : cashBox?.id,
        accountName: type === "receipt" ? selectedAccount.name : "الصندوق",
        toAccountId: type === "receipt" ? cashBox?.id : selectedAccount.id,
        toAccountName: type === "receipt" ? "الصندوق" : selectedAccount.name,
        notes: notes.trim() || undefined,
        createdAt: transactionDate.toISOString(),
      });
      await recalculateAllBalances();
    } else {
      const transaction: Transaction = {
        id: generateId(),
        type,
        amount: amountValue,
        currency,
        accountId: type === "receipt" ? selectedAccount.id : cashBox?.id,
        accountName: type === "receipt" ? selectedAccount.name : "الصندوق",
        toAccountId: type === "receipt" ? cashBox?.id : selectedAccount.id,
        toAccountName: type === "receipt" ? "الصندوق" : selectedAccount.name,
        notes: notes.trim() || undefined,
        status: "completed",
        createdAt: transactionDate.toISOString(),
      };

      await saveTransaction(transaction);

      if (type === "receipt") {
        await updateAccountCurrencyBalance(selectedAccount.id, currency, amountValue);
        if (cashBox) await updateAccountCurrencyBalance(cashBox.id, currency, -amountValue);
      } else {
        await updateAccountCurrencyBalance(selectedAccount.id, currency, -amountValue);
        if (cashBox) await updateAccountCurrencyBalance(cashBox.id, currency, amountValue);
      }
      await recalculateAllBalances();
    }
    
    setLoading(false);
    navigation.goBack();
  };

  const isReceipt = type === "receipt";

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
      <View style={[styles.headerCard, { backgroundColor: (isReceipt ? theme.success : theme.error) + "15", borderColor: isReceipt ? theme.success : theme.error }]}>
        <Feather name={isReceipt ? "arrow-down-left" : "arrow-up-right"} size={24} color={isReceipt ? theme.success : theme.error} />
        <View>
          <ThemedText type="h4" style={{ color: isReceipt ? theme.success : theme.error }}>{isEditing ? (isReceipt ? "تعديل القبض" : "تعديل الصرف") : (isReceipt ? "قبض" : "صرف")}</ThemedText>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>{isReceipt ? "استلام مبلغ من حساب" : "دفع مبلغ لحساب"}</ThemedText>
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
        <View
          style={[
            styles.amountInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
        >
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

      <CurrencyPicker
        value={currency}
        onChange={setCurrency}
        label="العملة"
      />

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          حساب الزبون
        </ThemedText>
        <Pressable
          onPress={() => setAccountModalVisible(true)}
          style={[
            styles.accountSelector,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
        >
          {selectedAccount ? (
            <View>
              <ThemedText type="body">{selectedAccount.name}</ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {getAccountTypeName(selectedAccount.type)}
              </ThemedText>
            </View>
          ) : (
            <ThemedText type="body" style={{ color: theme.textSecondary }}>
              اختر حساب...
            </ThemedText>
          )}
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          ملاحظات (اختياري)
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            styles.notesInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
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
        {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : isReceipt ? "تسجيل القبض" : "تسجيل الصرف"}
      </Button>

      <Modal
        visible={accountModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { setAccountSearch(""); setAccountModalVisible(false); }}
      >
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: theme.backgroundRoot,
              paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl,
            },
          ]}
        >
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
            data={accounts.filter((a) => !accountSearch || a.name.includes(accountSearch))}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{
              paddingHorizontal: Spacing.lg,
              paddingBottom: insets.bottom + Spacing.xl,
            }}
            ListEmptyComponent={
              <View style={styles.emptyAccounts}>
                <ThemedText type="body" style={{ color: theme.textSecondary }}>
                  لا توجد حسابات
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedAccount(item);
                  setAccountSearch("");
                  setAccountModalVisible(false);
                }}
                style={[
                  styles.accountItem,
                  {
                    backgroundColor:
                      selectedAccount?.id === item.id
                        ? theme.primary + "15"
                        : theme.backgroundDefault,
                    borderColor:
                      selectedAccount?.id === item.id ? theme.primary : theme.border,
                  },
                ]}
              >
                <View>
                  <ThemedText type="h4">{item.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {getAccountTypeName(item.type)}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </KeyboardAwareScrollViewCompat>
    <SubscriptionModal visible={showModal} onClose={closeModal} onActivated={refresh} isTrialExceeded={status.isTrialExceeded} isExpired={status.isExpired} operationCount={status.operationCount} trialLimit={status.trialLimit} />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  typeSelector: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  typeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
  },
  amountSection: {
    marginBottom: Spacing.lg,
  },
  label: {
    marginBottom: Spacing.sm,
  },
  amountInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    minHeight: 56,
  },
  amountText: {
    fontSize: 32,
    fontWeight: "700",
    paddingVertical: 4,
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  textInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 14,
    height: 40,
  },
  notesInput: {
    minHeight: 80,
    height: undefined,
  },
  accountSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    height: 40,
    borderWidth: 1,
  },
  submitButton: {
    marginTop: Spacing.lg,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  accountItem: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  emptyAccounts: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  searchContainer: { 
    flexDirection: "row", 
    alignItems: "center", 
    gap: Spacing.sm, 
    paddingHorizontal: Spacing.lg, 
    paddingBottom: Spacing.md 
  },
  searchInput: { 
    flex: 1, 
    fontSize: 16 
  },
  headerCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.xl,
  },
});
