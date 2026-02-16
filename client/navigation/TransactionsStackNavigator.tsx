import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AllTransactionsScreen from "@/screens/AllTransactionsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type TransactionsStackParamList = {
  AllTransactions: undefined;
};

const Stack = createNativeStackNavigator<TransactionsStackParamList>();

export default function TransactionsStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="AllTransactions"
        component={AllTransactionsScreen}
        options={{
          headerTitle: "المعاملات",
        }}
      />
    </Stack.Navigator>
  );
}
