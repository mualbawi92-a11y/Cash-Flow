import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Transaction, Account, getAccountTypeName, formatCurrency, getExchangeRate } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountBalance, getSystemAccount } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "CurrencyExchange">;
type ExchangeType = "buy" | "sell";
type PaymentMode = "cash" | "deferred";

export default function CurrencyExchangeScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [exchangeType, setExchangeType] = useState<ExchangeType>("buy");
  const [amount, setAmount] = useState(editTransaction?.amount?.toString() || "");
  const [fromCurrency, setFromCurrency] = useState(editTransaction?.currency || "USD");
  const [toCurrency, setToCurrency] = useState(editTransaction?.toCurrency || "IQD");
  const [exchangeRate, setExchangeRate] = useState(editTransaction?.exchangeRate?.toString() || "");
  const [clientAccount, setClientAccount] = useState<Account | null>(null);
  const [cashBoxAccount, setCashBoxAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [loading, setLoading] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [cashBoxModalVisible, setCashBoxModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  const isEditing = !!editTransaction;

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      const client = accounts.find((a) => a.id === editTransaction.accountId);
      if (client) setClientAccount(client);
    }
  }, [editTransaction, accounts]);

  useEffect(() => {
    if (!editTransaction && fromCurrency && toCurrency && fromCurrency !== toCurrency) {
      const rate = getExchangeRate(fromCurrency, toCurrency);
      setExchangeRate(rate.toString());
    }
  }, [fromCurrency, toCurrency]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));
    const cashBoxes = accts.filter((a) => a.type === "cash");
    setCashAccounts(cashBoxes);
    if (cashBoxes.length > 0 && !cashBoxAccount) {
      setCashBoxAccount(cashBoxes[0]);
    }
  };

  const calculatedAmount = () => {
    const amountVal = parseFloat(amount) || 0;
    const rateVal = parseFloat(exchangeRate) || 0;
    return amountVal * rateVal;
  };

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (paymentMode === "deferred" && !clientAccount) {
      Alert.alert("خطأ", "الرجاء اختيار حساب العميل");
      return;
    }

    if (paymentMode === "cash" && !cashBoxAccount) {
      Alert.alert("خطأ", "الرجاء اختيار الصندوق");
      return;
    }

    if (!exchangeRate || parseFloat(exchangeRate) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال سعر الصرف");
      return;
    }

    if (fromCurrency === toCurrency) {
      Alert.alert("خطأ", "يجب اختيار عملتين مختلفتين");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const amountValue = parseFloat(amount);
    const rateValue = parseFloat(exchangeRate);
    const toAmountValue = amountValue * rateValue;

    const exchangeDiffAccount = await getSystemAccount("exchange_diff");
    const currencyTradingAccount = await getSystemAccount("currency_trading");

    if (isEditing && editTransaction) {
      setLoading(false);
      navigation.goBack();
      return;
    }

    const transactionId = generateId();
    const targetAccount = paymentMode === "cash" ? cashBoxAccount : clientAccount;

    const transaction: Transaction = {
      id: transactionId,
      type: "currency_exchange",
      amount: amountValue,
      currency: fromCurrency,
      toCurrency,
      toAmount: toAmountValue,
      exchangeRate: rateValue,
      accountId: targetAccount?.id,
      accountName: targetAccount?.name,
      toAccountId: paymentMode === "deferred" ? currencyTradingAccount?.id : exchangeDiffAccount?.id,
      toAccountName: paymentMode === "deferred" ? currencyTradingAccount?.name : exchangeDiffAccount?.name,
      notes: `${paymentMode === "cash" ? "نقدي" : "آجل"} - ${exchangeType === "buy" ? "شراء" : "بيع"} ${notes ? " - " + notes.trim() : ""}`,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(transaction);

    if (paymentMode === "deferred" && clientAccount) {
      if (exchangeType === "buy") {
        await updateAccountBalance(clientAccount.id, -amountValue);
      } else {
        await updateAccountBalance(clientAccount.id, amountValue);
      }
      if (currencyTradingAccount) {
        if (exchangeType === "buy") {
          await updateAccountBalance(currencyTradingAccount.id, amountValue);
        } else {
          await updateAccountBalance(currencyTradingAccount.id, -amountValue);
        }
      }
    } else if (paymentMode === "cash" && cashBoxAccount) {
      if (exchangeType === "buy") {
        await updateAccountBalance(cashBoxAccount.id, -amountValue);
      } else {
        await updateAccountBalance(cashBoxAccount.id, amountValue);
      }
    }

    if (exchangeDiffAccount) {
      const marketRate = getExchangeRate(fromCurrency, toCurrency);
      const marketValue = amountValue * marketRate;
      const diff = toAmountValue - marketValue;
      if (diff !== 0) {
        await updateAccountBalance(exchangeDiffAccount.id, diff);
      }
    }

    setLoading(false);
    navigation.goBack();
  };

  const renderAccountModal = () => {
    const filteredList = accounts.filter((a) => !accountSearch || a.name.includes(accountSearch));
    
    return (
      <Modal visible={accountModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setAccountSearch(""); setAccountModalVisible(false); }}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر حساب العميل</ThemedText>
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
            data={filteredList}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setClientAccount(item);
                  setAccountSearch("");
                  setAccountModalVisible(false);
                }}
                style={[styles.accountItem, { backgroundColor: clientAccount?.id === item.id ? theme.primary + "15" : theme.backgroundDefault, borderColor: clientAccount?.id === item.id ? theme.primary : theme.border }]}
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

  const renderCashBoxModal = () => {
    return (
      <Modal visible={cashBoxModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCashBoxModalVisible(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر الصندوق</ThemedText>
            <Pressable onPress={() => setCashBoxModalVisible(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={cashAccounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد صناديق</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setCashBoxAccount(item);
                  setCashBoxModalVisible(false);
                }}
                style={[styles.accountItem, { backgroundColor: cashBoxAccount?.id === item.id ? theme.primary + "15" : theme.backgroundDefault, borderColor: cashBoxAccount?.id === item.id ? theme.primary : theme.border }]}
              >
                <View style={styles.accountItemContent}>
                  <View>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>صندوق</ThemedText>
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
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={[styles.headerCard, { backgroundColor: "#9C27B0" + "15", borderColor: "#9C27B0" }]}>
        <Feather name="repeat" size={24} color="#9C27B0" />
        <ThemedText type="h4" style={{ color: "#9C27B0" }}>{isEditing ? "تعديل عملية الصرف" : "بيع وشراء العملات"}</ThemedText>
      </View>

      <View style={styles.modeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("cash");
          }}
          style={[
            styles.modeButton,
            { backgroundColor: paymentMode === "cash" ? theme.primary : theme.backgroundSecondary },
          ]}
        >
          <Feather name="box" size={18} color={paymentMode === "cash" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: paymentMode === "cash" ? "#FFFFFF" : theme.textSecondary }}>
            نقدي
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("deferred");
          }}
          style={[
            styles.modeButton,
            { backgroundColor: paymentMode === "deferred" ? theme.primary : theme.backgroundSecondary },
          ]}
        >
          <Feather name="clock" size={18} color={paymentMode === "deferred" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: paymentMode === "deferred" ? "#FFFFFF" : theme.textSecondary }}>
            آجل
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.typeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setExchangeType("buy");
          }}
          style={[
            styles.typeButton,
            { backgroundColor: exchangeType === "buy" ? theme.success : theme.backgroundSecondary },
          ]}
        >
          <Feather name="arrow-down-left" size={20} color={exchangeType === "buy" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: exchangeType === "buy" ? "#FFFFFF" : theme.textSecondary }}>
            شراء عملة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setExchangeType("sell");
          }}
          style={[
            styles.typeButton,
            { backgroundColor: exchangeType === "sell" ? theme.error : theme.backgroundSecondary },
          ]}
        >
          <Feather name="arrow-up-right" size={20} color={exchangeType === "sell" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: exchangeType === "sell" ? "#FFFFFF" : theme.textSecondary }}>
            بيع عملة
          </ThemedText>
        </Pressable>
      </View>

      {paymentMode === "deferred" ? (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
            حساب العميل *
          </ThemedText>
          <Pressable
            onPress={() => setAccountModalVisible(true)}
            style={[styles.accountSelector, { backgroundColor: theme.primary + "10", borderColor: theme.primary }]}
          >
            <View style={styles.accountSelectorContent}>
              <Feather name="user" size={20} color={theme.primary} />
              {clientAccount ? (
                <View>
                  <ThemedText type="body">{clientAccount.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(clientAccount.type)}</ThemedText>
                </View>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر حساب العميل...</ThemedText>
              )}
            </View>
            <Feather name="chevron-down" size={20} color={theme.textSecondary} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
            الصندوق *
          </ThemedText>
          <Pressable
            onPress={() => setCashBoxModalVisible(true)}
            style={[styles.accountSelector, { backgroundColor: theme.success + "10", borderColor: theme.success }]}
          >
            <View style={styles.accountSelectorContent}>
              <Feather name="box" size={20} color={theme.success} />
              {cashBoxAccount ? (
                <View>
                  <ThemedText type="body">{cashBoxAccount.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>صندوق</ThemedText>
                </View>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الصندوق...</ThemedText>
              )}
            </View>
            <Feather name="chevron-down" size={20} color={theme.textSecondary} />
          </Pressable>
        </View>
      )}

      <View style={styles.currencyRow}>
        <View style={styles.currencyColumn}>
          <CurrencyPicker value={fromCurrency} onChange={setFromCurrency} label="من عملة" />
        </View>
        <View style={styles.arrowColumn}>
          <Feather name="arrow-left" size={24} color={theme.primary} />
        </View>
        <View style={styles.currencyColumn}>
          <CurrencyPicker value={toCurrency} onChange={setToCurrency} label="إلى عملة" />
        </View>
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          المبلغ ({fromCurrency})
        </ThemedText>
        <View style={[styles.amountInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <TextInput
            style={[styles.amountText, { color: theme.text }]}
            placeholder="0.00"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            textAlign="right"
          />
        </View>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          سعر الصرف
        </ThemedText>
        <TextInput
          style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
          placeholder="0.00"
          placeholderTextColor={theme.textSecondary}
          value={exchangeRate}
          onChangeText={setExchangeRate}
          keyboardType="decimal-pad"
          textAlign="right"
        />
      </View>

      <View style={[styles.resultCard, { backgroundColor: theme.success + "15", borderColor: theme.success }]}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>المبلغ المحول ({toCurrency})</ThemedText>
        <ThemedText type="h2" style={{ color: theme.success }}>
          {formatCurrency(calculatedAmount(), toCurrency)}
        </ThemedText>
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
        {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : "تسجيل عملية الصرف"}
      </Button>

      {renderAccountModal()}
      {renderCashBoxModal()}
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerCard: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.lg },
  modeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.lg },
  modeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg },
  typeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.xl },
  typeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  inputSection: { marginBottom: Spacing.lg },
  label: { marginBottom: Spacing.sm },
  currencyRow: { flexDirection: "row", alignItems: "center", marginBottom: Spacing.lg },
  currencyColumn: { flex: 1 },
  arrowColumn: { paddingHorizontal: Spacing.md, paddingTop: Spacing.xl },
  amountSection: { marginBottom: Spacing.lg },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg },
  amountText: { fontSize: 32, fontWeight: "700" },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, fontSize: 16 },
  notesInput: { minHeight: 100 },
  resultCard: { padding: Spacing.xl, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center", marginBottom: Spacing.lg, gap: Spacing.sm },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
});
