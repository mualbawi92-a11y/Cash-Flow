import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import NewTransactionScreen from "@/screens/NewTransactionScreen";
import TransactionDetailsScreen from "@/screens/TransactionDetailsScreen";
import NewAccountScreen from "@/screens/NewAccountScreen";
import AccountDetailsScreen from "@/screens/AccountDetailsScreen";
import NewCashTransactionScreen from "@/screens/NewCashTransactionScreen";
import NewCommissionScreen from "@/screens/NewCommissionScreen";
import NewTransferScreen from "@/screens/NewTransferScreen";
import NewBankDepositScreen from "@/screens/NewBankDepositScreen";
import NewJournalEntryScreen from "@/screens/NewJournalEntryScreen";
import NewAccountingEntryScreen from "@/screens/NewAccountingEntryScreen";
import CurrencyExchangeScreen from "@/screens/CurrencyExchangeScreen";
import TrialBalanceScreen from "@/screens/TrialBalanceScreen";
import CashReceiptsScreen from "@/screens/CashReceiptsScreen";
import CashPaymentsScreen from "@/screens/CashPaymentsScreen";
import CurrencyExchangeListScreen from "@/screens/CurrencyExchangeListScreen";
import AccountManagementScreen from "@/screens/AccountManagementScreen";
import NotificationsScreen from "@/screens/NotificationsScreen";
import NewNetworkTransferScreen from "@/screens/NewNetworkTransferScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { Transaction, TransactionType, Account } from "@/types/transaction";

export type RootStackParamList = {
  Main: undefined;
  NewTransaction: { type?: TransactionType } | undefined;
  TransactionDetails: { transaction: Transaction };
  NewAccount: undefined;
  AccountDetails: { account: Account; initialCurrency?: string };
  NewCashTransaction: { type?: "receipt" | "payment"; transaction?: Transaction } | undefined;
  NewCommission: undefined;
  NewTransfer: { transaction?: Transaction; initialType?: "transfer" | "outgoing_transfer" | "network_outgoing" } | undefined;
  NewBankDeposit: { transaction?: Transaction } | undefined;
  NewJournalEntry: { transaction?: Transaction } | undefined;
  NewAccountingEntry: { transaction?: Transaction } | undefined;
  CurrencyExchange: { transaction?: Transaction } | undefined;
  TrialBalance: undefined;
  CashReceiptsList: undefined;
  CashPaymentsList: undefined;
  CurrencyExchangeList: undefined;
  AccountManagement: undefined;
  Notifications: undefined;
  NewNetworkTransfer: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Main"
        component={MainTabNavigator}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="NewTransaction"
        component={NewTransactionScreen}
        options={{
          presentation: "modal",
          headerTitle: "معاملة جديدة",
        }}
      />
      <Stack.Screen
        name="TransactionDetails"
        component={TransactionDetailsScreen}
        options={{
          headerTitle: "تفاصيل المعاملة",
        }}
      />
      <Stack.Screen
        name="NewAccount"
        component={NewAccountScreen}
        options={{
          presentation: "modal",
          headerTitle: "حساب جديد",
        }}
      />
      <Stack.Screen
        name="AccountDetails"
        component={AccountDetailsScreen}
        options={{
          headerTitle: "تفاصيل الحساب",
        }}
      />
      <Stack.Screen
        name="NewCashTransaction"
        component={NewCashTransactionScreen}
        options={({ route }) => ({
          presentation: "modal",
          headerTitle: route.params?.type === "payment" ? "صرف" : "قبض",
        })}
      />
      <Stack.Screen
        name="NewCommission"
        component={NewCommissionScreen}
        options={{
          presentation: "modal",
          headerTitle: "عمولة جديدة",
        }}
      />
      <Stack.Screen
        name="NewTransfer"
        component={NewTransferScreen}
        options={{
          presentation: "modal",
          headerTitle: "حوالة جديدة",
        }}
      />
      <Stack.Screen
        name="NewBankDeposit"
        component={NewBankDepositScreen}
        options={{
          presentation: "modal",
          headerTitle: "إيداع بنكي",
        }}
      />
      <Stack.Screen
        name="NewJournalEntry"
        component={NewJournalEntryScreen}
        options={{
          presentation: "modal",
          headerTitle: "قيد مزدوج",
        }}
      />
      <Stack.Screen
        name="NewAccountingEntry"
        component={NewAccountingEntryScreen}
        options={{
          presentation: "modal",
          headerTitle: "قيد محاسبي",
        }}
      />
      <Stack.Screen
        name="CurrencyExchange"
        component={CurrencyExchangeScreen}
        options={{
          presentation: "modal",
          headerTitle: "بيع وشراء العملات",
        }}
      />
      <Stack.Screen
        name="TrialBalance"
        component={TrialBalanceScreen}
        options={{
          headerTitle: "ميزان المراجعة",
        }}
      />
      <Stack.Screen
        name="CashReceiptsList"
        component={CashReceiptsScreen}
        options={{
          headerTitle: "القبض",
        }}
      />
      <Stack.Screen
        name="CashPaymentsList"
        component={CashPaymentsScreen}
        options={{
          headerTitle: "الصرف",
        }}
      />
      <Stack.Screen
        name="CurrencyExchangeList"
        component={CurrencyExchangeListScreen}
        options={{
          headerTitle: "الصيرفة",
        }}
      />
      <Stack.Screen
        name="AccountManagement"
        component={AccountManagementScreen}
        options={{
          headerTitle: "إدارة الحسابات",
        }}
      />
      <Stack.Screen
        name="Notifications"
        component={NotificationsScreen}
        options={{
          headerTitle: "الإشعارات والمستجدات",
        }}
      />
      <Stack.Screen
        name="NewNetworkTransfer"
        component={NewNetworkTransferScreen}
        options={{
          presentation: "modal",
          headerTitle: "حوالة عبر الشبكة",
        }}
      />
    </Stack.Navigator>
  );
}
