import React, { useEffect } from "react";
import { StyleSheet, View, Dimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Defs, RadialGradient as SvgRadialGradient, Stop, Ellipse } from "react-native-svg";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  interpolate,
} from "react-native-reanimated";
import { GradientColors } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

const { width: W, height: H } = Dimensions.get("window");

interface GradientBackgroundProps {
  children: React.ReactNode;
}

function WaveShapes({ themeName }: { themeName: string }) {
  const isDark = themeName !== "light";

  const waveAnim = useSharedValue(0);

  useEffect(() => {
    waveAnim.value = withRepeat(
      withTiming(1, { duration: 5000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, []);

  const wave1Style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(waveAnim.value, [0, 1], [0, -12]) },
      { translateX: interpolate(waveAnim.value, [0, 1], [0, 8]) },
    ],
  }));

  const wave2Style = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(waveAnim.value, [0, 1], [0, 10]) },
      { translateX: interpolate(waveAnim.value, [0, 1], [0, -6]) },
    ],
  }));

  const shineOpacity = isDark ? 0.12 : 0.20;

  const wave1Path = [
    `M -30 ${H * 0.30}`,
    `C ${W * 0.07} ${H * 0.18}, ${W * 0.28} ${H * 0.34}, ${W * 0.50} ${H * 0.22}`,
    `C ${W * 0.70} ${H * 0.12}, ${W * 0.88} ${H * 0.24}, ${W + 30} ${H * 0.20}`,
    `L ${W + 30} ${H * 0.44}`,
    `C ${W * 0.85} ${H * 0.47}, ${W * 0.65} ${H * 0.40}, ${W * 0.48} ${H * 0.48}`,
    `C ${W * 0.28} ${H * 0.55}, ${W * 0.10} ${H * 0.46}, -30 ${H * 0.42}`,
    `Z`,
  ].join(" ");

  const wave2Path = [
    `M -30 ${H * 0.68}`,
    `C ${W * 0.12} ${H * 0.60}, ${W * 0.38} ${H * 0.72}, ${W * 0.60} ${H * 0.62}`,
    `C ${W * 0.80} ${H * 0.54}, ${W * 0.95} ${H * 0.66}, ${W + 30} ${H * 0.62}`,
    `L ${W + 30} ${H + 30}`,
    `L -30 ${H + 30}`,
    `Z`,
  ].join(" ");

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Animated.View style={[StyleSheet.absoluteFill, wave1Style]}>
        <Svg width={W + 60} height={H + 60} style={{ position: "absolute", left: -30, top: -30 }}>
          <Defs>
            <SvgRadialGradient id="shine1" cx="72%" cy="15%" rx="50%" ry="32%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={shineOpacity} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </SvgRadialGradient>
          </Defs>
          <Ellipse
            cx={W * 0.75 + 30}
            cy={H * 0.10}
            rx={W * 0.55}
            ry={H * 0.14}
            fill="url(#shine1)"
          />
          <Path
            d={wave1Path}
            fill="#FFFFFF"
            opacity={isDark ? 0.92 : 0.88}
          />
        </Svg>
      </Animated.View>

      <Animated.View style={[StyleSheet.absoluteFill, wave2Style]}>
        <Svg width={W + 60} height={H + 60} style={{ position: "absolute", left: -30, top: -30 }}>
          <Defs>
            <SvgRadialGradient id="shine2" cx="20%" cy="80%" rx="40%" ry="25%">
              <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={shineOpacity * 0.6} />
              <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
            </SvgRadialGradient>
          </Defs>
          <Ellipse
            cx={W * 0.2 + 30}
            cy={H * 0.82}
            rx={W * 0.42}
            ry={H * 0.10}
            fill="url(#shine2)"
          />
          <Path
            d={wave2Path}
            fill="#FFFFFF"
            opacity={isDark ? 0.90 : 0.86}
          />
        </Svg>
      </Animated.View>
    </View>
  );
}

export function GradientBackground({ children }: GradientBackgroundProps) {
  const { themeName } = useTheme();
  const gradientColors = GradientColors[themeName]?.background || GradientColors.dark.background;

  return (
    <LinearGradient
      colors={[...gradientColors]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={styles.container}
    >
      <WaveShapes themeName={themeName} />
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
