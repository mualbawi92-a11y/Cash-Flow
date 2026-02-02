import React, { useState, useEffect, useCallback } from "react";
import { View, StyleSheet, Platform } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { WebSidebar } from "./WebSidebar";
import { WebColors, WebSpacing } from "../../constants/webTheme";
import { initializeSystemAccounts } from "../../lib/storage";

import WebDashboardScreen from "../../screens/web/WebDashboardScreen";
import WebAccountsScreen from "../../screens/web/WebAccountsScreen";
import WebTransfersScreen from "../../screens/web/WebTransfersScreen";
import WebBankDepositsScreen from "../../screens/web/WebBankDepositsScreen";
import WebCurrencyExchangeScreen from "../../screens/web/WebCurrencyExchangeScreen";
import WebCashTransactionsScreen from "../../screens/web/WebCashTransactionsScreen";
import WebJournalEntriesScreen from "../../screens/web/WebJournalEntriesScreen";

const screens: Record<string, React.ComponentType<any>> = {
  Dashboard: WebDashboardScreen,
  Accounts: WebAccountsScreen,
  Transfers: WebTransfersScreen,
  BankDeposits: WebBankDepositsScreen,
  CurrencyExchange: WebCurrencyExchangeScreen,
  CashTransactions: WebCashTransactionsScreen,
  JournalEntries: WebJournalEntriesScreen,
};

export function WebApp() {
  const [activeTab, setActiveTab] = useState("Dashboard");

  useEffect(() => {
    initializeSystemAccounts();
  }, []);

  const handleTabChange = useCallback((tab: string) => {
    setActiveTab(tab);
  }, []);

  const ActiveScreen = screens[activeTab] || WebDashboardScreen;

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[WebColors.background.start, WebColors.background.end]}
        style={styles.gradient}
      />
      <WebSidebar activeTab={activeTab} onTabChange={handleTabChange} />
      <View style={styles.mainContent}>
        <ActiveScreen onNavigate={handleTabChange} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "row",
  },
  gradient: {
    ...StyleSheet.absoluteFillObject,
  },
  mainContent: {
    flex: 1,
    marginRight: Platform.OS === "web" ? WebSpacing.sidebarWidth : 0,
  },
});
