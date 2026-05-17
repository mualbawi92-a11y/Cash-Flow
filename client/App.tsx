import React, { useEffect } from "react";
import { StyleSheet, Platform, useWindowDimensions, View } from "react-native";
import { NavigationContainer, createNavigationContainerRef, CommonActions } from "@react-navigation/native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import {
  Tajawal_400Regular,
  Tajawal_700Bold,
} from "@expo-google-fonts/tajawal";
import {
  Cairo_400Regular,
  Cairo_700Bold,
} from "@expo-google-fonts/cairo";
import type { NotificationResponse } from "expo-notifications";

import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/query-client";

import RootStackNavigator, { RootStackParamList } from "@/navigation/RootStackNavigator";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { FontSettingsProvider } from "@/contexts/FontSettingsContext";
import { initializeSystemAccounts, recalculateAllBalances } from "@/lib/storage";
import { WebApp } from "@/components/web/WebApp";
import {
  setupNotificationHandler,
  requestNotificationPermissions,
  addNotificationResponseReceivedListener,
  getLastNotificationResponse,
  removeNotificationSubscription,
} from "@/lib/notifications";
import { PairRequestsProvider } from "@/contexts/PairRequestsContext";

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

// تتبع معرّف آخر استجابة إشعار تمت معالجتها عند التشغيل البارد لتجنب التنقل المكرر
let handledColdStartIdentifier: string | null = null;

// إعداد معالج الإشعارات عند تحميل التطبيق
setupNotificationHandler();

const DESKTOP_BREAKPOINT = 900;

function navigateToAgentsList() {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(
      CommonActions.navigate({
        name: "Main",
        params: { screen: "NetworkTab", params: { screen: "AgentsList" } },
      })
    );
  }
}

function handleNotificationResponse(response: NotificationResponse) {
  const data = response?.notification?.request?.content?.data as Record<string, unknown> | undefined;
  if (data?.navigateTo === "AgentsList") {
    navigateToAgentsList();
  }
}

export default function App() {
  const { width } = useWindowDimensions();
  const isDesktopWeb = Platform.OS === "web" && width >= DESKTOP_BREAKPOINT;

  const [fontsLoaded] = useFonts({
    Tajawal_400Regular,
    Tajawal_700Bold,
    Cairo_400Regular,
    Cairo_700Bold,
  });

  useEffect(() => {
    const init = async () => {
      await initializeSystemAccounts();
      await recalculateAllBalances();
      // طلب إذن الإشعارات
      await requestNotificationPermissions();
    };
    init();
  }, []);

  // مستمع النقر على الإشعار أثناء تشغيل التطبيق
  useEffect(() => {
    const sub = addNotificationResponseReceivedListener(handleNotificationResponse);
    return () => removeNotificationSubscription(sub);
  }, []);

  const fontsReady = Platform.OS === "web" || fontsLoaded;

  if (isDesktopWeb) {
    return (
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <FontSettingsProvider>
              <SafeAreaProvider>
                <PairRequestsProvider>
                  <WebApp />
                  <StatusBar style="dark" />
                </PairRequestsProvider>
              </SafeAreaProvider>
            </FontSettingsProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          {/* FontSettingsProvider is ALWAYS mounted so settings never reset */}
          <FontSettingsProvider>
            <SafeAreaProvider>
              <GestureHandlerRootView style={styles.root}>
                {fontsReady ? (
                  <KeyboardProvider>
                    <PairRequestsProvider>
                      <NavigationContainer
                        ref={navigationRef}
                        onReady={async () => {
                          // معالجة الإشعار الذي فتح التطبيق من حالة مغلقة (cold-start)
                          const lastResponse = await getLastNotificationResponse();
                          if (lastResponse) {
                            const id = lastResponse.notification.request.identifier;
                            if (handledColdStartIdentifier !== id) {
                              handledColdStartIdentifier = id;
                              handleNotificationResponse(lastResponse);
                            }
                          }
                        }}
                      >
                        <RootStackNavigator />
                      </NavigationContainer>
                    </PairRequestsProvider>
                    <StatusBar style="light" />
                  </KeyboardProvider>
                ) : (
                  <View style={styles.root} />
                )}
              </GestureHandlerRootView>
            </SafeAreaProvider>
          </FontSettingsProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
