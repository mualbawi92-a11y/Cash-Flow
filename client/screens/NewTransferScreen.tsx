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
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName, formatCurrency } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, createCommissionFromTransaction, updateAccountBalance, updateTransaction, reverseCommission } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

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
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("deferred");
  const [amount, setAmount] = useState(editTransaction?.amount?.toString() || "");
  const [currency, setCurrency] = useState(editTransaction?.currency || "USD");
  const [debitAccount, setDebitAccount] = useState<Account | null>(null);
  const [creditAccount, setCreditAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissionType, setCommissionType] = useState<CommissionType>(editTransaction?.commissionType || "none");
  const [commissionAmount, setCommissionAmount] = useState(editTransaction?.commissionAmount?.toString() || "");
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [loading, setLoading] = useState(false);
  const [debitModalVisible, setDebitModalVisible] = useState(false);
  const [creditModalVisible, setCreditModalVisible] = useState(false);

  const isIncoming = type === "transfer";
  const isEditing = !!editTransaction;

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      const debit = accounts.find((a) => a.id === editTransaction.accountId);
      const credit = accounts.find((a) => a.id === editTransaction.toAccountId);
      if (debit) setDebitAccount(debit);
      if (credit) setCreditAccount(credit);
    }
  }, [editTransaction, accounts]);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts.filter((a) => a.type !== "system"));
  };

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!debitAccount) {
      Alert.alert("خطأ", "الرجاء اختيار الحساب المدين");
      return;
    }

    if (!creditAccount) {
      Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن");
      return;
    }

    if (debitAccount.id === creditAccount.id) {
      Alert.alert("خطأ", "لا يمكن اختيار نفس الحساب للمدين والدائن");
      return;
    }

    if (commissionType !== "none" && (!commissionAmount || parseFloat(commissionAmount) <= 0)) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ العمولة");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const amountValue = parseFloat(amount);
    const commAmount = parseFloat(commissionAmount) || 0;

    if (isEditing && editTransaction) {
      await updateAccountBalance(editTransaction.accountId!, editTransaction.amount);
      await updateAccountBalance(editTransaction.toAccountId!, -editTransaction.amount);
      await reverseCommission(editTransaction.id);

      await updateTransaction(editTransaction.id, {
        type,
        amount: amountValue,
        currency,
        accountId: debitAccount.id,
        accountName: debitAccount.name,
        toAccountId: creditAccount.id,
        toAccountName: creditAccount.name,
        commissionType: commissionType !== "none" ? commissionType : undefined,
        commissionAmount: commissionType !== "none" ? commAmount : undefined,
        notes: notes.trim() || undefined,
      });

      await updateAccountBalance(debitAccount.id, -amountValue);
      await updateAccountBalance(creditAccount.id, amountValue);

      if (commissionType !== "none" && commAmount > 0) {
        const commType = commissionType === "earned" ? "earned" : "paid";
        const description = isIncoming
          ? `عمولة حوالة واردة - ${debitAccount.name} → ${creditAccount.name}`
          : `عمولة حوالة صادرة - ${debitAccount.name} → ${creditAccount.name}`;

        await createCommissionFromTransaction(
          editTransaction.id,
          commType,
          commAmount,
          currency,
          description,
          debitAccount.id,
          debitAccount.name
        );
      }
    } else {
      const transactionId = generateId();

      const transaction: Transaction = {
        id: transactionId,
        type,
        amount: amountValue,
        currency,
        accountId: debitAccount.id,
        accountName: debitAccount.name,
        toAccountId: creditAccount.id,
        toAccountName: creditAccount.name,
        commissionType: commissionType !== "none" ? commissionType : undefined,
        commissionAmount: commissionType !== "none" ? commAmount : undefined,
        notes: notes.trim() || undefined,
        status: "completed",
        createdAt: new Date().toISOString(),
      };

      await saveTransaction(transaction);

      await updateAccountBalance(debitAccount.id, -amountValue);
      await updateAccountBalance(creditAccount.id, amountValue);

      if (commissionType !== "none" && commAmount > 0) {
        const commType = commissionType === "earned" ? "earned" : "paid";
        const description = isIncoming
          ? `عمولة حوالة واردة - ${debitAccount.name} → ${creditAccount.name}`
          : `عمولة حوالة صادرة - ${debitAccount.name} → ${creditAccount.name}`;

        await createCommissionFromTransaction(
          transactionId,
          commType,
          commAmount,
          currency,
          description,
          debitAccount.id,
          debitAccount.name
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
    title: string,
    excludeAccountId?: string
  ) => (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
        <View style={styles.modalHeader}>
          <ThemedText type="h3">{title}</ThemedText>
          <Pressable onPress={onClose}>
            <Feather name="x" size={24} color={theme.text} />
          </Pressable>
        </View>
        <FlatList
          data={accounts.filter((a) => a.id !== excludeAccountId)}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
          ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                onSelect(item);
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

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl,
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
          <Feather name="arrow-down-left" size={20} color={isIncoming ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: isIncoming ? "#FFFFFF" : theme.textSecondary }}>
            حوالة واردة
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
          <Feather name="arrow-up-right" size={20} color={!isIncoming ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: !isIncoming ? "#FFFFFF" : theme.textSecondary }}>
            حوالة صادرة
          </ThemedText>
        </Pressable>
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
            onChangeText={setAmount}
            textAlign="right"
          />
        </View>
      </View>

      <CurrencyPicker value={currency} onChange={setCurrency} label="العملة" />

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الحساب المدين (من) *
        </ThemedText>
        <Pressable
          onPress={() => setDebitModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: theme.error + "10", borderColor: theme.error }]}
        >
          <View style={styles.accountSelectorContent}>
            <Feather name="arrow-up-right" size={20} color={theme.error} />
            {debitAccount ? (
              <View>
                <ThemedText type="body">{debitAccount.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(debitAccount.type)}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الحساب المدين...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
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
          الحساب الدائن (إلى) *
        </ThemedText>
        <Pressable
          onPress={() => setCreditModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: theme.success + "10", borderColor: theme.success }]}
        >
          <View style={styles.accountSelectorContent}>
            <Feather name="arrow-down-left" size={20} color={theme.success} />
            {creditAccount ? (
              <View>
                <ThemedText type="body">{creditAccount.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(creditAccount.type)}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الحساب الدائن...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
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
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
            مبلغ العمولة
          </ThemedText>
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
            placeholder="0.00"
            placeholderTextColor={theme.textSecondary}
            value={commissionAmount}
            onChangeText={setCommissionAmount}
            keyboardType="decimal-pad"
            textAlign="right"
          />
        </View>
      ) : null}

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
        {loading ? "جاري الحفظ..." : isEditing ? "حفظ التعديلات" : isIncoming ? "تسجيل الحوالة الواردة" : "تسجيل الحوالة الصادرة"}
      </Button>

      {renderAccountModal(debitModalVisible, () => setDebitModalVisible(false), setDebitAccount, debitAccount, "اختر الحساب المدين", creditAccount?.id)}
      {renderAccountModal(creditModalVisible, () => setCreditModalVisible(false), setCreditAccount, creditAccount, "اختر الحساب الدائن", debitAccount?.id)}
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  typeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.xl },
  typeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  amountSection: { marginBottom: Spacing.lg },
  label: { marginBottom: Spacing.sm },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg },
  amountText: { fontSize: 32, fontWeight: "700" },
  inputSection: { marginBottom: Spacing.lg },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, fontSize: 16 },
  notesInput: { minHeight: 100 },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md },
  arrowContainer: { alignItems: "center", marginVertical: Spacing.sm },
  arrowLine: { width: 2, height: 16 },
  arrowIcon: { padding: Spacing.sm, borderRadius: BorderRadius.full },
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center" },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
});
