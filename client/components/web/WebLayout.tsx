import React from "react";
import { View, StyleSheet, Platform, ScrollView } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { WebSidebar } from "./WebSidebar";
import { WebColors, WebSpacing } from "../../constants/webTheme";

type Props = {
  children: React.ReactNode;
  activeTab: string;
  onTabChange: (tab: string) => void;
};

export function WebLayout({ children, activeTab, onTabChange }: Props) {
  if (Platform.OS !== "web") {
    return <>{children}</>;
  }

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={[WebColors.background.start, WebColors.background.end]}
        style={styles.gradient}
      />
      <WebSidebar activeTab={activeTab} onTabChange={onTabChange} />
      <ScrollView
        style={styles.mainContent}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "row",
  },
  gradient: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  mainContent: {
    flex: 1,
    marginRight: WebSpacing.sidebarWidth,
  },
  contentContainer: {
    paddingHorizontal: WebSpacing.pageHorizontalPadding,
    paddingVertical: WebSpacing.pageVerticalPadding,
    minHeight: "100%",
  },
});
