import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AccountsScreen from "@/screens/AccountsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type AccountsStackParamList = {
  Accounts: undefined;
};

const Stack = createNativeStackNavigator<AccountsStackParamList>();

export default function AccountsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Accounts"
        component={AccountsScreen}
        options={{
          headerTitle: "أرصدة الحسابات",
        }}
      />
    </Stack.Navigator>
  );
}
