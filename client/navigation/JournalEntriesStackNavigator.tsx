import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import JournalEntriesScreen from "@/screens/JournalEntriesScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type JournalEntriesStackParamList = {
  JournalEntries: undefined;
};

const Stack = createNativeStackNavigator<JournalEntriesStackParamList>();

export default function JournalEntriesStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="JournalEntries"
        component={JournalEntriesScreen}
        options={{
          headerTitle: "القيود",
        }}
      />
    </Stack.Navigator>
  );
}
