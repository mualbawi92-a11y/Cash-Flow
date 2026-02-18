import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import CommissionsScreen from "@/screens/CommissionsScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type CommissionsStackParamList = {
  Commissions: undefined;
};

const Stack = createNativeStackNavigator<CommissionsStackParamList>();

export default function CommissionsStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Commissions"
        component={CommissionsScreen}
        options={{
          headerTitle: "العمولات",
        }}
      />
    </Stack.Navigator>
  );
}
