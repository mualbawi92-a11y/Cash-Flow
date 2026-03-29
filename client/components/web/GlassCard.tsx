import React from "react";
import { View, StyleSheet, Platform, ViewStyle } from "react-native";
import { WebColors, WebBorderRadius, WebShadows } from "../../constants/webTheme";

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: "default" | "dark" | "elevated";
};

export function GlassCard({ children, style, variant = "default" }: Props) {
  return (
    <View
      style={[
        styles.card,
        variant === "dark" && styles.cardDark,
        variant === "elevated" && styles.cardElevated,
        style,
        Platform.OS === "web" ? WebShadows.card : {},
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: WebColors.glass.backgroundDark,
    borderRadius: WebBorderRadius.card,
    borderWidth: 1,
    borderColor: WebColors.glass.border,
    padding: 20,
  },
  cardDark: {
    backgroundColor: "#F8FDFC",
    borderColor: WebColors.glass.borderDark,
  },
  cardElevated: {
    backgroundColor: WebColors.glass.backgroundDark,
    borderColor: WebColors.glass.border,
    ...(Platform.OS === "web" ? { boxShadow: "0 4px 20px rgba(12,122,102,0.10)" } : {}),
  },
});
