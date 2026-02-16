import React from "react";
import { StyleSheet, View, Dimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path, Defs, RadialGradient as SvgRadialGradient, Stop, Ellipse } from "react-native-svg";
import { GradientColors } from "@/constants/theme";
import { useTheme } from "@/hooks/useTheme";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

interface GradientBackgroundProps {
  children: React.ReactNode;
}

function WavesAndShine({ themeName }: { themeName: string }) {
  const isDark = themeName !== "light";
  const waveOpacity1 = isDark ? 0.15 : 0.25;
  const waveOpacity2 = isDark ? 0.1 : 0.18;
  const waveOpacity3 = isDark ? 0.08 : 0.12;
  const shineOpacity = isDark ? 0.12 : 0.2;

  return (
    <View style={styles.wavesContainer} pointerEvents="none">
      <Svg
        width={SCREEN_WIDTH}
        height={360}
        viewBox={`0 0 ${SCREEN_WIDTH} 360`}
        style={styles.waveSvg}
      >
        <Defs>
          <SvgRadialGradient id="shine" cx="30%" cy="20%" rx="50%" ry="40%">
            <Stop offset="0%" stopColor="#FFFFFF" stopOpacity={shineOpacity} />
            <Stop offset="60%" stopColor="#FFFFFF" stopOpacity={shineOpacity * 0.3} />
            <Stop offset="100%" stopColor="#FFFFFF" stopOpacity={0} />
          </SvgRadialGradient>
        </Defs>

        <Ellipse
          cx={SCREEN_WIDTH * 0.3}
          cy={80}
          rx={SCREEN_WIDTH * 0.6}
          ry={140}
          fill="url(#shine)"
        />

        <Path
          d={`M0,140 C${SCREEN_WIDTH * 0.25},100 ${SCREEN_WIDTH * 0.5},180 ${SCREEN_WIDTH * 0.75},120 S${SCREEN_WIDTH},160 ${SCREEN_WIDTH},160 L${SCREEN_WIDTH},360 L0,360 Z`}
          fill="#FFFFFF"
          opacity={waveOpacity1}
        />

        <Path
          d={`M0,180 C${SCREEN_WIDTH * 0.2},220 ${SCREEN_WIDTH * 0.45},160 ${SCREEN_WIDTH * 0.7},200 S${SCREEN_WIDTH},180 ${SCREEN_WIDTH},180 L${SCREEN_WIDTH},360 L0,360 Z`}
          fill="#FFFFFF"
          opacity={waveOpacity2}
        />

        <Path
          d={`M0,240 C${SCREEN_WIDTH * 0.3},210 ${SCREEN_WIDTH * 0.55},270 ${SCREEN_WIDTH * 0.8},230 S${SCREEN_WIDTH},250 ${SCREEN_WIDTH},250 L${SCREEN_WIDTH},360 L0,360 Z`}
          fill="#FFFFFF"
          opacity={waveOpacity3}
        />
      </Svg>

      <View style={[styles.shineOverlay, { opacity: shineOpacity * 0.5 }]}>
        <LinearGradient
          colors={["rgba(255,255,255,0.15)", "rgba(255,255,255,0.02)", "transparent"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.shineDiagonal}
        />
      </View>
    </View>
  );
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
    height: 360,
    overflow: "hidden",
  },
  waveSvg: {
    position: "absolute",
    top: 0,
    left: 0,
  },
  shineOverlay: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: 200,
  },
  shineDiagonal: {
    flex: 1,
    borderBottomLeftRadius: 100,
    borderBottomRightRadius: 60,
  },
});
