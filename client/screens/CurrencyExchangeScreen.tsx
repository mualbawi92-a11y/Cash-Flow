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
import { Transaction, Account, getAccountTypeName, formatCurrency, getCurrencySymbol, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance, getSystemAccount, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import TransactionReceipt, { ReceiptData } from "@/components/TransactionReceipt";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "CurrencyExchange">;
type ExchangeType = "buy" | "sell";
type PaymentMode = "cash" | "deferred";

export default function CurrencyExchangeScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;

  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  const [exchangeType, setExchangeType] = useState<ExchangeType>("sell");
  const [foreignCurrency, setForeignCurrency] = useState("USD");
  const [amount, setAmount] = useState(editTransaction?.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
  const [exchangeRate, setExchangeRate] = useState("");
  const [clientAccount, setClientAccount] = useState<Account | null>(null);
  const [cashBoxAccount, setCashBoxAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();
  const isEditing = !!editTransaction;
  const LOCAL_CURRENCY = "IQD";

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      const client = accounts.find((a) => a.id === editTransaction.accountId);
      if (client) setClientAccount(client);
      setTransactionDate(new Date(editTransaction.createdAt));
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));

    // استخدام الصندوق الأساسي من حسابات النظام
    const systemCashBox = await getSystemAccount("cash_box");
    if (systemCashBox) {
      setCashBoxAccount(systemCashBox);
    }
  };

  const calculatedIQDAmount = () => {
    const amountVal = parseFloat(parseAmountInput(amount)) || 0;
    const rateVal = parseFloat(parseAmountInput(exchangeRate)) || 0;
    return amountVal * rateVal;
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (loading) {
      return;
    }

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال كمية صحيحة");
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

    if (!exchangeRate || parseFloat(parseAmountInput(exchangeRate)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال سعر الصرف بالدينار");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const foreignAmount = parseFloat(parseAmountInput(amount));
    const rateValue = parseFloat(parseAmountInput(exchangeRate));
    const iqdAmount = foreignAmount * rateValue;

    const currencyTradingAccount = await getSystemAccount("currency_trading");

    if (isEditing && editTransaction) {
      setLoading(false);
      navigation.goBack();
      return;
    }

    const transactionId = generateId();
    const targetAccount = paymentMode === "cash" ? cashBoxAccount : clientAccount;

    const operationLabel = exchangeType === "sell" ? "بيع" : "شراء";
    const modeLabel = paymentMode === "cash" ? "نقدي" : "آجل";

    const transaction: Transaction = {
      id: transactionId,
      type: "currency_exchange",
      amount: foreignAmount,
      currency: foreignCurrency,
      toCurrency: LOCAL_CURRENCY,
      toAmount: iqdAmount,
      exchangeRate: rateValue,
      accountId: targetAccount?.id,
      accountName: targetAccount?.name,
      toAccountId: currencyTradingAccount?.id,
      toAccountName: currencyTradingAccount?.name,
      notes: `${operationLabel} ${foreignCurrency} - ${modeLabel}${notes ? " - " + notes.trim() : ""}`,
      status: "completed",
      createdAt: transactionDate.toISOString(),
    };

    await saveTransaction(transaction);

    if (exchangeType === "sell") {
      // بيع عملة = نحن نبيع للزبون: نسلم دولار ونستلم دينار
      if (paymentMode === "deferred" && clientAccount && currencyTradingAccount) {
        // حساب التداول: سالب دولار (سلمنا دولار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, -foreignAmount);
        // حساب العميل: موجب دولار (استلم دولار - له علينا)
        await updateAccountCurrencyBalance(clientAccount.id, foreignCurrency, foreignAmount);
        // حساب العميل: سالب دينار (يدين لنا دينار - عليه)
        await updateAccountCurrencyBalance(clientAccount.id, LOCAL_CURRENCY, -iqdAmount);
        // حساب التداول: موجب دينار (لنا دينار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, iqdAmount);
      } else if (paymentMode === "cash" && cashBoxAccount && currencyTradingAccount) {
        // بيع نقدي: التداول مدين بالعملة، الصندوق دائن (عكسه)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, -foreignAmount);
        await updateAccountCurrencyBalance(cashBoxAccount.id, foreignCurrency, foreignAmount);
        // التداول دائن بالدينار، الصندوق مدين (عكسه)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, iqdAmount);
        await updateAccountCurrencyBalance(cashBoxAccount.id, LOCAL_CURRENCY, -iqdAmount);
      }
    } else {
      // شراء عملة = نحن نشتري من الزبون: نستلم دولار ونسلم دينار
      if (paymentMode === "deferred" && clientAccount && currencyTradingAccount) {
        // حساب العميل: سالب دولار (سلم دولار - عليه)
        await updateAccountCurrencyBalance(clientAccount.id, foreignCurrency, -foreignAmount);
        // حساب التداول: موجب دولار (استلمنا دولار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, foreignAmount);
        // حساب التداول: سالب دينار (سلمنا دينار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, -iqdAmount);
        // حساب العميل: موجب دينار (استلم دينار - له)
        await updateAccountCurrencyBalance(clientAccount.id, LOCAL_CURRENCY, iqdAmount);
      } else if (paymentMode === "cash" && cashBoxAccount && currencyTradingAccount) {
        // شراء نقدي: التداول دائن بالعملة، الصندوق مدين (عكسه)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, foreignAmount);
        await updateAccountCurrencyBalance(cashBoxAccount.id, foreignCurrency, -foreignAmount);
        // التداول مدين بالدينار، الصندوق دائن (عكسه)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, -iqdAmount);
        await updateAccountCurrencyBalance(cashBoxAccount.id, LOCAL_CURRENCY, iqdAmount);
      }
    }

    await recalculateAllBalances();
    setLoading(false);

    const foreignAmt = parseFloat(parseAmountInput(amount));
    const rateVal = parseFloat(parseAmountInput(exchangeRate));
    const iqdAmt = foreignAmt * rateVal;
    const rows: ReceiptData["rows"] = [
      { label: "طريقة الدفع", value: paymentMode === "cash" ? "نقدي" : "آجل" },
      { label: "المبلغ بالدينار", value: formatCurrency(iqdAmt, "IQD"), highlight: true },
      { label: "سعر الصرف", value: `1 ${foreignCurrency} = ${formatCurrency(rateVal, "IQD")}` },
    ];
    if (paymentMode === "deferred" && clientAccount)
      rows.push({ label: "حساب العميل", value: clientAccount.name });
    if (notes.trim()) rows.push({ label: "ملاحظات", value: notes.trim() });

    setReceiptData({
      title: exchangeType === "sell" ? "بيع عملة" : "شراء عملة",
      transactionId: transaction.id,
      amount: foreignAmt,
      currency: foreignCurrency,
      date: transactionDate.toISOString(),
      rows,
      transaction,
    });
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
              placeholderTextColor="rgba(0,0,0,0.35)"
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
      </View>

      {paymentMode === "deferred" ? (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
            حساب العميل *
          </ThemedText>
          <Pressable
            onPress={() => setAccountModalVisible(true)}
            style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: theme.primary }]}
          >
            <View style={styles.accountSelectorContent}>
              <Feather name="user" size={20} color={theme.primary} />
              {clientAccount ? (
                <View>
                  <ThemedText type="body" style={{ color: "#1A1A1A" }}>{clientAccount.name}</ThemedText>
                  <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(clientAccount.type)}</ThemedText>
                </View>
              ) : (
                <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر حساب العميل...</ThemedText>
              )}
            </View>
            <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
          </Pressable>
        </View>
      ) : (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
            الصندوق
          </ThemedText>
          <View style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}>
            <View style={styles.accountSelectorContent}>
              <Feather name="box" size={20} color={theme.success} />
              <View>
                <ThemedText type="body" style={{ color: "#1A1A1A" }}>{cashBoxAccount?.name || "الصندوق الرئيسي"}</ThemedText>
                <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>حساب نظام</ThemedText>
              </View>
            </View>
          </View>
        </View>
      )}

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          التاريخ
        </ThemedText>
        <DatePickerField value={transactionDate} onChange={setTransactionDate} label="التاريخ" />
      </View>

      <View style={styles.inputSection}>
        <CurrencyPicker 
          value={foreignCurrency} 
          onChange={setForeignCurrency} 
          label="العملة الأجنبية"
          excludeCurrencies={[LOCAL_CURRENCY]}
        />
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          الكمية ({getCurrencySymbol(foreignCurrency)})
        </ThemedText>
        <View style={[styles.amountInput, { backgroundColor: "#F8FAFA" }]}>
          <TextInput
            style={styles.amountText}
            placeholder="0"
            placeholderTextColor="rgba(0,0,0,0.35)"
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={(t) => setAmount(formatAmountInput(t))}
            textAlign="right"
          />
        </View>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          سعر الصرف (دينار عراقي)
        </ThemedText>
        <TextInput
          style={[styles.textInput]}
          placeholder="مثال: 1300"
          placeholderTextColor="rgba(0,0,0,0.35)"
          value={exchangeRate}
          onChangeText={(t) => setExchangeRate(formatAmountInput(t))}
          keyboardType="decimal-pad"
          textAlign="right"
        />
      </View>

      <View style={[styles.resultCard, { backgroundColor: theme.success + "15", borderColor: theme.success }]}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>الإجمالي بالدينار العراقي</ThemedText>
        <ThemedText type="h2" style={{ color: theme.success }}>
          {formatCurrency(calculatedIQDAmount(), LOCAL_CURRENCY)}
        </ThemedText>
      </View>

      <View style={[styles.summaryCard]}>
        <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>ملخص العملية:</ThemedText>
        <ThemedText type="body" style={{ color: theme.text }}>
          {exchangeType === "sell" 
            ? `نبيع ${amount || "0"} ${getCurrencySymbol(foreignCurrency)} للزبون مقابل ${formatCurrency(calculatedIQDAmount(), LOCAL_CURRENCY)}`
            : `نشتري ${amount || "0"} ${getCurrencySymbol(foreignCurrency)} من الزبون مقابل ${formatCurrency(calculatedIQDAmount(), LOCAL_CURRENCY)}`
          }
        </ThemedText>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          ملاحظات (اختياري)
        </ThemedText>
        <TextInput
          style={[styles.textInput, styles.notesInput]}
          placeholder="أضف ملاحظة..."
          placeholderTextColor="rgba(0,0,0,0.35)"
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

    </KeyboardAwareScrollViewCompat>
    <SubscriptionModal visible={showModal} onClose={closeModal} onActivated={refresh} isTrialExceeded={status.isTrialExceeded} isExpired={status.isExpired} operationCount={status.operationCount} trialLimit={status.trialLimit} />
    <TransactionReceipt
      visible={receiptData !== null}
      data={receiptData}
      onClose={() => { setReceiptData(null); navigation.goBack(); }}
      onDetails={() => {
        const tx = receiptData?.transaction;
        setReceiptData(null);
        if (tx) navigation.navigate("TransactionDetails", { transaction: tx });
        else navigation.goBack();
      }}
    />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  headerCard: { flexDirection: "row", alignItems: "center", gap: Spacing.md, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  modeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  modeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg },
  typeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.xl },
  typeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  inputSection: { marginBottom: Spacing.xs },
  label: { marginBottom: 2 },
  amountSection: { marginBottom: Spacing.xs },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: "#F8FAFA" },
  amountText: { fontSize: 26, fontWeight: "700", color: "#1A1A1A" },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40, color: "#1A1A1A", backgroundColor: "#F8FAFA" },
  notesInput: { minHeight: 80, height: undefined },
  resultCard: { padding: Spacing.xl, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center", marginBottom: Spacing.lg, gap: Spacing.sm },
  summaryCard: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.lg },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3" },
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