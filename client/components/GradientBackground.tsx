import React from "react";
import { StyleSheet, View, Dimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Defs, RadialGradient as SvgRadialGradient, Stop, Ellipse } from "react-native-svg";
import { GradientColors } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

interface GradientBackgroundProps {
  children: React.ReactNode;
}

function WavesAndShine({ themeName }: { themeName: string }) {
  const isDark = themeName !== "light";
  const waveOpacity1 = isDark ? 0.18 : 0.28;
  const waveOpacity2 = isDark ? 0.12 : 0.20;
  const waveOpacity3 = isDark ? 0.07 : 0.13;
  const shineOpacity = isDark ? 0.15 : 0.22;

  return (
    <View style={styles.wavesContainer} pointerEvents="none">
      <Svg
        width={SCREEN_WIDTH}
        height={SCREEN_HEIGHT * 0.55}
        viewBox={`0 0 ${SCREEN_WIDTH} ${SCREEN_HEIGHT * 0.55}`}
        style={styles.waveSvg}
      >
        <Defs>
          <SvgRadialGradient id="shine1" cx="75%" cy="15%" rx="55%" ry="38%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={shineOpacity} />
            <Stop offset="50%" stopColor="#FFFFFF" stopOpacity={shineOpacity * 0.25} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </SvgRadialGradient>
          <SvgRadialGradient id="shine2" cx="20%" cy="60%" rx="35%" ry="25%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={shineOpacity * 0.4} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </SvgRadialGradient>
        </Defs>

        <Ellipse
          cx={SCREEN_WIDTH * 0.75}
          cy={SCREEN_HEIGHT * 0.08}
          rx={SCREEN_WIDTH * 0.65}
          ry={SCREEN_HEIGHT * 0.18}
          fill="url(#shine1)"
        />

        <Ellipse
          cx={SCREEN_WIDTH * 0.2}
          cy={SCREEN_HEIGHT * 0.33}
          rx={SCREEN_WIDTH * 0.4}
          ry={SCREEN_HEIGHT * 0.12}
          fill="url(#shine2)"
        />

        <Path
          d={`M0,${SCREEN_HEIGHT * 0.18} C${SCREEN_WIDTH * 0.3},${SCREEN_HEIGHT * 0.10} ${SCREEN_WIDTH * 0.55},${SCREEN_HEIGHT * 0.26} ${SCREEN_WIDTH * 0.78},${SCREEN_HEIGHT * 0.15} S${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.20} ${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.20} L${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.55} L0,${SCREEN_HEIGHT * 0.55} Z`}
          fill="#FFFFFF"
          opacity={waveOpacity1}
        />

        <Path
          d={`M0,${SCREEN_HEIGHT * 0.26} C${SCREEN_WIDTH * 0.22},${SCREEN_HEIGHT * 0.32} ${SCREEN_WIDTH * 0.48},${SCREEN_HEIGHT * 0.22} ${SCREEN_WIDTH * 0.72},${SCREEN_HEIGHT * 0.28} S${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.24} ${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.24} L${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.55} L0,${SCREEN_HEIGHT * 0.55} Z`}
          fill="#FFFFFF"
          opacity={waveOpacity2}
        />

        <Path
          d={`M0,${SCREEN_HEIGHT * 0.36} C${SCREEN_WIDTH * 0.32},${SCREEN_HEIGHT * 0.30} ${SCREEN_WIDTH * 0.58},${SCREEN_HEIGHT * 0.40} ${SCREEN_WIDTH * 0.82},${SCREEN_HEIGHT * 0.33} S${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.37} ${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.37} L${SCREEN_WIDTH},${SCREEN_HEIGHT * 0.55} L0,${SCREEN_HEIGHT * 0.55} Z`}
          fill="#FFFFFF"
          opacity={waveOpacity3}
        />
      </Svg>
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
      <WavesAndShine themeName={themeName} />
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  wavesContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.55,
    overflow: "hidden",
  },
  waveSvg: {
    position: "absolute",
    top: 0,
    left: 0,
  },
});
