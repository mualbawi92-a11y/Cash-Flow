import React from "react";
import { StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { GradientColors } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

interface GradientBackgroundProps {
  children: React.ReactNode;
}

export function GradientBackground({ children }: GradientBackgroundProps) {
  const { themeName } = useTheme();
  const gradientColors = GradientColors[themeName]?.background || GradientColors.dark.background;

  return (
    <LinearGradient
      colors={[...gradientColors]}
      start={{ x: 0.5, y: 0 }}
      end={{ x: 0.5, y: 1 }}
      style={styles.container}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
