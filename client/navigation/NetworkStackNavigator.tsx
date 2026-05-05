import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import AgentsScreen from "@/screens/AgentsScreen";
import IncomingNetworkTransfersScreen from "@/screens/IncomingNetworkTransfersScreen";
import NewNetworkTransferScreen from "@/screens/NewNetworkTransferScreen";
import { useScreenOptions } from "@/hooks/useScreenOptions";

export type NetworkStackParamList = {
  NetworkMain: undefined;
  AgentsList: undefined;
  IncomingNetworkTransfers: undefined;
  NewNetworkTransfer: undefined;
};

const Stack = createNativeStackNavigator<NetworkStackParamList>();

export default function NetworkStackNavigator() {
  const screenOptions = useScreenOptions({ transparent: false });

  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen
        name="IncomingNetworkTransfers"
        component={IncomingNetworkTransfersScreen}
        options={{ headerTitle: "حوالات الشبكة الواردة" }}
      />
      <Stack.Screen
        name="AgentsList"
        component={AgentsScreen}
        options={{ headerTitle: "وكلاء الشبكة" }}
      />
      <Stack.Screen
        name="NewNetworkTransfer"
        component={NewNetworkTransferScreen}
        options={{ headerTitle: "حوالة عبر الشبكة", presentation: "modal" }}
      />
    </Stack.Navigator>
  );
}
