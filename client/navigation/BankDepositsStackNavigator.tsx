import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import BankDepositsScreen from "@/screens/BankDepositsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type BankDepositsStackParamList = {
  BankDeposits: undefined;
};

const Stack = createNativeStackNavigator<BankDepositsStackParamList>();

export default function BankDepositsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="BankDeposits"
        component={BankDepositsScreen}
        options={{
          headerTitle: "الإيداعات",
        }}
      />
    </Stack.Navigator>
  );
}
