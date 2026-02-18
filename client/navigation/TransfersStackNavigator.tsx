import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import TransfersScreen from "@/screens/TransfersScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type TransfersStackParamList = {
  Transfers: undefined;
};

const Stack = createNativeStackNavigator<TransfersStackParamList>();

export default function TransfersStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="Transfers"
        component={TransfersScreen}
        options={{
          headerTitle: "الحوالات",
        }}
      />
    </Stack.Navigator>
  );
}
