import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import ExchangeScreen from "@/screens/ExchangeScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type ExchangeStackParamList = {
  Exchange: undefined;
};

const Stack = createNativeStackNavigator<ExchangeStackParamList>();

export default function ExchangeStackNavigator() {
  const screenOptions = useScreenOptions();

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Exchange"
        component={ExchangeScreen}
        options={{
          headerTitle: "الصيرفة",
        }}
      />
    </Stack.Navigator>
  );
}
