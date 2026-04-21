import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable } from "react-native";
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
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getCurrencySymbol, getTransactionTypeName } from "@/types/transaction";
import { getAccounts, getSettings, getTransactionsForAccount, getCommissionsForAccount, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface AccountCardProps {
  account: Account;
  onPress: () => void;
  selectedCurrency: string;
  calculatedBalance: number;
}

function AccountCard({ account, onPress, selectedCurrency, calculatedBalance }: AccountCardProps) {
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
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {getAccountTypeName(account.type, account.systemType)}
        </ThemedText>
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

      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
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

  const calculateAccountBalances = async (accountId: string): Promise<Record<string, number>> => {
    const [txns, comms] = await Promise.all([
      getTransactionsForAccount(accountId),
      getCommissionsForAccount(accountId),
    ]);
    
    const balances: Record<string, number> = {};
    
    txns.forEach(t => {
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
      } else if ((t.type === "accounting_entry" || (t.type === "journal_entry" && t.journalLines && t.journalLines.length > 0)) && t.journalLines) {
        // accounting_entry → يُعالَج دائماً (قيود محاسبية + إقفال)
        // journal_entry → يُتجاوز لحسابات العمولة (قيود قديمة خاطئة كانت تؤثر عليها)
        const isCommissionAcc = accountId === "sys_commission_earned" || accountId === "sys_commission_paid";
        const skipForComm = isCommissionAcc && t.type === "journal_entry";
        if (!skipForComm) {
          t.journalLines.forEach(line => {
            if (line.accountId === accountId) {
              const lineCurrency = t.currency || "USD";
              if (!balances[lineCurrency]) balances[lineCurrency] = 0;
              balances[lineCurrency] = balances[lineCurrency] + line.credit - line.debit;
            }
          });
        }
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
    
    // استثناء العمولات المدمجة في قيود محاسبية/مزدوجة — نفس منطق كشف الحساب
    const embeddedTxnIds = new Set(
      txns.filter(t => (t.type === "accounting_entry" || t.type === "journal_entry") && t.journalLines && t.journalLines.length > 0).map(t => t.id)
    );
    comms.filter(c => c.status === "completed" && !embeddedTxnIds.has(c.transactionId || "")).forEach(c => {
      const currency = c.currency || "USD";
      if (!balances[currency]) balances[currency] = 0;
      
      if (c.accountId === accountId) {
        // الحساب العميل: عمولة محصلة = مدين (عليه)، مدفوعة = دائن (له)
        if (c.type === "earned") balances[currency] -= c.amount;
        else balances[currency] += c.amount;
      } else if (c.commissionAccountId === accountId) {
        // حساب العمولة: محصلة = دائن (+)، مدفوعة = مدين (-)
        if (c.type === "earned") balances[currency] += c.amount;
        else balances[currency] -= c.amount;
      }
    });
    
    return balances;
  };

  const loadData = useCallback(async () => {
    await recalculateAllBalances();
    const [accts, settings] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    const currencies = settings.activeCurrencies || ["USD"];
    setActiveCurrencies(currencies);
    setSelectedCurrency(prev => currencies.includes(prev) ? prev : (currencies[0] || "USD"));

    // الأرصدة تُحسب من المعاملات مباشرة (تشمل الملغية) — نفس مصدر الكشف
    const allBalances: Record<string, Record<string, number>> = {};
    await Promise.all(
      accts.map(async (acc) => {
        allBalances[acc.id] = await calculateAccountBalances(acc.id);
      })
    );
    setAccountBalances(allBalances);

    setLoading(false);
  }, []);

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

  const handleAccountPress = (account: Account) => {
    navigation.navigate("AccountDetails", { account, initialCurrency: selectedCurrency });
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
});
