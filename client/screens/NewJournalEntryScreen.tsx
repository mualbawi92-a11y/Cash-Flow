import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { Transaction, Account, getAccountTypeName, formatCurrency } from "@/types/transaction";
import { saveTransaction, getAccounts, generateId, updateAccountCurrencyBalance } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function NewJournalEntryScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const { showModal, checkAndIncrement, subscribe, closeModal } = useSubscription();

  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [fromAccount, setFromAccount] = useState<Account | null>(null);
  const [toAccount, setToAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [fromAccountModalVisible, setFromAccountModalVisible] = useState(false);
  const [toAccountModalVisible, setToAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts);
  };

  const handleSubmit = async () => {
    const canProceed = await checkAndIncrement();
    if (!canProceed) return;

    if (!amount || parseFloat(amount) <= 0) {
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

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const transaction: Transaction = {
      id: generateId(),
      type: "journal_entry",
      amount: parseFloat(amount),
      currency,
      accountId: fromAccount.id,
      accountName: fromAccount.name,
      toAccountId: toAccount.id,
      toAccountName: toAccount.name,
      notes: notes.trim() || undefined,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(transaction);

    await updateAccountCurrencyBalance(fromAccount.id, currency, -parseFloat(amount));
    await updateAccountCurrencyBalance(toAccount.id, currency, parseFloat(amount));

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
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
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
      <SubscriptionModal
        visible={showModal}
        onClose={closeModal}
        onSubscribe={subscribe}
      />
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerCard: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.xl },
  amountSection: { marginBottom: Spacing.lg },
  label: { marginBottom: Spacing.sm },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg },
  amountText: { fontSize: 32, fontWeight: "700" },
  inputSection: { marginBottom: Spacing.lg },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, fontSize: 16 },
  notesInput: { minHeight: 100 },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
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
});
