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
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, createCommissionFromTransaction, updateTransaction, reverseCommission, updateAccountCurrencyBalance, getSystemAccount, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import TransactionReceipt, { ReceiptData } from "@/components/TransactionReceipt";
import { formatCurrency } from "@/types/transaction";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "NewBankDeposit">;
type PaymentMode = "cash" | "deferred";

export default function NewBankDepositScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;

  const [paymentMode, setPaymentMode] = useState<PaymentMode>(editTransaction?.senderName ? "cash" : (editTransaction?.accountId ? "deferred" : "cash"));
  const [amount, setAmount] = useState(editTransaction?.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
  const [currency, setCurrency] = useState(editTransaction?.currency || "USD");
  const [senderName, setSenderName] = useState(editTransaction?.senderName || "");
  const [beneficiaryName, setBeneficiaryName] = useState(editTransaction?.beneficiaryName || "");
  const [bankAccount, setBankAccount] = useState<Account | null>(null);
  const [fromAccount, setFromAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [bankAccounts, setBankAccounts] = useState<Account[]>([]);
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [commissionType, setCommissionType] = useState<CommissionType>(editTransaction?.commissionType || "none");
  const [commissionAmount, setCommissionAmount] = useState(editTransaction?.commissionAmount ? formatAmountInput(editTransaction.commissionAmount.toString()) : "");
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [dueDate, setDueDate] = useState<Date | null>(editTransaction?.dueDate ? new Date(editTransaction.dueDate) : null);
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [loading, setLoading] = useState(false);
  const [bankModalVisible, setBankModalVisible] = useState(false);
  const [fromAccountModalVisible, setFromAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();
  const isEditing = !!editTransaction;
  const isCash = paymentMode === "cash";

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      const bank = accounts.find((a) => a.id === editTransaction.toAccountId);
      const from = accounts.find((a) => a.id === editTransaction.accountId);
      if (bank) setBankAccount(bank);
      if (from) setFromAccount(from);
      setTransactionDate(new Date(editTransaction.createdAt));
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));
    setBankAccounts(accts.filter((a) => a.type === "bank"));
    setCashAccounts(accts.filter((a) => a.type === "cash"));
  };

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!bankAccount) {
      Alert.alert("خطأ", "الرجاء اختيار البنك");
      return;
    }

    if (isCash) {
      if (!senderName.trim()) {
        Alert.alert("خطأ", "الرجاء إدخال اسم المرسل");
        return;
      }
    } else {
      if (!fromAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب المدين");
        return;
      }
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
      await updateAccountCurrencyBalance(editTransaction.toAccountId!, oldCurrency, -editTransaction.amount);
      if (editTransaction.accountId) {
        await updateAccountCurrencyBalance(editTransaction.accountId, oldCurrency, editTransaction.amount);
      }
      const oldIsCash = editTransaction.senderName && !editTransaction.accountId;
      if (oldIsCash) {
        const oldCashBox = await getSystemAccount("cash_box");
        if (oldCashBox) {
          await updateAccountCurrencyBalance(oldCashBox.id, oldCurrency, editTransaction.amount);
        }
      }
      await reverseCommission(editTransaction.id);

      if (isCash) {
        await updateTransaction(editTransaction.id, {
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          bankName: bankAccount.name,
          accountId: undefined,
          accountName: undefined,
          toAccountId: bankAccount.id,
          toAccountName: bankAccount.name,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });

        // البنك دائن (له)، الصندوق مدين (عليه)
        await updateAccountCurrencyBalance(bankAccount.id, currency, amountValue);
        
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
        }

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const sysCashBox = await getSystemAccount("cash_box");
          const description = `عمولة إيداع بنكي نقدي - ${senderName} → ${bankAccount.name}`;

          await createCommissionFromTransaction(
            editTransaction.id,
            commType,
            commAmount,
            currency,
            description,
            sysCashBox?.id || "sys_cash_box",
            sysCashBox?.name || "الصندوق",
            transactionDate.toISOString()
          );
        }
      } else {
        await updateTransaction(editTransaction.id, {
          amount: amountValue,
          currency,
          senderName: undefined,
          bankName: bankAccount.name,
          accountId: fromAccount!.id,
          accountName: fromAccount!.name,
          toAccountId: bankAccount.id,
          toAccountName: bankAccount.name,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });

        await updateAccountCurrencyBalance(bankAccount.id, currency, amountValue);
        await updateAccountCurrencyBalance(fromAccount!.id, currency, -amountValue);

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = `عمولة إيداع بنكي آجل - ${fromAccount!.name} → ${bankAccount.name}`;

          await createCommissionFromTransaction(
            editTransaction.id,
            commType,
            commAmount,
            currency,
            description,
            fromAccount!.id,
            fromAccount!.name,
            transactionDate.toISOString()
          );
        }
      }
    } else {
      const transactionId = generateId();

      if (isCash) {
        const transaction: Transaction = {
          id: transactionId,
          type: "bank_deposit",
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim() || undefined,
          bankName: bankAccount.name,
          toAccountId: bankAccount.id,
          toAccountName: bankAccount.name,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;

        await saveTransaction(transaction);
        // البنك دائن (له)، الصندوق مدين (عليه)
        await updateAccountCurrencyBalance(bankAccount.id, currency, amountValue);
        
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
        }

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const sysCashBox = await getSystemAccount("cash_box");
          const description = `عمولة إيداع بنكي نقدي - ${senderName} → ${bankAccount.name}`;

          await createCommissionFromTransaction(
            transactionId,
            commType,
            commAmount,
            currency,
            description,
            sysCashBox?.id || "sys_cash_box",
            sysCashBox?.name || "الصندوق",
            transactionDate.toISOString()
          );
        }
      } else {
        const transaction: Transaction = {
          id: transactionId,
          type: "bank_deposit",
          amount: amountValue,
          currency,
          beneficiaryName: beneficiaryName.trim() || undefined,
          bankName: bankAccount.name,
          accountId: fromAccount!.id,
          accountName: fromAccount!.name,
          toAccountId: bankAccount.id,
          toAccountName: bankAccount.name,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;

        await saveTransaction(transaction);
        await updateAccountCurrencyBalance(bankAccount.id, currency, amountValue);
        await updateAccountCurrencyBalance(fromAccount!.id, currency, -amountValue);

        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = `عمولة إيداع بنكي آجل - ${fromAccount!.name} → ${bankAccount.name}`;

          await createCommissionFromTransaction(
            transactionId,
            commType,
            commAmount,
            currency,
            description,
            fromAccount!.id,
            fromAccount!.name,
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
        const notifLabel = isCash
          ? `إيداع بنكي - ${senderName.trim()}`
          : `إيداع بنكي - ${bankAccount?.name ?? ""}`;
        await scheduleDueDateNotification(notifTxnId, notifLabel, dueDate);
      } else {
        await cancelDueDateNotification(notifTxnId);
      }
    }

    setLoading(false);

    if (!isEditing) {
      const commAmt2 = parseAmountInput(commissionAmount);
      const rows: ReceiptData["rows"] = [
        { label: "طريقة الدفع", value: isCash ? "نقدي" : "آجل" },
      ];
      if (bankAccount) rows.push({ label: "البنك", value: bankAccount.name });
      if (senderName.trim()) rows.push({ label: "المرسل", value: senderName.trim() });
      if (beneficiaryName.trim()) rows.push({ label: "المستفيد", value: beneficiaryName.trim() });
      if (!isCash && fromAccount) rows.push({ label: "حساب المصدر", value: fromAccount.name });
      if (commissionType !== "none" && commAmt2 > 0) {
        rows.push({ label: "العمولة", value: formatCurrency(commAmt2, currency), highlight: true });
        rows.push({ label: "نوع العمولة", value: commissionType === "earned" ? "محصلة" : "علينا" });
      }
      if (notes.trim()) rows.push({ label: "ملاحظات", value: notes.trim() });

      setReceiptData({
        title: "إيداع بنكي",
        transactionId: savedTransaction?.id ?? generateId(),
        amount: parseAmountInput(amount),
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
    accountsList: Account[]
  ) => {
    const filteredList = accountsList.filter((a) => !accountSearch || a.name.includes(accountSearch));
    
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
                <View>
                  <ThemedText type="h4">{item.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(item.type)}</ThemedText>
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
        <Feather name="credit-card" size={24} color={theme.primary} />
        <ThemedText type="h4" style={{ color: theme.primary }}>{isEditing ? "تعديل الإيداع" : "إيداع بنكي جديد"}</ThemedText>
      </View>

      <View style={styles.modeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("cash");
            setFromAccount(null);
          }}
          style={[
            styles.modeButton,
            { backgroundColor: isCash ? theme.success : theme.backgroundSecondary },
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
              اسم المستفيد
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
        </>
      ) : (
        <>
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
              من حساب (مدين) *
            </ThemedText>
            <Pressable
              onPress={() => setFromAccountModalVisible(true)}
              style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
            >
              <View style={styles.accountSelectorContent}>
                <Feather name="arrow-up-right" size={20} color={theme.error} />
                {fromAccount ? (
                  <View>
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{fromAccount.name}</ThemedText>
                    <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(fromAccount.type)}</ThemedText>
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
              اسم المستفيد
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
        </>
      )}

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>
          إلى بنك (دائن) *
        </ThemedText>
        <Pressable
          onPress={() => setBankModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
        >
          <View style={styles.accountSelectorContent}>
            <Feather name="arrow-down-left" size={20} color={theme.success} />
            {bankAccount ? (
              <View>
                <ThemedText type="body" style={{ color: "#1A1A1A" }}>{bankAccount.name}</ThemedText>
                <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(bankAccount.type)}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر البنك...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
        </Pressable>
      </View>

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
              setDueDate(dueDate ? null : new Date());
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
        {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : "تسجيل الإيداع"}
      </Button>

      {renderAccountModal(bankModalVisible, () => setBankModalVisible(false), setBankAccount, bankAccount, "اختر البنك", bankAccounts)}
      {renderAccountModal(fromAccountModalVisible, () => setFromAccountModalVisible(false), setFromAccount, fromAccount, "اختر الحساب المدين", accounts)}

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
  amountSection: { marginBottom: Spacing.xs },
  label: { marginBottom: 2 },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: "#F8FAFA" },
  amountText: { fontSize: 26, fontWeight: "700", color: "#1A1A1A" },
  inputSection: { marginBottom: Spacing.xs },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, fontSize: 16, color: "#1A1A1A", backgroundColor: "#F8FAFA" },
  notesInput: { minHeight: 80, borderRadius: BorderRadius.lg },
  dueDateSection: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.md },
  dueDateHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm },
  dueDateToggle: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.md },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3" },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, alignItems: "center" },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
});
