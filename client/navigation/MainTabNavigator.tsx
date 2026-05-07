import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Platform, StyleSheet, View, useWindowDimensions } from "react-native";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import DashboardStackNavigator from "@/navigation/DashboardStackNavigator";
import AccountsStackNavigator from "@/navigation/AccountsStackNavigator";
import TransactionsStackNavigator from "@/navigation/TransactionsStackNavigator";
import TransfersStackNavigator from "@/navigation/TransfersStackNavigator";
import BankDepositsStackNavigator from "@/navigation/BankDepositsStackNavigator";
import JournalEntriesStackNavigator from "@/navigation/JournalEntriesStackNavigator";
import SettingsStackNavigator from "@/navigation/SettingsStackNavigator";
import NetworkStackNavigator from "@/navigation/NetworkStackNavigator";
import { useTheme } from "@/hooks/useTheme";
import { WebDesktopTabBar, DESKTOP_SIDEBAR_WIDTH, DESKTOP_HEADER_HEIGHT } from "@/components/WebDesktopTabBar";
import { usePairRequests } from "@/contexts/PairRequestsContext";

export type MainTabParamList = {
  DashboardTab: undefined;
  AccountsTab: undefined;
  TransactionsTab: undefined;
  TransfersTab: undefined;
  BankDepositsTab: undefined;
  JournalEntriesTab: undefined;
  NetworkTab: undefined;
  SettingsTab: undefined;
};

const Tab = createBottomTabNavigator<MainTabParamList>();

export default function MainTabNavigator() {
  const { theme, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === "web" && width >= 900;
  const { pendingPairRequestCount } = usePairRequests();
  const networkBadge = pendingPairRequestCount > 0 ? pendingPairRequestCount : undefined;

  if (isDesktop) {
    return (
      <Tab.Navigator
        initialRouteName="DashboardTab"
        tabBar={(props) => <WebDesktopTabBar {...props} isDesktop={true} />}
        sceneContainerStyle={{
          paddingRight: DESKTOP_SIDEBAR_WIDTH,
          paddingTop: DESKTOP_HEADER_HEIGHT,
        }}
        screenOptions={{ headerShown: false }}
      >
        <Tab.Screen name="DashboardTab" component={DashboardStackNavigator} options={{ title: "الرئيسية" }} />
        <Tab.Screen name="AccountsTab" component={AccountsStackNavigator} options={{ title: "أرصدة الحسابات" }} />
        <Tab.Screen name="TransactionsTab" component={TransactionsStackNavigator} options={{ title: "المعاملات" }} />
        <Tab.Screen name="TransfersTab" component={TransfersStackNavigator} options={{ title: "الحوالات" }} />
        <Tab.Screen name="BankDepositsTab" component={BankDepositsStackNavigator} options={{ title: "الإيداعات" }} />
        <Tab.Screen name="JournalEntriesTab" component={JournalEntriesStackNavigator} options={{ title: "القيود" }} />
        <Tab.Screen name="NetworkTab" component={NetworkStackNavigator} options={{ title: "الشبكة", tabBarBadge: networkBadge }} />
        <Tab.Screen name="SettingsTab" component={SettingsStackNavigator} options={{ title: "الإعدادات" }} />
      </Tab.Navigator>
    );
  }

  return (
    <Tab.Navigator
      initialRouteName="DashboardTab"
      screenOptions={{
        tabBarActiveTintColor: theme.tabIconSelected,
        tabBarInactiveTintColor: theme.tabIconDefault,
        tabBarStyle: {
          position: "absolute",
          bottom: 12,
          left: 12,
          right: 12,
          backgroundColor: "transparent",
          borderTopWidth: 0,
          elevation: 0,
          borderRadius: 24,
          overflow: "hidden",
          height: 72,
          paddingBottom: 0,
        },
        tabBarBackground: () => (
          <View style={[StyleSheet.absoluteFill, { borderRadius: 24, overflow: "hidden" }]}>
            <LinearGradient
              colors={isDark
                ? ["rgba(0,60,48,0.88)", "rgba(0,40,32,0.93)", "rgba(0,28,22,0.96)"]
                : ["rgba(255,255,255,0.88)", "rgba(208,242,234,0.84)", "rgba(180,235,224,0.80)"]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
            />
            {Platform.OS === "ios" ? (
              <BlurView
                intensity={60}
                tint={isDark ? "dark" : "light"}
                style={StyleSheet.absoluteFill}
              />
            ) : null}
            <LinearGradient
              colors={isDark
                ? ["rgba(0,166,138,0.22)", "rgba(0,166,138,0.06)", "rgba(0,166,138,0)"]
                : ["rgba(255,255,255,0.7)", "rgba(0,137,111,0.12)", "rgba(0,137,111,0.06)"]
              }
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 1 }}
              style={[StyleSheet.absoluteFill, { borderRadius: 24 }]}
            />
            <View style={[StyleSheet.absoluteFill, { borderRadius: 24, borderWidth: 1, borderColor: isDark ? "rgba(0,166,138,0.30)" : "rgba(0,137,111,0.22)" }]} />
          </View>
        ),
        headerShown: false,
        tabBarLabelStyle: {
          fontSize: 10,
        },
      }}
    >
      <Tab.Screen
        name="DashboardTab"
        component={DashboardStackNavigator}
        options={{
          title: "الرئيسية",
          tabBarIcon: ({ color, size }) => <Feather name="home" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="AccountsTab"
        component={AccountsStackNavigator}
        options={{
          title: "أرصدة الحسابات",
          tabBarIcon: ({ color, size }) => <Feather name="bar-chart-2" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="TransactionsTab"
        component={TransactionsStackNavigator}
        options={{
          title: "المعاملات",
          tabBarIcon: ({ color, size }) => <Feather name="list" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="TransfersTab"
        component={TransfersStackNavigator}
        options={{
          title: "الحوالات",
          tabBarIcon: ({ color, size }) => <Feather name="send" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="BankDepositsTab"
        component={BankDepositsStackNavigator}
        options={{
          title: "الإيداعات",
          tabBarIcon: ({ color, size }) => <Feather name="credit-card" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="JournalEntriesTab"
        component={JournalEntriesStackNavigator}
        options={{
          title: "القيود",
          tabBarIcon: ({ color, size }) => <Feather name="book-open" size={size} color={color} />,
        }}
      />
      <Tab.Screen
        name="NetworkTab"
        component={NetworkStackNavigator}
        options={{
          title: "الشبكة",
          tabBarIcon: ({ color, size }) => <Feather name="wifi" size={size} color={color} />,
          tabBarItemStyle: { display: "none" },
          tabBarBadge: networkBadge,
        }}
      />
      <Tab.Screen
        name="SettingsTab"
        component={SettingsStackNavigator}
        options={{
          title: "الإعدادات",
          tabBarIcon: ({ color, size }) => <Feather name="settings" size={size} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}
