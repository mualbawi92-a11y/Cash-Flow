import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable, Alert, Modal, ScrollView, Switch, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getCurrencySymbol, getTransactionTypeName, CURRENCIES } from "@/types/transaction";
import { getAccounts, getSettings, getTransactionsForAccount, getCommissionsForAccount, updateAccount, getAccountCurrenciesWithTransactions } from "@/lib/storage";
import { Button } from "@/components/Button";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface AccountCardProps {
  account: Account;
  onPress: () => void;
  onEdit: () => void;
  selectedCurrency: string;
  calculatedBalance: number;
}

function AccountCard({ account, onPress, onEdit, selectedCurrency, calculatedBalance }: AccountCardProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const getTypeIcon = () => {
    switch (account.type) {
      case "client": return "user";
      case "supplier": return "truck";
      case "bank": return "credit-card";
      case "cash": return "dollar-sign";
      case "system": return "settings";
      default: return "folder";
    }
  };

  const getTypeColor = () => {
    switch (account.type) {
      case "client": return theme.primary;
      case "supplier": return theme.warning;
      case "bank": return theme.success;
      case "cash": return "#9C27B0";
      case "system": return theme.textSecondary;
      default: return theme.textSecondary;
    }
  };

  return (
    <AnimatedPressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={() => { scale.value = withSpring(0.98); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      style={[
        styles.accountCard,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.accountIcon, { backgroundColor: getTypeColor() + "15" }]}>
        <Feather name={getTypeIcon()} size={20} color={getTypeColor()} />
      </View>

      <View style={styles.accountInfo}>
        <ThemedText type="h4">{account.name}</ThemedText>
        <View style={{ flexDirection: "row", gap: 4, alignItems: "center" }}>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {getAccountTypeName(account.type, account.systemType)}
          </ThemedText>
          {account.isEssential ? (
            <View style={{ backgroundColor: theme.warning + "15", paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4 }}>
              <ThemedText type="small" style={{ color: theme.warning, fontSize: 9 }}>أساسي</ThemedText>
            </View>
          ) : null}
        </View>
      </View>

      <View style={styles.accountBalance}>
        <ThemedText
          type="h4"
          style={{ color: calculatedBalance > 0 ? theme.success : calculatedBalance < 0 ? theme.error : theme.textSecondary }}
        >
          {Math.abs(calculatedBalance).toLocaleString("en-US")}
        </ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {calculatedBalance > 0 ? "له" : calculatedBalance < 0 ? "عليه" : ""}
        </ThemedText>
      </View>

      <Pressable
        onPress={(e) => { e.stopPropagation(); onEdit(); }}
        style={{ padding: 6 }}
        testID={`button-edit-${account.id}`}
      >
        <Feather name="edit-2" size={16} color={theme.primary} />
      </Pressable>
    </AnimatedPressable>
  );
}

export default function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [accountBalances, setAccountBalances] = useState<Record<string, Record<string, number>>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["USD"]);
  const [selectedCurrency, setSelectedCurrency] = useState<string>("USD");
  const [balanceFilter, setBalanceFilter] = useState<"all" | "creditor" | "debtor">("all");
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [lockedCurrencies, setLockedCurrencies] = useState<string[]>([]);
  const [appSettings, setAppSettings] = useState<any>(null);

  const calculateAccountBalances = async (accountId: string): Promise<Record<string, number>> => {
    const [txns, comms] = await Promise.all([
      getTransactionsForAccount(accountId),
      getCommissionsForAccount(accountId),
    ]);
    
    const balances: Record<string, number> = {};
    
    txns.filter(t => t.status !== "cancelled").forEach(t => {
      if (t.type === "currency_exchange") {
        const isSell = t.notes?.includes("بيع");
        const isBuy = t.notes?.includes("شراء");
        const isClientAccount = t.accountId === accountId;
        const isTradingAccount = t.toAccountId === accountId || accountId === "sys_currency_trading";
        const isCashExchange = t.notes?.includes("نقدي");
        const isCashBoxExchange = accountId === "sys_cash_box" && isCashExchange;
        
        if (isCashBoxExchange) {
          // الصندوق دائماً عكس التداول
          if (!balances[t.currency]) balances[t.currency] = 0;
          if (isSell) {
            // بيع: التداول مدين بالعملة → الصندوق دائن
            balances[t.currency] += t.amount;
          } else if (isBuy) {
            // شراء: التداول دائن بالعملة → الصندوق مدين
            balances[t.currency] -= t.amount;
          }
          if (t.toAmount && t.toCurrency) {
            if (!balances[t.toCurrency]) balances[t.toCurrency] = 0;
            if (isSell) {
              // بيع: التداول دائن بالدينار → الصندوق مدين
              balances[t.toCurrency] -= t.toAmount;
            } else if (isBuy) {
              // شراء: التداول مدين بالدينار → الصندوق دائن
              balances[t.toCurrency] += t.toAmount;
            }
          }
        } else if (isClientAccount) {
          if (!balances[t.currency]) balances[t.currency] = 0;
          if (isSell) {
            balances[t.currency] += t.amount;
          } else if (isBuy) {
            balances[t.currency] -= t.amount;
          }
          if (t.toAmount && t.toCurrency) {
            if (!balances[t.toCurrency]) balances[t.toCurrency] = 0;
            if (isSell) {
              balances[t.toCurrency] -= t.toAmount;
            } else if (isBuy) {
              balances[t.toCurrency] += t.toAmount;
            }
          }
        } else if (isTradingAccount) {
          if (!balances[t.currency]) balances[t.currency] = 0;
          if (isSell) {
            balances[t.currency] -= t.amount;
          } else if (isBuy) {
            balances[t.currency] += t.amount;
          }
          if (t.toAmount && t.toCurrency) {
            if (!balances[t.toCurrency]) balances[t.toCurrency] = 0;
            if (isSell) {
              balances[t.toCurrency] += t.toAmount;
            } else if (isBuy) {
              balances[t.toCurrency] -= t.toAmount;
            }
          }
        }
      } else if (t.type === "accounting_entry" && t.journalLines) {
        t.journalLines.forEach(line => {
          if (line.accountId === accountId) {
            const lineCurrency = t.currency || "USD";
            if (!balances[lineCurrency]) balances[lineCurrency] = 0;
            balances[lineCurrency] = balances[lineCurrency] + line.credit - line.debit;
          }
        });
      } else {
        const currency = t.currency || "USD";
        if (!balances[currency]) balances[currency] = 0;
        
        const isCashTx = t.senderName && !t.accountId;
        const isCashBoxAccount = accountId === "sys_cash_box";
        
        if (isCashTx && (t.type === "transfer" || t.type === "outgoing_transfer")) {
          if (isCashBoxAccount) {
            if (t.type === "transfer") {
              // واردة: ندفع من الصندوق → دائن (أقل سالب)
              balances[currency] += t.amount;
            } else {
              // صادرة: نستلم نقد → مدين (أكثر سالب)
              balances[currency] -= t.amount;
            }
          }
          if (t.toAccountId === accountId) {
            if (t.type === "transfer") {
              // واردة: المسؤول استلم ليسلم → مدين
              balances[currency] -= t.amount;
            } else {
              // صادرة: المسؤول عليه تسليم → دائن
              balances[currency] += t.amount;
            }
          }
        } else if (isCashTx && t.type === "bank_deposit") {
          // إيداع نقدي: البنك دائن (له)، الصندوق مدين (عليه)
          if (isCashBoxAccount) {
            balances[currency] -= t.amount;
          }
          if (t.toAccountId === accountId) {
            balances[currency] += t.amount;
          }
        } else if (t.type === "receipt") {
          if (t.accountId === accountId) balances[currency] += t.amount;
          else if (t.toAccountId === accountId) balances[currency] -= t.amount;
        } else if (t.type === "payment") {
          if (t.accountId === accountId) balances[currency] += t.amount;
          else if (t.toAccountId === accountId) balances[currency] -= t.amount;
        } else {
          if (t.accountId === accountId) balances[currency] -= t.amount;
          else if (t.toAccountId === accountId) balances[currency] += t.amount;
        }
      }
    });
    
    comms.filter(c => c.status === "completed").forEach(c => {
      const currency = c.currency || "USD";
      if (!balances[currency]) balances[currency] = 0;
      
      if (c.accountId === accountId) {
        if (c.type === "earned") balances[currency] -= c.amount;
        else balances[currency] += c.amount;
      } else if (c.commissionAccountId === accountId) {
        balances[currency] += c.amount;
      }
    });
    
    return balances;
  };

  const loadData = useCallback(async () => {
    const [accts, settings] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    const currencies = settings.activeCurrencies || ["USD"];
    setActiveCurrencies(currencies);
    if (!currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || "USD");
    }
    
    const allBalances: Record<string, Record<string, number>> = {};
    await Promise.all(accts.map(async (acc) => {
      allBalances[acc.id] = await calculateAccountBalances(acc.id);
    }));
    setAccountBalances(allBalances);
    
    setLoading(false);
  }, [selectedCurrency]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const filteredAccounts = accounts.filter((a) => {
    if (!a.name.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    if (balanceFilter !== "all") {
      const bal = accountBalances[a.id]?.[selectedCurrency] ?? 0;
      if (balanceFilter === "creditor" && bal <= 0) return false;
      if (balanceFilter === "debtor" && bal >= 0) return false;
    }
    return true;
  });

  const openEditModal = useCallback(async (acc: Account) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const settings = await getSettings();
    setAppSettings(settings);
    const locked = await getAccountCurrenciesWithTransactions(acc.id);
    setLockedCurrencies(locked);
    setEditingAccount({ ...acc });
    setShowEditModal(true);
  }, []);

  const toggleEditCurrency = (code: string) => {
    if (!editingAccount) return;
    if (lockedCurrencies.includes(code)) return;
    const current = editingAccount.currencies || [editingAccount.currency];
    if (current.includes(code)) {
      if (current.length <= 1) return;
      setEditingAccount({ ...editingAccount, currencies: current.filter(c => c !== code) });
    } else {
      setEditingAccount({ ...editingAccount, currencies: [...current, code] });
    }
  };

  const saveEditedAccount = async () => {
    if (!editingAccount) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await updateAccount(editingAccount.id, {
      name: editingAccount.name,
      phone: editingAccount.phone,
      address: editingAccount.address,
      currencies: editingAccount.currencies,
      isEssential: editingAccount.isEssential,
    });
    setShowEditModal(false);
    setEditingAccount(null);
    loadData();
  };

  const handleAccountPress = (account: Account) => {
    navigation.navigate("AccountDetails", { account });
  };

  const renderHeader = () => (
    <View>
      <View style={[styles.currencyFilterRow, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>العملة:</ThemedText>
        <View style={styles.currencyChips}>
          {activeCurrencies.map((cur) => {
            const isSelected = cur === selectedCurrency;
            return (
              <Pressable
                key={cur}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCurrency(cur);
                }}
                style={[
                  styles.currencyChip,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: isSelected ? "#FFFFFF" : theme.text, fontWeight: isSelected ? "700" : "400" }}
                >{cur}</ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.balanceFilterRow}>
        {([
          { key: "all" as const, label: "الكل" },
          { key: "creditor" as const, label: "له (دائن)" },
          { key: "debtor" as const, label: "عليه (مدين)" },
        ]).map((item) => (
          <Pressable
            key={item.key}
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setBalanceFilter(item.key);
            }}
            style={[
              styles.balanceFilterButton,
              {
                backgroundColor: balanceFilter === item.key ? theme.primary : theme.backgroundSecondary,
              },
            ]}
          >
            <ThemedText
              type="small"
              style={{ color: balanceFilter === item.key ? "#FFFFFF" : theme.textSecondary }}
            >
              {item.label}
            </ThemedText>
          </Pressable>
        ))}
      </View>

      <View style={styles.resultRow}>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>{filteredAccounts.length} حساب</ThemedText>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد حسابات"
      description="أضف حساب جديد لبدء إدارة حساباتك"
    />
  );

  if (loading) {
    return (
      <GradientBackground>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: theme.backgroundSecondary,
            borderColor: theme.border,
            marginTop: Spacing.md,
            marginHorizontal: Spacing.lg,
          },
        ]}
      >
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث عن حساب..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>
      <FlatList
        style={styles.list}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: Spacing.sm,
          paddingBottom: tabBarHeight + Spacing.fabSize + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredAccounts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <AccountCard 
            account={item} 
            onPress={() => handleAccountPress(item)}
            onEdit={() => openEditModal(item)}
            selectedCurrency={selectedCurrency}
            calculatedBalance={accountBalances[item.id]?.[selectedCurrency] ?? 0}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      />
      <Modal
        visible={showEditModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { setShowEditModal(false); setEditingAccount(null); setLockedCurrencies([]); }}
      >
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">تعديل الحساب</ThemedText>
            <Pressable onPress={() => { setShowEditModal(false); setEditingAccount(null); setLockedCurrencies([]); }}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {editingAccount ? (
            <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing["3xl"] }}>
              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  اسم الحساب
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.name}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, name: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  رقم الهاتف
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.phone || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, phone: text })}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  العنوان
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.address || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, address: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  العملات
                </ThemedText>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs }}>
                  {(appSettings?.activeCurrencies || ["IQD", "USD"]).map((code: string) => {
                    const curr = CURRENCIES.find((c) => c.code === code);
                    const isSelected = (editingAccount.currencies || [editingAccount.currency]).includes(code);
                    const isLocked = lockedCurrencies.includes(code);
                    return (
                      <Pressable
                        key={code}
                        onPress={() => toggleEditCurrency(code)}
                        style={[
                          styles.editCurrencyChip,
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
                          <Feather name="lock" size={12} color={isSelected ? "#FFFFFF" : theme.warning} />
                        ) : isSelected ? (
                          <Feather name="check" size={12} color="#FFFFFF" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.editGroup, { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }]}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>حساب أساسي</ThemedText>
                <Switch
                  value={editingAccount.isEssential || false}
                  onValueChange={(val) => setEditingAccount({ ...editingAccount, isEssential: val })}
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right", marginTop: -Spacing.sm }}>
                الحسابات الأساسية تظهر بشكل مميز ولا يمكن حذفها
              </ThemedText>

              <View style={[styles.editGroup, { flexDirection: "row-reverse", alignItems: "center", gap: Spacing.sm, backgroundColor: theme.primary + "10", padding: Spacing.md, borderRadius: BorderRadius.md, marginTop: Spacing.md }]}>
                <Feather name="info" size={16} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary, flex: 1, textAlign: "right" }}>
                  نوع الحساب: {getAccountTypeName(editingAccount.type, editingAccount.systemType)}
                </ThemedText>
              </View>

              <Button onPress={saveEditedAccount} style={{ marginTop: Spacing.lg }}>
                حفظ التغييرات
              </Button>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    marginRight: Spacing.sm,
    fontSize: 16,
    textAlign: "right",
  },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  accountIcon: {
    width: 38,
    height: 38,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.md,
  },
  accountInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  accountBalance: {
    alignItems: "flex-end",
    marginLeft: Spacing.md,
  },
  currencyFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  currencyChips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.xs,
  },
  currencyChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  balanceFilterRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  balanceFilterButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  resultRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    marginBottom: Spacing.md,
  },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  editGroup: { marginBottom: Spacing.lg },
  editInput: { borderWidth: 1, borderRadius: BorderRadius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 15 },
  editCurrencyChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.full, borderWidth: 1 },
});
