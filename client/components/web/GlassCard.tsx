import React from "react";
import { View, StyleSheet, Platform, ViewStyle } from "react-native";
import { WebColors, WebBorderRadius } from "../../constants/webTheme";

type Props = {
  children: React.ReactNode;
  style?: ViewStyle;
  variant?: "default" | "dark" | "gradient";
};

export function GlassCard({ children, style, variant = "default" }: Props) {
  const cardStyle = [
    styles.card,
    variant === "dark" && styles.cardDark,
    variant === "gradient" && styles.cardGradient,
    style,
  ];

  return <View style={cardStyle}>{children}</View>;
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: WebColors.glass.background,
    borderRadius: WebBorderRadius.card,
    borderWidth: 1,
    borderColor: WebColors.glass.border,
    padding: 24,
    ...(Platform.OS === "web"
      ? {
          backdropFilter: "blur(12px)",
          WebkitBackdropFilter: "blur(12px)",
          boxShadow: "0 8px 32px rgba(31, 38, 135, 0.15)",
          transition: "transform 0.2s ease, box-shadow 0.2s ease",
        }
      : {}),
  },
  cardDark: {
    backgroundColor: WebColors.glass.backgroundDark,
    borderColor: WebColors.glass.borderDark,
  },
  cardGradient: {
    backgroundColor: "transparent",
    ...(Platform.OS === "web"
      ? {
          background: `linear-gradient(135deg, ${WebColors.primary} 0%, ${WebColors.primaryLight} 100%)`,
        }
      : { backgroundColor: WebColors.primary }),
  },
});
