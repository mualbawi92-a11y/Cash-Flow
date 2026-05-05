import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { scheduleDueDateNotification, cancelDueDateNotification } from "@/lib/notifications";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { DatePickerField } from "@/components/DatePickerField";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName, formatCurrency, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, createCommissionFromTransaction, updateTransaction, reverseCommission, getSettings, updateAccountCurrencyBalance, getSystemAccount, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import TransactionReceipt, { ReceiptData } from "@/components/TransactionReceipt";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "NewTransfer">;
type PaymentMode = "cash" | "deferred";

export default function NewTransferScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;

  const [type, setType] = useState<"transfer" | "outgoing_transfer">(editTransaction?.type === "outgoing_transfer" ? "outgoing_transfer" : "transfer");
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(editTransaction?.senderName ? "cash" : "deferred");
  const [amount, setAmount] = useState(editTransaction?.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
  const [currency, setCurrency] = useState(editTransaction?.currency || "USD");
  const [senderName, setSenderName] = useState(editTransaction?.senderName || "");
  const [beneficiaryName, setBeneficiaryName] = useState(editTransaction?.beneficiaryName || "");
  const [debitAccount, setDebitAccount] = useState<Account | null>(null);
  const [creditAccount, setCreditAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [commissionType, setCommissionType] = useState<CommissionType>(editTransaction?.commissionType || "none");
  const [commissionAmount, setCommissionAmount] = useState(editTransaction?.commissionAmount ? formatAmountInput(editTransaction.commissionAmount.toString()) : "");
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [receivingCity, setReceivingCity] = useState(editTransaction?.receivingCity || "");
  const [dueDate, setDueDate] = useState<Date | null>(editTransaction?.dueDate ? new Date(editTransaction.dueDate) : null);
  const [showDueDatePicker, setShowDueDatePicker] = useState(false);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [debitModalVisible, setDebitModalVisible] = useState(false);
  const [creditModalVisible, setCreditModalVisible] = useState(false);
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();
  const isIncoming = type === "transfer";
  const isEditing = !!editTransaction;
  const isCash = paymentMode === "cash";

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      if (editTransaction.senderName) {
        setPaymentMode("cash");
      } else {
        setPaymentMode("deferred");
      }
      const debit = accounts.find((a) => a.id === editTransaction.accountId);
      const credit = accounts.find((a) => a.id === editTransaction.toAccountId);
      if (debit) setDebitAccount(debit);
      if (credit) setCreditAccount(credit);
      setTransactionDate(new Date(editTransaction.createdAt));
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));
    setCashAccounts(accts.filter((a) => a.type === "cash"));
    const settings = await getSettings();
    setCities(settings.cities || []);
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!beneficiaryName.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم المستفيد");
      return;
    }

    if (isCash) {
      if (!senderName.trim()) {
        Alert.alert("خطأ", "الرجاء إدخال اسم المرسل");
        return;
      }
      if (!creditAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن");
        return;
      }
    } else {
      if (!debitAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب المدين (المرسل)");
        return;
      }
      if (!creditAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن (مسؤول التسليم)");
        return;
      }
      if (debitAccount.id === creditAccount.id) {
        Alert.alert("خطأ", "لا يمكن اختيار نفس الحساب للمدين والدائن");
        return;
      }
    }

    if (!receivingCity.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال مدينة الاستلام");
      return;
    }

    if (commissionType !== "none" && (!commissionAmount || parseFloat(parseAmountInput(commissionAmount)) <= 0)) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ العمولة");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const amountValue = parseFloat(parseAmountInput(amount));
    const commAmount = parseFloat(parseAmountInput(commissionAmount)) || 0;
    let savedTransaction: Transaction | null = null;

    if (isEditing && editTransaction) {
      const oldCurrency = editTransaction.currency || "USD";
      if (editTransaction.accountId) {
        await updateAccountCurrencyBalance(editTransaction.accountId, oldCurrency, editTransaction.amount);
      }
      if (editTransaction.toAccountId) {
        await updateAccountCurrencyBalance(editTransaction.toAccountId, oldCurrency, -editTransaction.amount);
      }
      await reverseCommission(editTransaction.id);

      if (isCash) {
        await updateTransaction(editTransaction.id, {
          type,
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          accountId: undefined,
          accountName: undefined,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });

        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          if (isIncoming) {
            // حوالة واردة نقدي: ندفع للمستفيد → الصندوق دائن (أقل سالب)
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, amountValue);
          } else {
            // حوالة صادرة نقدي: نستلم نقد → الصندوق مدين (أكثر سالب)
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
          }
        }

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة نقدي - ${senderName} → ${beneficiaryName}`
            : `عمولة حوالة صادرة نقدي - ${senderName} → ${beneficiaryName}`;

          await createCommissionFromTransaction(
            editTransaction.id,
            commType,
            commAmount,
            currency,
            description,
            creditAccount!.id,
            creditAccount!.name,
            transactionDate.toISOString()
          );
        }
      } else {
        await updateTransaction(editTransaction.id, {
          type,
          amount: amountValue,
          currency,
          senderName: undefined,
          beneficiaryName: beneficiaryName.trim(),
          accountId: debitAccount!.id,
          accountName: debitAccount!.name,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });

        await updateAccountCurrencyBalance(debitAccount!.id, currency, -amountValue);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة آجل - ${debitAccount!.name} → ${creditAccount!.name}`
            : `عمولة حوالة صادرة آجل - ${debitAccount!.name} → ${creditAccount!.name}`;

          await createCommissionFromTransaction(
            editTransaction.id,
            commType,
            commAmount,
            currency,
            description,
            debitAccount!.id,
            debitAccount!.name,
            transactionDate.toISOString()
          );
        }
      }
    } else {
      const transactionId = generateId();

      if (isCash) {
        const transaction: Transaction = {
          id: transactionId,
          type,
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;

        await saveTransaction(transaction);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          if (isIncoming) {
            // حوالة واردة نقدي: ندفع للمستفيد → الصندوق دائن (أقل سالب)
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, amountValue);
          } else {
            // حوالة صادرة نقدي: نستلم نقد → الصندوق مدين (أكثر سالب)
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
          }
        }

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة نقدي - ${senderName} → ${beneficiaryName}`
            : `عمولة حوالة صادرة نقدي - ${senderName} → ${beneficiaryName}`;

          await createCommissionFromTransaction(
            transactionId,
            commType,
            commAmount,
            currency,
            description,
            creditAccount!.id,
            creditAccount!.name,
            transactionDate.toISOString()
          );
        }
      } else {
        const transaction: Transaction = {
          id: transactionId,
          type,
          amount: amountValue,
          currency,
          beneficiaryName: beneficiaryName.trim(),
          accountId: debitAccount!.id,
          accountName: debitAccount!.name,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;

        await saveTransaction(transaction);
        await updateAccountCurrencyBalance(debitAccount!.id, currency, -amountValue);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة آجل - ${debitAccount!.name} → ${creditAccount!.name}`
            : `عمولة حوالة صادرة آجل - ${debitAccount!.name} → ${creditAccount!.name}`;

          await createCommissionFromTransaction(
            transactionId,
            commType,
            commAmount,
            currency,
            description,
            debitAccount!.id,
            debitAccount!.name,
            transactionDate.toISOString()
          );
        }
      }
    }

    await recalculateAllBalances();

    // جدولة إشعار الاستحقاق أو إلغاؤه
    const notifTxnId = isEditing ? editTransaction!.id : (savedTransaction?.id ?? null);
    if (notifTxnId) {
      if (dueDate) {
        const notifLabel = isIncoming
          ? `حوالة واردة - ${beneficiaryName.trim()}`
          : `حوالة صادرة - ${beneficiaryName.trim()}`;
        await scheduleDueDateNotification(notifTxnId, notifLabel, dueDate);
      } else {
        await cancelDueDateNotification(notifTxnId);
      }
    }

    setLoading(false);

    if (!isEditing) {
      const commAmount2 = parseAmountInput(commissionAmount);
      const rows: ReceiptData["rows"] = [
        { label: "طريقة الدفع", value: isCash ? "نقدي" : "آجل" },
      ];
      if (senderName.trim()) rows.push({ label: "المرسل", value: senderName.trim() });
      if (beneficiaryName.trim()) rows.push({ label: "المستفيد", value: beneficiaryName.trim() });
      if (receivingCity.trim()) rows.push({ label: "مدينة الاستلام", value: receivingCity.trim() });
      if (isCash && creditAccount) rows.push({ label: "الحساب", value: creditAccount.name });
      else if (!isCash && debitAccount) rows.push({ label: "حساب المدين", value: debitAccount.name });
      if (commissionType !== "none" && commAmount2 > 0) {
        rows.push({ label: "العمولة", value: formatCurrency(commAmount2, currency), highlight: true });
        rows.push({ label: "نوع العمولة", value: commissionType === "earned" ? "محصلة" : "علينا" });
      }
      if (notes.trim()) rows.push({ label: "ملاحظات", value: notes.trim() });

      setReceiptData({
        title: isIncoming ? "حوالة واردة" : "حوالة صادرة",
        transactionId: savedTransaction?.id ?? generateId(),
        amount: amountValue,
        currency,
        date: transactionDate.toISOString(),
        rows,
        transaction: savedTransaction ?? undefined,
      });
    } else {
      navigation.goBack();
    }
  };

  const renderAccountModal = (
    visible: boolean,
    onClose: () => void,
    onSelect: (account: Account) => void,
    selectedAccount: Account | null,
    title: string,
    accountsList: Account[],
    excludeAccountId?: string
  ) => {
    const filteredList = accountsList
      .filter((a) => a.id !== excludeAccountId)
      .filter((a) => !accountSearch || a.name.includes(accountSearch));
    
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
      <View style={styles.typeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("transfer");
          }}
          style={[
            styles.typeButton,
            { backgroundColor: isIncoming ? theme.success : theme.backgroundSecondary },
          ]}
        >
          <Feather name="arrow-down-left" size={16} color={isIncoming ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="small" style={{ color: isIncoming ? "#FFFFFF" : theme.textSecondary, fontWeight: "700" }}>
            واردة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("outgoing_transfer");
          }}
          style={[
            styles.typeButton,
            { backgroundColor: !isIncoming ? theme.error : theme.backgroundSecondary },
          ]}
        >
          <Feather name="arrow-up-right" size={16} color={!isIncoming ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="small" style={{ color: !isIncoming ? "#FFFFFF" : theme.textSecondary, fontWeight: "700" }}>
            صادرة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.replace("NewNetworkTransfer");
          }}
          style={[styles.typeButton, { backgroundColor: theme.primary + "20" }]}
        >
          <Feather name="wifi" size={16} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>
            شبكة
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.modeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("cash");
            setDebitAccount(null);
          }}
          style={[
            styles.modeButton,
            { backgroundColor: isCash ? theme.primary : theme.backgroundSecondary },
          ]}
        >
          <Feather name="dollar-sign" size={20} color={isCash ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: isCash ? "#FFFFFF" : theme.textSecondary }}>
            نقدي
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("deferred");
            setSenderName("");
          }}
          style={[
            styles.modeButton,
            { backgroundColor: !isCash ? theme.warning : theme.backgroundSecondary },
          ]}
        >
          <Feather name="clock" size={20} color={!isCash ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: !isCash ? "#FFFFFF" : theme.textSecondary }}>
            آجل
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          التاريخ
        </ThemedText>
        <DatePickerField value={transactionDate} onChange={setTransactionDate} label="التاريخ" />
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          المبلغ
        </ThemedText>
        <View style={[styles.amountInput, { backgroundColor: "#F8FAFA" }]}>
          <TextInput
            style={styles.amountText}
            placeholder="0.00"
            placeholderTextColor="rgba(0,0,0,0.35)"
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={(t) => setAmount(formatAmountInput(t))}
            textAlign="right"
          />
        </View>
      </View>

      <CurrencyPicker value={currency} onChange={setCurrency} label="العملة" />

      {isCash ? (
        <>
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              اسم المرسل *
            </ThemedText>
            <TextInput
              style={[styles.textInput]}
              placeholder="أدخل اسم المرسل"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={senderName}
              onChangeText={setSenderName}
              textAlign="right"
            />
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              اسم المستفيد *
            </ThemedText>
            <TextInput
              style={[styles.textInput]}
              placeholder="أدخل اسم المستفيد"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={beneficiaryName}
              onChangeText={setBeneficiaryName}
              textAlign="right"
            />
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              مدينة الاستلام *
            </ThemedText>
            {cities.length > 0 ? (
              <Pressable
                onPress={() => setCityModalVisible(true)}
                style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: theme.primary }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={20} color={theme.primary} />
                  {receivingCity ? (
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{receivingCity}</ThemedText>
                  ) : (
                    <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر مدينة الاستلام...</ThemedText>
                  )}
                </View>
                <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
              </Pressable>
            ) : (
              <TextInput
                style={[styles.textInput]}
                placeholder="أدخل مدينة الاستلام"
                placeholderTextColor="rgba(0,0,0,0.35)"
                value={receivingCity}
                onChangeText={setReceivingCity}
                textAlign="right"
              />
            )}
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              الحساب الدائن *
            </ThemedText>
            <Pressable
              onPress={() => setCreditModalVisible(true)}
              style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
            >
              <View style={styles.accountSelectorContent}>
                <Feather name="arrow-down-left" size={20} color={theme.success} />
                {creditAccount ? (
                  <View>
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{creditAccount.name}</ThemedText>
                    <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(creditAccount.type)}</ThemedText>
                  </View>
                ) : (
                  <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب الدائن...</ThemedText>
                )}
              </View>
              <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
            </Pressable>
          </View>
        </>
      ) : (
        <>
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              الحساب المدين (المرسل) *
            </ThemedText>
            <Pressable
              onPress={() => setDebitModalVisible(true)}
              style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
            >
              <View style={styles.accountSelectorContent}>
                <Feather name="arrow-up-right" size={20} color={theme.error} />
                {debitAccount ? (
                  <View>
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{debitAccount.name}</ThemedText>
                    <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(debitAccount.type)}</ThemedText>
                  </View>
                ) : (
                  <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب المدين...</ThemedText>
                )}
              </View>
              <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
            </Pressable>
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              اسم المستفيد *
            </ThemedText>
            <TextInput
              style={[styles.textInput]}
              placeholder="أدخل اسم المستفيد"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={beneficiaryName}
              onChangeText={setBeneficiaryName}
              textAlign="right"
            />
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              الحساب الدائن (مسؤول التسليم) *
            </ThemedText>
            <Pressable
              onPress={() => setCreditModalVisible(true)}
              style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
            >
              <View style={styles.accountSelectorContent}>
                <Feather name="arrow-down-left" size={20} color={theme.success} />
                {creditAccount ? (
                  <View>
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{creditAccount.name}</ThemedText>
                    <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(creditAccount.type)}</ThemedText>
                  </View>
                ) : (
                  <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب الدائن...</ThemedText>
                )}
              </View>
              <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
            </Pressable>
          </View>

          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              مدينة الاستلام *
            </ThemedText>
            {cities.length > 0 ? (
              <Pressable
                onPress={() => setCityModalVisible(true)}
                style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: theme.primary }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={20} color={theme.primary} />
                  {receivingCity ? (
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{receivingCity}</ThemedText>
                  ) : (
                    <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر مدينة الاستلام...</ThemedText>
                  )}
                </View>
                <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
              </Pressable>
            ) : (
              <TextInput
                style={[styles.textInput]}
                placeholder="أدخل مدينة الاستلام"
                placeholderTextColor="rgba(0,0,0,0.35)"
                value={receivingCity}
                onChangeText={setReceivingCity}
                textAlign="right"
              />
            )}
          </View>
        </>
      )}

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          العمولة
        </ThemedText>
        <View style={styles.commissionTypeRow}>
          {COMMISSION_TYPES.map((ct) => (
            <Pressable
              key={ct.code}
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setCommissionType(ct.code as CommissionType);
              }}
              style={[
                styles.commissionTypeButton,
                {
                  backgroundColor: commissionType === ct.code
                    ? (ct.code === "earned" ? theme.success : ct.code === "paid" ? theme.error : theme.primary)
                    : theme.backgroundSecondary,
                },
              ]}
            >
              <ThemedText
                type="small"
                style={{ color: commissionType === ct.code ? "#FFFFFF" : theme.textSecondary }}
              >
                {ct.name}
              </ThemedText>
            </Pressable>
          ))}
        </View>
      </View>

      {commissionType !== "none" ? (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
            مبلغ العمولة
          </ThemedText>
          <TextInput
            style={[styles.textInput]}
            placeholder="0.00"
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={commissionAmount}
            onChangeText={(t) => setCommissionAmount(formatAmountInput(t))}
            keyboardType="decimal-pad"
            textAlign="right"
          />
        </View>
      ) : null}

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

      <View style={[styles.dueDateSection, { backgroundColor: theme.warning + "12", borderColor: theme.warning + "40" }]}>
        <View style={styles.dueDateHeader}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
            <Feather name="bell" size={18} color={theme.warning} />
            <ThemedText type="body" style={{ color: theme.warning, fontWeight: "600" }}>تنبيه تاريخ الاستحقاق</ThemedText>
          </View>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              if (dueDate) {
                setDueDate(null);
                setShowDueDatePicker(false);
              } else {
                setDueDate(new Date());
                setShowDueDatePicker(true);
              }
            }}
            style={[styles.dueDateToggle, { backgroundColor: dueDate ? theme.warning : theme.backgroundSecondary }]}
          >
            <ThemedText type="small" style={{ color: dueDate ? "#FFF" : theme.textSecondary }}>{dueDate ? "مفعّل" : "تفعيل"}</ThemedText>
          </Pressable>
        </View>
        {dueDate ? (
          <DatePickerField value={dueDate} onChange={setDueDate} label="تاريخ الاستحقاق" showTime />
        ) : null}
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : isIncoming ? "تسجيل الحوالة الواردة" : "تسجيل الحوالة الصادرة"}
      </Button>

      {renderAccountModal(debitModalVisible, () => setDebitModalVisible(false), setDebitAccount, debitAccount, "اختر الحساب المدين", accounts, creditAccount?.id)}
      {renderAccountModal(creditModalVisible, () => setCreditModalVisible(false), setCreditAccount, creditAccount, "اختر الحساب الدائن", accounts, debitAccount?.id)}

      <Modal visible={cityModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCityModalVisible(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر مدينة الاستلام</ThemedText>
            <Pressable onPress={() => setCityModalVisible(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={cities}
            keyExtractor={(item) => item}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد مدن - أضف مدن من الإعدادات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setReceivingCity(item);
                  setCityModalVisible(false);
                }}
                style={[styles.accountItem, { backgroundColor: receivingCity === item ? theme.primary + "15" : theme.backgroundDefault, borderColor: receivingCity === item ? theme.primary : theme.border }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={18} color={receivingCity === item ? theme.primary : theme.textSecondary} />
                  <ThemedText type="body">{item}</ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>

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
  typeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  typeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  modeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  modeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg },
  amountSection: { marginBottom: Spacing.xs },
  label: { marginBottom: 2 },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: "#F8FAFA" },
  amountText: { fontSize: 26, fontWeight: "700", color: "#1A1A1A" },
  inputSection: { marginBottom: Spacing.xs },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40, color: "#1A1A1A", backgroundColor: "#F8FAFA" },
  notesInput: { minHeight: 80, height: undefined },
  dueDateSection: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.md },
  dueDateHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm },
  dueDateToggle: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.md },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3" },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center" },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
});
