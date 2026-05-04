import React, { useState, useCallback } from "react";
import {
  View,
  FlatList,
  Pressable,
  TextInput,
  Modal,
  ScrollView,
  Switch,
  Alert,
  StyleSheet,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { GradientBackground } from "@/components/GradientBackground";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { useTheme } from "@/hooks/useTheme";
import { useHeaderHeight } from "@react-navigation/elements";
import {
  getAccounts,
  updateAccount,
  getAccountCurrenciesWithTransactions,
  getSettings,
  deleteAccount,
  getTransactionsForAccount,
} from "@/lib/storage";
import { Account, CURRENCIES, ACCOUNT_TYPES } from "@/types/transaction";
import { Spacing, BorderRadius } from "@/constants/theme";

function getAccountTypeName(type: string): string {
  switch (type) {
    case "client": return "عميل";
    case "supplier": return "مورد";
    case "bank": return "بنك";
    case "cash": return "صندوق";
    case "expense": return "مصاريف";
    case "revenue": return "إيرادات";
    default: return type;
  }
}

const TYPE_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  client: "user",
  supplier: "truck",
  bank: "credit-card",
  cash: "dollar-sign",
  expense: "trending-down",
  revenue: "trending-up",
};

export default function AccountManagementScreen({ navigation }: any) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [search, setSearch] = useState("");
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [lockedCurrencies, setLockedCurrencies] = useState<string[]>([]);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["USD", "IQD"]);
  const [deleteConfirm, setDeleteConfirm] = useState<Account | null>(null);
  const [deleteError, setDeleteError] = useState<{ name: string; count: number } | null>(null);

  const loadAccounts = useCallback(async () => {
    const [acc, settings] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(acc.filter((a) => a.type !== "system"));
    setActiveCurrencies(settings.activeCurrencies);
  }, []);

  useFocusEffect(useCallback(() => { loadAccounts(); }, [loadAccounts]));

  const openEditAccount = async (account: Account) => {
    const locked = await getAccountCurrenciesWithTransactions(account.id);
    setLockedCurrencies(locked);
    setEditingAccount({ ...account, currencies: account.currencies || [account.currency] });
    setShowEditModal(true);
  };

  const toggleEditCurrency = (code: string) => {
    if (!editingAccount) return;
    if (lockedCurrencies.includes(code)) {
      Alert.alert("تنبيه", "لا يمكن إزالة هذه العملة لأنها مستخدمة في قيود سابقة");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const currencies = editingAccount.currencies || [editingAccount.currency];
    if (currencies.includes(code)) {
      if (currencies.length === 1) { Alert.alert("تنبيه", "يجب أن يبقى عملة واحدة على الأقل"); return; }
      const newCurrencies = currencies.filter((c) => c !== code);
      const newDefault = editingAccount.currency === code ? newCurrencies[0] : editingAccount.currency;
      setEditingAccount({ ...editingAccount, currencies: newCurrencies, currency: newDefault });
    } else {
      setEditingAccount({ ...editingAccount, currencies: [...currencies, code] });
    }
  };

  const saveEditedAccount = async () => {
    if (!editingAccount) return;
    if (!editingAccount.name.trim()) { Alert.alert("خطأ", "الرجاء إدخال اسم الحساب"); return; }
    await updateAccount(editingAccount.id, {
      name: editingAccount.name,
      type: editingAccount.type,
      address: editingAccount.address,
      phone: editingAccount.phone,
      currency: editingAccount.currency,
      currencies: editingAccount.currencies,
      isEssential: editingAccount.isEssential,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowEditModal(false);
    setEditingAccount(null);
    setLockedCurrencies([]);
    loadAccounts();
  };

  const toggleAccountLock = async (account: Account) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await updateAccount(account.id, { isLocked: !account.isLocked });
    loadAccounts();
  };

  const requestDeleteAccount = async (account: Account) => {
    const txns = await getTransactionsForAccount(account.id);
    if (txns.length > 0) {
      setDeleteError({ name: account.name, count: txns.length });
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setDeleteConfirm(account);
  };

  const confirmDeleteAccount = async () => {
    if (!deleteConfirm) return;
    await deleteAccount(deleteConfirm.id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setDeleteConfirm(null);
    loadAccounts();
  };

  const filtered = accounts.filter((a) =>
    a.name.toLowerCase().includes(search.toLowerCase())
  );

  const renderAccountItem = ({ item }: { item: Account }) => (
    <View
      style={[
        styles.accountCard,
        {
          backgroundColor: item.isLocked ? theme.backgroundSecondary : "#FFFFFF",
          borderColor: item.isLocked ? theme.warning : "rgba(0,0,0,0.08)",
        },
      ]}
    >
      <View style={styles.accountLeft}>
        <View style={[styles.accountIcon, { backgroundColor: item.isLocked ? theme.warning + "20" : theme.primary + "15" }]}>
          <Feather name={TYPE_ICONS[item.type] || "folder"} size={18} color={item.isLocked ? theme.warning : theme.primary} />
        </View>
        <View>
          <View style={styles.nameRow}>
            <ThemedText type="body" style={{ fontWeight: "600", color: "#1A1A1A" }}>{item.name}</ThemedText>
            {item.isEssential ? (
              <View style={[styles.badge, { backgroundColor: theme.primary + "20" }]}>
                <ThemedText type="small" style={{ color: theme.primary, fontSize: 10 }}>أساسي</ThemedText>
              </View>
            ) : null}
            {item.isLocked ? (
              <View style={[styles.badge, { backgroundColor: theme.warning + "20" }]}>
                <Feather name="lock" size={10} color={theme.warning} />
              </View>
            ) : null}
          </View>
          <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>
            {getAccountTypeName(item.type)} - {item.currency}
          </ThemedText>
        </View>
      </View>
      <View style={styles.accountActions}>
        <Pressable onPress={() => openEditAccount(item)} style={[styles.actionBtn, { backgroundColor: theme.primary + "15" }]}>
          <Feather name="edit-2" size={15} color={theme.primary} />
        </Pressable>
        <Pressable
          onPress={() => toggleAccountLock(item)}
          style={[styles.actionBtn, { backgroundColor: item.isLocked ? theme.success + "15" : theme.warning + "15" }]}
        >
          <Feather name={item.isLocked ? "unlock" : "lock"} size={15} color={item.isLocked ? theme.success : theme.warning} />
        </Pressable>
        <Pressable
          onPress={() => requestDeleteAccount(item)}
          style={[styles.actionBtn, { backgroundColor: theme.error + "15" }]}
        >
          <Feather name="trash-2" size={15} color={theme.error} />
        </Pressable>
      </View>
    </View>
  );

  return (
    <GradientBackground>
      <View style={{ flex: 1, backgroundColor: "#FFFFFF", marginTop: headerHeight }}>
        <View style={[styles.searchRow, { paddingTop: Spacing.sm, paddingHorizontal: Spacing.lg, backgroundColor: "#FFFFFF" }]}>
          <View style={[styles.searchBox, { backgroundColor: theme.backgroundSecondary, borderWidth: 1, borderColor: theme.border }]}>
            <Feather name="search" size={16} color={search ? theme.primary : theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث عن حساب..."
              placeholderTextColor={theme.textSecondary}
              value={search}
              onChangeText={setSearch}
              textAlign="right"
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8}>
                <Feather name="x-circle" size={16} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => navigation.navigate("NewAccount")}
            style={[styles.addBtn, { backgroundColor: theme.primary }]}
          >
            <Feather name="plus" size={22} color="#FFFFFF" />
          </Pressable>
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: Spacing.lg,
            paddingTop: Spacing.sm,
            paddingBottom: insets.bottom + Spacing.xl + 80,
            flexGrow: 1,
          }}
          renderItem={renderAccountItem}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Feather name="users" size={48} color={theme.textSecondary} />
              <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
                {search ? "لا توجد نتائج" : "لا توجد حسابات"}
              </ThemedText>
              {!search ? (
                <Button onPress={() => navigation.navigate("NewAccount")} style={{ marginTop: Spacing.lg }}>
                  إنشاء حساب جديد
                </Button>
              ) : null}
            </View>
          }
        />
      </View>

      <Modal visible={deleteError !== null} animationType="fade" transparent>
        <View style={styles.deleteOverlay}>
          <View style={[styles.deleteDialog, { backgroundColor: theme.backgroundDefault }]}>
            <View style={[styles.deleteIconCircle, { backgroundColor: theme.warning + "20" }]}>
              <Feather name="alert-triangle" size={28} color={theme.warning} />
            </View>
            <ThemedText type="h4" style={{ textAlign: "center", marginTop: Spacing.md }}>لا يمكن الحذف</ThemedText>
            <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
              {deleteError ? `الحساب "${deleteError.name}" يحتوي على ${deleteError.count} قيد. احذف القيود أولاً ثم أعد المحاولة.` : ""}
            </ThemedText>
            <Pressable
              onPress={() => setDeleteError(null)}
              style={[styles.deleteBtn, { backgroundColor: theme.primary, marginTop: Spacing.xl, width: "100%" }]}
            >
              <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "700" }}>حسناً</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={deleteConfirm !== null} animationType="fade" transparent>
        <View style={styles.deleteOverlay}>
          <View style={[styles.deleteDialog, { backgroundColor: theme.backgroundDefault }]}>
            <View style={[styles.deleteIconCircle, { backgroundColor: theme.error + "15" }]}>
              <Feather name="trash-2" size={28} color={theme.error} />
            </View>
            <ThemedText type="h4" style={{ textAlign: "center", marginTop: Spacing.md }}>حذف الحساب</ThemedText>
            <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
              هل أنت متأكد من حذف حساب "{deleteConfirm?.name}"؟ لا يمكن التراجع عن هذا الإجراء.
            </ThemedText>
            <View style={styles.deleteActions}>
              <Pressable
                onPress={() => setDeleteConfirm(null)}
                style={[styles.deleteBtn, { backgroundColor: theme.backgroundSecondary, flex: 1 }]}
              >
                <ThemedText type="body" style={{ fontWeight: "600" }}>إلغاء</ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmDeleteAccount}
                style={[styles.deleteBtn, { backgroundColor: theme.error, flex: 1 }]}
              >
                <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "700" }}>حذف</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showEditModal} animationType="slide" presentationStyle="formSheet">
        <View style={[styles.editModal, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.editHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">تعديل الحساب</ThemedText>
            <Pressable onPress={() => setShowEditModal(false)} style={[styles.closeBtn, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={22} color={theme.text} />
            </Pressable>
          </View>
          {editingAccount ? (
            <ScrollView contentContainerStyle={styles.editContent}>
              {[
                { label: "اسم الحساب", key: "name", placeholder: "اسم الحساب", keyboard: "default" },
                { label: "العنوان", key: "address", placeholder: "عنوان الحساب", keyboard: "default" },
                { label: "رقم الهاتف", key: "phone", placeholder: "رقم الهاتف", keyboard: "phone-pad" },
              ].map(({ label, key, placeholder, keyboard }) => (
                <View key={key} style={styles.inputGroup}>
                  <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>{label}</ThemedText>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: "#FFFFFF", color: "#1A1A1A" }]}
                    placeholder={placeholder}
                    placeholderTextColor="rgba(0,0,0,0.35)"
                    value={(editingAccount as any)[key] || ""}
                    onChangeText={(text) => setEditingAccount({ ...editingAccount, [key]: text })}
                    keyboardType={keyboard as any}
                    textAlign="right"
                  />
                </View>
              ))}
              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>نوع الحساب</ThemedText>
                <View style={styles.typeGrid}>
                  {ACCOUNT_TYPES.map((accountType) => {
                    const isSelected = editingAccount.type === accountType.code;
                    return (
                      <Pressable
                        key={accountType.code}
                        onPress={() => setEditingAccount({ ...editingAccount, type: accountType.code as Account["type"] })}
                        style={[
                          styles.typeBtn,
                          {
                            backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                            borderColor: isSelected ? theme.primary : theme.border,
                          },
                        ]}
                      >
                        <Feather
                          name={TYPE_ICONS[accountType.code] || "circle"}
                          size={16}
                          color={isSelected ? "#FFFFFF" : theme.textSecondary}
                        />
                        <ThemedText type="small" style={{ color: isSelected ? "#FFFFFF" : theme.text }}>
                          {accountType.name}
                        </ThemedText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>العملات</ThemedText>
                <View style={styles.currencyGrid}>
                  {activeCurrencies.map((code) => {
                    const curr = CURRENCIES.find((c) => c.code === code);
                    const isSelected = (editingAccount.currencies || [editingAccount.currency]).includes(code);
                    const isLocked = lockedCurrencies.includes(code);
                    return (
                      <Pressable
                        key={code}
                        onPress={() => toggleEditCurrency(code)}
                        style={[
                          styles.currencyChip,
                          {
                            backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                            borderColor: isLocked ? theme.warning : (isSelected ? theme.primary : theme.border),
                          },
                        ]}
                      >
                        <ThemedText type="small" style={{ color: isSelected ? "#FFFFFF" : theme.text }}>
                          {curr?.symbol} {code}
                        </ThemedText>
                        {isLocked ? (
                          <Feather name="lock" size={10} color={isSelected ? "#FFFFFF" : theme.warning} />
                        ) : isSelected ? (
                          <Feather name="check" size={10} color="#FFFFFF" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>
              <View style={[styles.inputGroup, { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }]}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>حساب أساسي</ThemedText>
                <Switch
                  value={editingAccount.isEssential || false}
                  onValueChange={(val) => setEditingAccount({ ...editingAccount, isEssential: val })}
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <Button onPress={saveEditedAccount} style={{ marginTop: Spacing.lg }}>حفظ التغييرات</Button>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  searchRow: { flexDirection: "row", gap: Spacing.sm, alignItems: "center", paddingBottom: Spacing.sm },
  searchBox: { flex: 1, flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg },
  searchInput: { flex: 1, fontSize: 15, color: "#1A1A1A" },
  addBtn: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  accountCard: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.xs },
  accountLeft: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, flex: 1 },
  accountIcon: { width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center" },
  nameRow: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, flexWrap: "wrap" },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 },
  accountActions: { flexDirection: "row", gap: Spacing.xs },
  actionBtn: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  empty: { alignItems: "center", paddingTop: 80 },
  editModal: { flex: 1 },
  editHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  closeBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  editContent: { padding: Spacing.lg, paddingBottom: 80 },
  inputGroup: { marginBottom: Spacing.md },
  inputLabel: { marginBottom: 4 },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, fontSize: 16, color: "#1A1A1A", backgroundColor: "#F8FAFA" },
  currencyGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  currencyChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.md, borderWidth: 1 },
  typeGrid: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  typeBtn: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1 },
  deleteOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  deleteDialog: { width: "100%", borderRadius: BorderRadius.xl, padding: Spacing.xl, alignItems: "center", shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 20, elevation: 10 },
  deleteIconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: "center", justifyContent: "center" },
  deleteActions: { flexDirection: "row", gap: Spacing.md, marginTop: Spacing.xl, width: "100%" },
  deleteBtn: { paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center" },
});
