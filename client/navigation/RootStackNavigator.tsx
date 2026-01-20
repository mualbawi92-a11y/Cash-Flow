import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import MainTabNavigator from "@/navigation/MainTabNavigator";
import NewTransactionScreen from "@/screens/NewTransactionScreen";
import TransactionDetailsScreen from "@/screens/TransactionDetailsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";
import { Transaction, TransactionType } from "@/types/transaction";

export type RootStackParamList = {
  Main: undefined;
  NewTransaction: { type?: TransactionType } | undefined;
  TransactionDetails: { transaction: Transaction };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootStackNavigator() {
  const screenOptions = useScreenOptions();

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
    </Stack.Navigator>
  );
}
