import React, { useState, useCallback, useEffect, useRef } from "react";
import { View, StyleSheet, FlatList, RefreshControl, ActivityIndicator, Pressable, ScrollView, Modal, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient as SvgRadialGradient, Stop, Ellipse } from "react-native-svg";
import { addNotificationReceivedListener, removeNotificationSubscription, showImmediateNotification } from "@/lib/notifications";

import { ThemedText } from "@/components/ThemedText";
import { HeaderTitle } from "@/components/HeaderTitle";
import { StatCard } from "@/components/StatCard";
import { TransactionCard } from "@/components/TransactionCard";
import { EmptyState } from "@/components/EmptyState";
import { Transaction, AccountBalance, getExchangeRate, Commission, CURRENCIES, getCurrencySymbol, getCurrencyCountryCode, Account } from "@/types/transaction";
import { CountryFlag } from "@/components/CountryFlag";
import { getTransactions, getAccounts, getCommissions, getSettings, AppSettings } from "@/lib/storage";
import { getApiUrl } from "@/lib/query-client";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { usePairRequests } from "@/contexts/PairRequestsContext";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const TEAL_GRADIENT = {
  light: "#009A88",
  medium: "#007568",
  dark: "#005048",
};

const QUICK_ACTIONS = [
  { key: "transfer", label: "حوالات", icon: "navigation" as const, screen: "TransfersTab" as const, isTab: true },
  { key: "deposit", label: "إيداع", icon: "credit-card" as const, screen: "BankDepositsTab" as const, isTab: true },
  { key: "journal", label: "قيد مزدوج", icon: "book-open" as const, screen: "JournalEntriesTab" as const, isTab: true },
  { key: "network", label: "تسليم حوالات", icon: "inbox" as const, screen: "NetworkTab" as const, isTab: true, subScreen: "IncomingNetworkTransfers" },
  { key: "accounting", label: "قيد محاسبي", icon: "clipboard" as const, screen: "NewAccountingEntry" as const, isTab: false },
  { key: "exchange", label: "صيرفة", icon: "refresh-cw" as const, screen: "CurrencyExchangeList" as const, isTab: false },
  { key: "receipt", label: "قبض", icon: "arrow-down-circle" as const, screen: "CashReceiptsList" as const, isTab: false },
  { key: "payment", label: "صرف", icon: "arrow-up-circle" as const, screen: "CashPaymentsList" as const, isTab: false },
  { key: "trialBalance", label: "ميزان مراجعة", icon: "bar-chart-2" as const, screen: "TrialBalance" as const, isTab: false },
  { key: "accounts", label: "أرصدة الحسابات", icon: "users" as const, screen: "AccountsTab" as const, isTab: true },
  { key: "transactions", label: "المعاملات", icon: "activity" as const, screen: "TransactionsTab" as const, isTab: true },
  { key: "accountManagement", label: "إدارة الحسابات", icon: "settings" as const, screen: "AccountManagement" as const, isTab: false },
];

