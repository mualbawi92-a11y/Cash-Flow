import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import CashScreen from "@/screens/CashScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type CashStackParamList = {
  Cash: undefined;
};

const Stack = createNativeStackNavigator<CashStackParamList>();

export default function CashStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Cash"
        component={CashScreen}
        options={{
          headerTitle: "النقدية",
        }}
      />
    </Stack.Navigator>
  );
}
