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
import { Transaction, Account, getAccountTypeName, formatCurrency, getCurrencySymbol } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance, getSystemAccount } from "@/lib/storage";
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
  const [exchangeType, setExchangeType] = useState<ExchangeType>("sell");
  const [foreignCurrency, setForeignCurrency] = useState("USD");
  const [amount, setAmount] = useState(editTransaction?.amount?.toString() || "");
  const [exchangeRate, setExchangeRate] = useState("");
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
  const LOCAL_CURRENCY = "IQD";

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      const client = accounts.find((a) => a.id === editTransaction.accountId);
      if (client) setClientAccount(client);
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));
    const cashBoxes = accts.filter((a) => a.type === "cash");
    setCashAccounts(cashBoxes);
    if (cashBoxes.length > 0 && !cashBoxAccount) {
      setCashBoxAccount(cashBoxes[0]);
    }
  };

  const calculatedIQDAmount = () => {
    const amountVal = parseFloat(amount) || 0;
    const rateVal = parseFloat(exchangeRate) || 0;
    return amountVal * rateVal;
  };

  const handleSubmit = async () => {
    // منع الضغط المزدوج
    if (loading) {
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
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

    if (!exchangeRate || parseFloat(exchangeRate) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال سعر الصرف بالدينار");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const foreignAmount = parseFloat(amount);
    const rateValue = parseFloat(exchangeRate);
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
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(transaction);

    if (exchangeType === "sell") {
      // بيع عملة للعميل: نسلم دولار ونستلم دينار
      if (paymentMode === "deferred" && clientAccount && currencyTradingAccount) {
        console.log("=== DEFERRED SELL - NO CASH BOX ===");
        console.log("Updating ONLY: clientAccount.id=", clientAccount.id, "currencyTradingAccount.id=", currencyTradingAccount.id);
        // حساب التداول: سالب دولار (سلمنا دولار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, -foreignAmount);
        // حساب العميل: موجب دولار (استلم دولار - له علينا)
        await updateAccountCurrencyBalance(clientAccount.id, foreignCurrency, foreignAmount);
        // حساب العميل: سالب دينار (يدين لنا دينار - عليه)
        await updateAccountCurrencyBalance(clientAccount.id, LOCAL_CURRENCY, -iqdAmount);
        // حساب التداول: موجب دينار (لنا دينار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, iqdAmount);
        console.log("=== DEFERRED SELL COMPLETE ===");
      } else if (paymentMode === "cash" && cashBoxAccount && currencyTradingAccount) {
        console.log("=== CASH SELL - UPDATING CASH BOX ===");
        // الصندوق: سالب دولار (خرج دولار)
        await updateAccountCurrencyBalance(cashBoxAccount.id, foreignCurrency, -foreignAmount);
        // حساب التداول: سالب دولار (سلمنا دولار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, -foreignAmount);
        // حساب التداول: موجب دينار
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, iqdAmount);
        // الصندوق: موجب دينار (دخل دينار)
        await updateAccountCurrencyBalance(cashBoxAccount.id, LOCAL_CURRENCY, iqdAmount);
      }
    } else {
      // شراء عملة من العميل: نستلم دولار ونسلم دينار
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
        // حساب التداول: موجب دولار (استلمنا دولار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, foreignCurrency, foreignAmount);
        // الصندوق: موجب دولار (دخل دولار)
        await updateAccountCurrencyBalance(cashBoxAccount.id, foreignCurrency, foreignAmount);
        // الصندوق: سالب دينار (خرج دينار)
        await updateAccountCurrencyBalance(cashBoxAccount.id, LOCAL_CURRENCY, -iqdAmount);
        // حساب التداول: سالب دينار (سلمنا دينار)
        await updateAccountCurrencyBalance(currencyTradingAccount.id, LOCAL_CURRENCY, -iqdAmount);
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

      <View style={styles.inputSection}>
        <CurrencyPicker 
          value={foreignCurrency} 
          onChange={setForeignCurrency} 
          label="العملة الأجنبية"
          excludeCurrencies={[LOCAL_CURRENCY]}
        />
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الكمية ({getCurrencySymbol(foreignCurrency)})
        </ThemedText>
        <View style={[styles.amountInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <TextInput
            style={[styles.amountText, { color: theme.text }]}
            placeholder="0"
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
          سعر الصرف (دينار عراقي)
        </ThemedText>
        <TextInput
          style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
          placeholder="مثال: 1300"
          placeholderTextColor={theme.textSecondary}
          value={exchangeRate}
          onChangeText={setExchangeRate}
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

      <View style={[styles.summaryCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>ملخص العملية:</ThemedText>
        <ThemedText type="body" style={{ color: theme.text }}>
          {exchangeType === "sell" 
            ? `تسليم ${amount || "0"} ${getCurrencySymbol(foreignCurrency)} واستلام ${formatCurrency(calculatedIQDAmount(), LOCAL_CURRENCY)}`
            : `استلام ${amount || "0"} ${getCurrencySymbol(foreignCurrency)} وتسليم ${formatCurrency(calculatedIQDAmount(), LOCAL_CURRENCY)}`
          }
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
  amountSection: { marginBottom: Spacing.lg },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg },
  amountText: { fontSize: 32, fontWeight: "700" },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, fontSize: 16 },
  notesInput: { minHeight: 80 },
  resultCard: { padding: Spacing.xl, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center", marginBottom: Spacing.lg, gap: Spacing.sm },
  summaryCard: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.lg },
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
