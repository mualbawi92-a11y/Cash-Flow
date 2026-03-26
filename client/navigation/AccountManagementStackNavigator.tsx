import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AccountManagementScreen from "@/screens/AccountManagementScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type AccountManagementStackParamList = {
  AccountManagement: undefined;
};

const Stack = createNativeStackNavigator<AccountManagementStackParamList>();

export default function AccountManagementStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="AccountManagement"
        component={AccountManagementScreen}
        options={{ headerTitle: "إدارة الحسابات" }}
      />
    </Stack.Navigator>
  );
}