export default function DashboardScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, themeName, setThemeName } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const { pendingPairRequestCount } = usePairRequests();

  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [settings, setSettings] = useState<AppSettings>({ activeCurrencies: ["USD"], defaultCurrency: "USD", company: { name: "", address: "", phone: "" }, cities: [] });
  const [selectedCurrency, setSelectedCurrency] = useState<string>("IQD");
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [currencyPickerVisible, setCurrencyPickerVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notifCount, setNotifCount] = useState(0);
  const [dueDateAlert, setDueDateAlert] = useState<{ count: number; overdue: number; title?: string; body?: string } | null>(null);
  const notifSubRef = useRef<any>(null);

  const loadData = useCallback(async () => {
    const [txns, accts, comms, sett] = await Promise.all([
      getTransactions(),
      getAccounts(),
      getCommissions(),
      getSettings(),
    ]);
    setTransactions(txns);
    setAccounts(accts);
    setCommissions(comms);
    setSettings(sett);
    setLoading(false);

    // حساب إشعارات الاستحقاق
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dueDates = txns.filter((t) => t.dueDate);
    const overdue = dueDates.filter((t) => {
      const d = new Date(t.dueDate!); d.setHours(0, 0, 0, 0);
      return d < today;
    });
    const upcoming = dueDates.filter((t) => {
      const d = new Date(t.dueDate!); d.setHours(0, 0, 0, 0);
      const diff = Math.ceil((d.getTime() - today.getTime()) / 86400000);
      return diff >= 0 && diff <= 7;
    });
    const dueTotal = overdue.length + upcoming.length;

    // حساب الإعلانات الجديدة
    let newAnnCount = 0;
    try {
      const annRes = await fetch(new URL("/api/announcements", getApiUrl()).toString());
      const annData = await annRes.json();
      if (Array.isArray(annData) && annData.length > 0) {
        const raw = await AsyncStorage.getItem("notif_seen_announcement_ids");
        const seenSet: Set<string> = raw ? new Set(JSON.parse(raw)) : new Set();
        const unseen = annData.filter((a: any) => !seenSet.has(String(a.id)));
        newAnnCount = unseen.length;
        // إرسال إشعار خارجي لكل إعلان جديد لم يُرَ من قبل
        if (unseen.length > 0) {
          const seenKey = "notif_ann_push_sent";
          const sentRaw = await AsyncStorage.getItem(seenKey);
          const sentSet: Set<string> = sentRaw ? new Set(JSON.parse(sentRaw)) : new Set();
          for (const ann of unseen) {
            if (!sentSet.has(String(ann.id))) {
              showImmediateNotification(ann.title, ann.body);
              sentSet.add(String(ann.id));
            }
          }
          await AsyncStorage.setItem(seenKey, JSON.stringify([...sentSet]));
        }
      }
    } catch {}

    const total = dueTotal + newAnnCount;

    // النافذة المنبثقة للاستحقاقات
    if (dueTotal > 0) {
      const alertKey = `${dueTotal}_${overdue.length}`;
      const seenAlert = await AsyncStorage.getItem("duedate_alert_seen");
      if (seenAlert !== alertKey) {
        setDueDateAlert({ count: dueTotal, overdue: overdue.length });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      }
    }

    // الجرس: مسح إذا فتح المستخدم شاشة الإشعارات
    const seenBadge = await AsyncStorage.getItem("notif_badge_seen");
    if (seenBadge === "0") {
      setNotifCount(0);
    } else {
      setNotifCount(total);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  // الاستماع للإشعارات المستلمة أثناء فتح التطبيق
  useEffect(() => {
    notifSubRef.current = addNotificationReceivedListener((notification) => {
      const title = notification.request.content.title ?? "تنبيه استحقاق";
      const body = notification.request.content.body ?? "";
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setDueDateAlert((prev) => ({
        count: prev ? prev.count : 1,
        overdue: prev ? prev.overdue : 1,
        title,
        body,
      }));
    });
    return () => {
      removeNotificationSubscription(notifSubRef.current);
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const systemCashBox = accounts.find((a) => a.type === "system" && a.systemType === "cash_box");
  const currentBalance = systemCashBox?.balances?.[selectedCurrency] || 0;
  const currencyInfo = CURRENCIES.find((c) => c.code === selectedCurrency);

  const activeCurrencies = settings.activeCurrencies || ["USD"];

  const allCurrencies = ["IQD", ...activeCurrencies.filter(c => c !== "IQD")];

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayStartTime = todayStart.getTime();

  const isToday = (dateStr: string) => new Date(dateStr).getTime() >= todayStartTime;

  const recentTransactions = transactions.filter(t => isToday(t.createdAt) && (t.currency || "USD") === selectedCurrency).slice(0, 10);

  const receiptsTotal = transactions
    .filter((t) => t.type === "receipt" && t.status === "completed" && (t.currency || "USD") === selectedCurrency && isToday(t.createdAt))
    .reduce((sum, t) => sum + t.amount, 0);

  const paymentsTotal = transactions
    .filter((t) => t.type === "payment" && t.status === "completed" && (t.currency || "USD") === selectedCurrency && isToday(t.createdAt))
    .reduce((sum, t) => sum + t.amount, 0);

  const earnedCommissions = commissions
    .filter((c) => c.type === "earned" && c.status === "completed" && (c.currency || "USD") === selectedCurrency && isToday(c.createdAt))
    .reduce((sum, c) => sum + c.amount, 0);

  const paidCommissions = commissions
    .filter((c) => c.type === "paid" && c.status === "completed" && (c.currency || "USD") === selectedCurrency && isToday(c.createdAt))
    .reduce((sum, c) => sum + c.amount, 0);

  const handleTransactionPress = (transaction: Transaction) => {
    navigation.navigate("TransactionDetails", { transaction });
  };

  const handleQuickAction = (action: typeof QUICK_ACTIONS[0]) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (action.isTab) {
      const params = (action as any).subScreen ? { screen: (action as any).subScreen } : undefined;
      navigation.getParent()?.navigate(action.screen as any, params as any);
    } else {
      const rootNav = navigation.getParent() || navigation;
      rootNav.navigate(action.screen as any, (action as any).params);
    }
  };

  const toggleBalanceVisibility = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setBalanceVisible(!balanceVisible);
  };

  const selectCurrency = (code: string) => {
    setSelectedCurrency(code);
    setCurrencyPickerVisible(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const formatBalance = (amount: number): { whole: string; decimal: string } => {
    const abs = Math.abs(amount);
    const parts = abs.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 3 }).split(".");
    return {
      whole: (amount < 0 ? "-" : "") + parts[0],
      decimal: parts[1] ? "." + parts[1] : "",
    };
  };

  const balanceParts = formatBalance(currentBalance);

  const renderBalanceCard = () => (
    <View style={styles.balanceCard}>
      <LinearGradient
        colors={[TEAL_GRADIENT.light, TEAL_GRADIENT.medium, TEAL_GRADIENT.dark]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.balanceCardInner}
      >
        <View style={styles.balanceShineOverlay} pointerEvents="none">
          <Svg width="100%" height="100%" style={{ position: "absolute" }}>
            <Defs>
              <SvgRadialGradient id="cardShine" cx="25%" cy="30%" rx="60%" ry="70%">
                <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={0.3} />
                <Stop offset="50%" stopColor="#FFFFFF" stopOpacity={0.08} />
                <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
              </SvgRadialGradient>
            </Defs>
            <Ellipse cx="25%" cy="30%" rx="60%" ry="70%" fill="url(#cardShine)" />
          </Svg>
          <LinearGradient
            colors={["rgba(255,255,255,0.18)", "rgba(255,255,255,0.03)", "transparent"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shineStripe}
          />
        </View>

        <View style={styles.balanceTopRow}>
          <ThemedText style={styles.balanceTitle}>رصيد الحساب</ThemedText>
          <Pressable
            onPress={() => setCurrencyPickerVisible(true)}
            style={styles.currencySelector}
            testID="currency-selector"
          >
            <CountryFlag countryCode={getCurrencyCountryCode(selectedCurrency)} size={16} />
            <ThemedText style={styles.currencySelectorText}>
              {currencyInfo?.name || selectedCurrency}
            </ThemedText>
            <Feather name="chevron-down" size={14} color="#FFFFFF" />
          </Pressable>
        </View>

        <View style={styles.balanceRow}>
          <Pressable
            onPress={toggleBalanceVisibility}
            style={styles.eyeButton}
            testID="toggle-balance"
            accessibilityLabel={balanceVisible ? "إخفاء الرصيد" : "إظهار الرصيد"}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          >
            <Feather
              name={balanceVisible ? "eye" : "eye-off"}
              size={20}
              color="rgba(255,255,255,0.7)"
            />
          </Pressable>
          <View style={styles.balanceAmountContainer}>
            {balanceVisible ? (
              <View style={styles.balanceNumbers}>
                <ThemedText style={styles.balanceCurrencyCode}>{selectedCurrency}</ThemedText>
                <ThemedText
                  style={[styles.balanceWhole, { fontSize: balanceParts.whole.length > 12 ? 18 : balanceParts.whole.length > 9 ? 22 : balanceParts.whole.length > 6 ? 26 : 30 }]}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.5}
                >{balanceParts.whole}</ThemedText>
                <ThemedText
                  style={[styles.balanceDecimal, { fontSize: balanceParts.whole.length > 12 ? 12 : balanceParts.whole.length > 9 ? 14 : 18 }]}
                >{balanceParts.decimal}</ThemedText>
              </View>
            ) : (
              <View style={styles.balanceNumbers}>
                <ThemedText style={styles.balanceCurrencyCode}>{selectedCurrency}</ThemedText>
                <ThemedText style={styles.balanceWhole}>***</ThemedText>
              </View>
            )}
          </View>
        </View>
      </LinearGradient>
    </View>
  );

  const renderQuickActions = () => {
    const rows = [];
    for (let i = 0; i < QUICK_ACTIONS.length; i += 4) {
      rows.push(QUICK_ACTIONS.slice(i, i + 4));
    }
    return (
      <View style={styles.quickActionsContainer}>
        {rows.map((row, rowIndex) => (
          <View key={rowIndex} style={styles.quickActionsRow}>
            {row.map((action) => {
              const showNetworkBadge = action.key === "network" && pendingPairRequestCount > 0;
              return (
                <Pressable
                  key={action.key}
                  onPress={() => handleQuickAction(action)}
                  style={styles.quickActionItem}
                >
                  <View style={styles.quickActionIconWrapper}>
                    <LinearGradient
                      colors={["rgba(0,160,138,0.55)", "rgba(0,100,88,0.65)"]}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.quickActionIcon}
                    >
                      <Feather name={action.icon} size={24} color="#FFFFFF" strokeWidth={1.5} />
                    </LinearGradient>
                    {showNetworkBadge ? (
                      <View style={styles.quickActionBadge}>
                        <ThemedText style={styles.quickActionBadgeText}>
                          {pendingPairRequestCount > 9 ? "9+" : String(pendingPairRequestCount)}
                        </ThemedText>
                      </View>
                    ) : null}
                  </View>
                  <ThemedText style={styles.quickActionLabel}>
                    {action.label}
                  </ThemedText>
                </Pressable>
              );
            })}
            {row.length < 4 ? Array.from({ length: 4 - row.length }).map((_, idx) => (
              <View key={`spacer-${idx}`} style={styles.quickActionItem} />
            )) : null}
          </View>
        ))}
      </View>
    );
  };

  const renderHeader = () => (
    <View>
      {/* شريط الجرس وتبديل المظهر */}
      <View style={styles.topBar}>
        {/* زر الإشعارات - يسار */}
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            AsyncStorage.setItem("notif_badge_seen", String(notifCount));
            setNotifCount(0);
            setDueDateAlert(null);
            (navigation.getParent() || navigation).navigate("Notifications" as any);
          }}
          style={[styles.notifBtn, { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.2)" }]}
          testID="button-notifications"
        >
          <Feather name="bell" size={20} color="#FFFFFF" />
          {notifCount > 0 ? (
            <View style={styles.notifBadge}>
              <ThemedText style={styles.notifBadgeText}>
                {notifCount > 9 ? "9+" : String(notifCount)}
              </ThemedText>
            </View>
          ) : null}
        </Pressable>

        {/* زر تبديل المظهر - يمين */}
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setThemeName(themeName === "light" ? "dark" : "light");
          }}
          style={[styles.notifBtn, { backgroundColor: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.2)" }]}
          testID="button-toggle-theme"
        >
          <Feather name={themeName === "light" ? "sun" : "moon"} size={20} color="#FFFFFF" />
        </Pressable>
      </View>
      {renderBalanceCard()}
      {renderQuickActions()}

      <View style={styles.statsRow}>
        <StatCard
          icon="arrow-down-left"
          label="القبض"
          value={receiptsTotal.toLocaleString("en-US")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="arrow-up-right"
          label="الصرف"
          value={paymentsTotal.toLocaleString("en-US")}
          color={theme.error}
        />
      </View>

      <View style={styles.statsRow}>
        <StatCard
          icon="trending-up"
          label="عمولات محققة"
          value={earnedCommissions.toLocaleString("en-US")}
          color={theme.success}
        />
        <View style={{ width: Spacing.sm }} />
        <StatCard
          icon="trending-down"
          label="عمولات مدفوعة"
          value={paidCommissions.toLocaleString("en-US")}
          color={theme.warning}
        />
      </View>

      {recentTransactions.length > 0 ? (
        <ThemedText type="h4" style={styles.sectionTitle}>
          معاملات اليوم
        </ThemedText>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد معاملات بعد"
      description="ابدأ بإضافة حوالة أو صرف عملات جديدة"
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
      <FlatList
        style={styles.list}
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, Platform.OS === "web" ? 0 : 54) + Spacing.lg,
          paddingBottom: tabBarHeight + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={recentTransactions}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <TransactionCard
            transaction={item}
            onPress={() => handleTransactionPress(item)}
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

      {/* نافذة تنبيه الاستحقاق */}
      <Modal visible={dueDateAlert !== null} transparent animationType="fade" onRequestClose={() => setDueDateAlert(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => {
          if (dueDateAlert) {
            const key = `${dueDateAlert.count}_${dueDateAlert.overdue}`;
            AsyncStorage.setItem("duedate_alert_seen", key);
          }
          setDueDateAlert(null);
        }}>
          <View style={[styles.alertModal, { backgroundColor: theme.backgroundDefault }]}>
            <View style={[styles.alertIconWrap, { backgroundColor: theme.warning + "20" }]}>
              <Feather name="bell" size={32} color={theme.warning} />
            </View>
            <ThemedText type="h4" style={{ textAlign: "center", color: theme.warning, marginBottom: 6 }}>
              {dueDateAlert?.title ?? "تنبيه الاستحقاق"}
            </ThemedText>
            {dueDateAlert?.body ? (
              <ThemedText type="body" style={{ textAlign: "center", color: theme.text, marginBottom: 8, fontWeight: "600" }}>
                {dueDateAlert.body}
              </ThemedText>
            ) : null}
            {dueDateAlert && !dueDateAlert.body && dueDateAlert.overdue > 0 ? (
              <ThemedText type="body" style={{ textAlign: "center", color: theme.error, marginBottom: 4 }}>
                {dueDateAlert.overdue} استحقاق متأخر
              </ThemedText>
            ) : null}
            {dueDateAlert && !dueDateAlert.body && (dueDateAlert.count - dueDateAlert.overdue) > 0 ? (
              <ThemedText type="body" style={{ textAlign: "center", color: theme.textSecondary, marginBottom: 4 }}>
                {dueDateAlert.count - dueDateAlert.overdue} استحقاق قادم خلال 7 أيام
              </ThemedText>
            ) : null}
            <Pressable
              style={[styles.alertBtn, { backgroundColor: theme.primary }]}
              onPress={() => {
                if (dueDateAlert) {
                  const key = `${dueDateAlert.count}_${dueDateAlert.overdue}`;
                  AsyncStorage.setItem("duedate_alert_seen", key);
                  AsyncStorage.setItem("notif_badge_seen", String(dueDateAlert.count));
                }
                setNotifCount(0);
                setDueDateAlert(null);
                (navigation.getParent() || navigation).navigate("Notifications" as any);
              }}
            >
              <ThemedText style={{ color: "#fff", fontWeight: "700" }}>عرض الإشعارات</ThemedText>
            </Pressable>
            <Pressable
              onPress={() => {
                if (dueDateAlert) {
                  const key = `${dueDateAlert.count}_${dueDateAlert.overdue}`;
                  AsyncStorage.setItem("duedate_alert_seen", key);
                }
                setDueDateAlert(null);
              }}
              style={{ marginTop: 10 }}
            >
              <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>تجاهل</ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Modal>

      <Modal
        visible={currencyPickerVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCurrencyPickerVisible(false)}
      >
        <Pressable
          style={styles.modalOverlay}
          onPress={() => setCurrencyPickerVisible(false)}
        >
          <View style={[styles.currencyModal, { backgroundColor: theme.backgroundDefault }]}>
            <ThemedText type="h4" style={styles.modalTitle}>اختر العملة</ThemedText>
            <FlatList
              data={allCurrencies}
              keyExtractor={(item) => item}
              renderItem={({ item: code }) => {
                const curr = CURRENCIES.find((c) => c.code === code);
                const isSelected = selectedCurrency === code;
                return (
                  <Pressable
                    onPress={() => selectCurrency(code)}
                    style={[
                      styles.currencyItem,
                      {
                        backgroundColor: isSelected ? TEAL_GRADIENT.light + "30" : "transparent",
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <View style={styles.currencyItemContent}>
                      <ThemedText style={[styles.currencyItemCode, { color: theme.text }]}>
                        {getCurrencySymbol(code)} {code}
                      </ThemedText>
                      <ThemedText style={[styles.currencyItemName, { color: theme.textSecondary }]}>
                        {curr?.name || code}
                      </ThemedText>
                    </View>
                    {isSelected ? (
                      <Feather name="check" size={18} color={TEAL_GRADIENT.dark} />
                    ) : null}
                  </Pressable>
                );
              }}
            />
          </View>
        </Pressable>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flex: 1,
  },
  inlineHeader: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.sm,
  },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  notifBadge: {
    position: "absolute",
    top: -5,
    right: -5,
    backgroundColor: "#FF3B30",
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 2,
    borderColor: "#fff",
  },
  notifBadgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "700",
  },
  alertModal: {
    width: "85%",
    borderRadius: 20,
    padding: Spacing.xl,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.2,
    shadowRadius: 16,
    elevation: 10,
  },
  alertIconWrap: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.md,
  },
  alertBtn: {
    marginTop: Spacing.lg,
    paddingVertical: 12,
    paddingHorizontal: Spacing["2xl"],
    borderRadius: 12,
    alignItems: "center",
    width: "100%",
  },
  notifBtn: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
  },
  balanceCard: {
    borderRadius: BorderRadius.xl,
    overflow: "hidden",
    marginBottom: Spacing.md,
  },
  balanceCardInner: {
    borderRadius: BorderRadius.xl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.lg,
  },
  balanceShineOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  shineStripe: {
    position: "absolute",
    top: 0,
    left: 0,
    width: "70%",
    height: "60%",
    borderBottomRightRadius: 80,
  },
  balanceTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  balanceTitle: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "600",
  },
  currencySelector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.lg,
    gap: Spacing.xs,
  },
  currencySelectorText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "500",
  },
  balanceRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    overflow: "visible" as const,
  },
  eyeButton: {
    padding: Spacing.sm,
  },
  balanceAmountContainer: {
    flex: 1,
    alignItems: "flex-end",
    overflow: "visible" as const,
  },
  balanceNumbers: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: Spacing.sm,
  },
  balanceCurrencyCode: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 16,
    fontWeight: "500",
  },
  balanceWhole: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "700",
    lineHeight: 38,
  },
  balanceDecimal: {
    color: "rgba(255,255,255,0.8)",
    fontSize: 18,
    fontWeight: "500",
  },
  quickActionsContainer: {
    marginBottom: Spacing.md,
    gap: Spacing.sm,
  },
  quickActionsRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  quickActionItem: {
    alignItems: "center",
    flex: 1,
  },
  quickActionIconWrapper: {
    position: "relative",
  },
  quickActionIcon: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.sm,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.18)",
    overflow: "hidden",
  },
  quickActionBadge: {
    position: "absolute",
    top: -4,
    left: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: "#E53E3E",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
  },
  quickActionBadgeText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
  },
  quickActionLabel: {
    fontSize: 13,
    fontWeight: "600",
    textAlign: "center",
    letterSpacing: 0.2,
    color: "#002A20",
  },
  statsRow: {
    flexDirection: "row",
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    marginTop: Spacing.md,
    marginBottom: Spacing.md,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  currencyModal: {
    width: "100%",
    maxHeight: 400,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
  },
  modalTitle: {
    textAlign: "center",
    marginBottom: Spacing.lg,
  },
  currencyItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  currencyItemContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  currencyItemCode: {
    fontSize: 15,
    fontWeight: "600",
  },
  currencyItemName: {
    fontSize: 13,
  },
});
