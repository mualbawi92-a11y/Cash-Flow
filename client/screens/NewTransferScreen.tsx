import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, createCommissionFromTransaction, updateAccountBalance } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function NewTransferScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [type, setType] = useState<"transfer" | "outgoing_transfer">("transfer");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [recipient, setRecipient] = useState("");
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissionType, setCommissionType] = useState<CommissionType>("none");
  const [commissionAmount, setCommissionAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);

  const isIncoming = type === "transfer";

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts);
  };

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!recipient.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم المستلم/المرسل");
      return;
    }

    if (commissionType !== "none" && (!commissionAmount || parseFloat(commissionAmount) <= 0)) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ العمولة");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const transactionId = generateId();
    const commAmount = parseFloat(commissionAmount) || 0;

    const transaction: Transaction = {
      id: transactionId,
      type,
      amount: parseFloat(amount),
      currency,
      recipient: recipient.trim(),
      accountId: selectedAccount?.id,
      accountName: selectedAccount?.name,
      commissionType: commissionType !== "none" ? commissionType : undefined,
      commissionAmount: commissionType !== "none" ? commAmount : undefined,
      notes: notes.trim() || undefined,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(transaction);

    if (selectedAccount) {
      const balanceChange = isIncoming ? parseFloat(amount) : -parseFloat(amount);
      await updateAccountBalance(selectedAccount.id, balanceChange);
    }

    if (commissionType !== "none" && commAmount > 0) {
      const commType = commissionType === "earned" ? "earned" : "paid";
      const description = isIncoming
        ? `عمولة حوالة واردة - ${recipient}`
        : `عمولة حوالة صادرة - ${recipient}`;

      await createCommissionFromTransaction(
        transactionId,
        commType,
        commAmount,
        currency,
        description,
        selectedAccount?.id,
        selectedAccount?.name
      );
    }

    setLoading(false);
    navigation.goBack();
  };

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
          {isIncoming ? "اسم المرسل" : "اسم المستلم"}
        </ThemedText>
        <TextInput
          style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
          placeholder={isIncoming ? "من أرسل الحوالة" : "إلى من ترسل"}
          placeholderTextColor={theme.textSecondary}
          value={recipient}
          onChangeText={setRecipient}
          textAlign="right"
        />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الحساب (اختياري)
        </ThemedText>
        <Pressable
          onPress={() => setAccountModalVisible(true)}
          style={[styles.accountSelector, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
        >
          {selectedAccount ? (
            <View>
              <ThemedText type="body">{selectedAccount.name}</ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(selectedAccount.type)}</ThemedText>
            </View>
          ) : (
            <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر حساب...</ThemedText>
          )}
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
        {loading ? "جاري الإنشاء..." : isIncoming ? "تسجيل الحوالة الواردة" : "تسجيل الحوالة الصادرة"}
      </Button>

      <Modal visible={accountModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setAccountModalVisible(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر حساب</ThemedText>
            <Pressable onPress={() => setAccountModalVisible(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={accounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedAccount(item);
                  setAccountModalVisible(false);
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
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center" },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
});
