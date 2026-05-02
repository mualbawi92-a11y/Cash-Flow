import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, Platform, Pressable } from "react-native";

if (Platform.OS === "web" && typeof document !== "undefined") {
  const linkId = "tajawal-font";
  if (!document.getElementById(linkId)) {
    const link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    link.href = "https://fonts.googleapis.com/css2?family=Tajawal:wght@300;400;500;700;800&display=swap";
    document.head.appendChild(link);
  }
}
import { Feather } from "@expo/vector-icons";
import { WebSidebar } from "./WebSidebar";
import { WebColors, WebSpacing } from "../../constants/webTheme";
import { useThemeContext } from "../../contexts/ThemeContext";

import WebDashboardScreen from "../../screens/web/WebDashboardScreen";
import WebAccountsScreen from "../../screens/web/WebAccountsScreen";
import WebTransfersScreen from "../../screens/web/WebTransfersScreen";
import WebBankDepositsScreen from "../../screens/web/WebBankDepositsScreen";
import WebCurrencyExchangeScreen from "../../screens/web/WebCurrencyExchangeScreen";
import WebCashTransactionsScreen from "../../screens/web/WebCashTransactionsScreen";
import WebJournalEntriesScreen from "../../screens/web/WebJournalEntriesScreen";
import WebSettingsScreen from "../../screens/web/WebSettingsScreen";
import WebTrialBalanceScreen from "../../screens/web/WebTrialBalanceScreen";

const screenLabels: Record<string, { title: string; icon: keyof typeof Feather.glyphMap }> = {
  Dashboard: { title: "الرئيسية", icon: "home" },
  Accounts: { title: "إدارة الحسابات", icon: "users" },
  Transfers: { title: "الحوالات", icon: "send" },
  BankDeposits: { title: "الإيداعات البنكية", icon: "credit-card" },
  CurrencyExchange: { title: "صرف العملات", icon: "repeat" },
  CashTransactions: { title: "القبض والصرف", icon: "dollar-sign" },
  JournalEntries: { title: "القيود المحاسبية", icon: "book-open" },
  TrialBalance: { title: "ميزان المراجعة", icon: "sliders" },
  Settings: { title: "الإعدادات", icon: "settings" },
};

const screens: Record<string, React.ComponentType<any>> = {
  Dashboard: WebDashboardScreen,
  Accounts: WebAccountsScreen,
  Transfers: WebTransfersScreen,
  BankDeposits: WebBankDepositsScreen,
  CurrencyExchange: WebCurrencyExchangeScreen,
  CashTransactions: WebCashTransactionsScreen,
  JournalEntries: WebJournalEntriesScreen,
  TrialBalance: WebTrialBalanceScreen,
  Settings: WebSettingsScreen,
};

export function WebApp() {
  const [activeTab, setActiveTab] = useState("Dashboard");
  const { themeName, setThemeName } = useThemeContext();

  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab);
  }, []);

  const ActiveScreen = screens[activeTab] || WebDashboardScreen;
  const screenInfo = screenLabels[activeTab] || screenLabels.Dashboard;

  return (
    <View style={styles.container}>
      {/* Top header */}
      <View style={styles.header}>
        <View style={styles.headerRight}>
          <View style={styles.headerIconBox}>
            <Feather name={screenInfo.icon} size={16} color={WebColors.primary} />
          </View>
          <Text style={styles.headerTitle}>{screenInfo.title}</Text>
        </View>
        <View style={styles.headerLeft}>
          <View style={styles.headerBadge}>
            <Feather name="activity" size={13} color={WebColors.primary} />
            <Text style={styles.headerBadgeText}>مباشر</Text>
          </View>
          <Pressable
            onPress={() => setThemeName(themeName === "light" ? "dark" : "light")}
            style={styles.themeToggleBtn}
            testID="button-toggle-theme-web"
          >
            <Feather
              name={themeName === "light" ? "sun" : "moon"}
              size={16}
              color={WebColors.primary}
            />
            <Text style={styles.themeToggleText}>
              {themeName === "light" ? "ليلي" : "نهاري"}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Sidebar */}
      <WebSidebar activeTab={activeTab} onTabChange={handleTabChange} />

      {/* Main content */}
      <View style={styles.mainContent}>
        <ActiveScreen key={activeTab} onNavigate={handleTabChange} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: WebColors.background.page,
  },
  header: {
    position: "fixed" as any,
    top: 0,
    right: WebSpacing.sidebarWidth,
    left: 0,
    height: WebSpacing.headerHeight,
    backgroundColor: WebColors.header.background,
    borderBottomWidth: 1,
    borderBottomColor: WebColors.header.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    zIndex: 100,
    ...(Platform.OS === "web" ? { boxShadow: "0 1px 6px rgba(0,0,0,0.06)" } : {}),
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  headerIconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: WebColors.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: WebColors.header.text,
    ...(Platform.OS === "web" ? { fontFamily: "'Tajawal', sans-serif" } : {}),
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  headerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WebColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  headerBadgeText: {
    fontSize: 12,
    color: WebColors.primary,
    fontWeight: "600",
  },
  themeToggleBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: WebColors.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  themeToggleText: {
    fontSize: 12,
    color: WebColors.primary,
    fontWeight: "600",
    ...(Platform.OS === "web" ? { fontFamily: "'Tajawal', sans-serif" } : {}),
  },
  mainContent: {
    flex: 1,
    marginRight: WebSpacing.sidebarWidth,
    marginTop: WebSpacing.headerHeight,
    backgroundColor: WebColors.background.page,
    overflow: "hidden" as any,
  },
});
