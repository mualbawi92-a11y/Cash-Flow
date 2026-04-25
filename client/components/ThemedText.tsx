import { Text, type TextProps, Platform } from "react-native";

import { useTheme } from "@/hooks/useTheme";
import { Typography } from "@/constants/theme";
import { useFontSettings, FONT_SIZE_SCALES, getFontName, getFontWeightStyle } from "@/contexts/FontSettingsContext";

export type ThemedTextProps = TextProps & {
  lightColor?: string;
  darkColor?: string;
  type?: "h1" | "h2" | "h3" | "h4" | "body" | "small" | "link" | "caption";
};

export function ThemedText({
  style,
  lightColor,
  darkColor,
  type = "body",
  ...rest
}: ThemedTextProps) {
  const { theme, isDark } = useTheme();
  const { fontFamily, fontSizeLevel, fontWeightLevel } = useFontSettings();

  const getColor = () => {
    if (isDark && darkColor) return darkColor;
    if (!isDark && lightColor) return lightColor;
    if (type === "link") return theme.link;
    return theme.text;
  };

  const getTypeStyle = () => {
    switch (type) {
      case "h1": return Typography.h1;
      case "h2": return Typography.h2;
      case "h3": return Typography.h3;
      case "h4": return Typography.h4;
      case "body": return Typography.body;
      case "small": return Typography.small;
      case "link": return Typography.link;
      case "caption": return Typography.small;
      default: return Typography.body;
    }
  };

  const baseStyle = getTypeStyle();
  const isHeading = ["h1", "h2", "h3", "h4"].includes(type);
  const scale = FONT_SIZE_SCALES[fontSizeLevel];
  const scaledFontSize = Math.round((baseStyle.fontSize as number) * scale);

  const headingWeight = baseStyle.fontWeight as string;
  const bodyWeight = getFontWeightStyle(fontWeightLevel);
  const appliedWeight = isHeading ? headingWeight : bodyWeight;

  const isBoldFont = appliedWeight === "700" || appliedWeight === "600";
  const fontFamilyName = Platform.OS === "web" ? undefined : getFontName(fontFamily, isBoldFont);

  const fontStyle = Platform.OS === "web"
    ? {}
    : { fontFamily: fontFamilyName };

  return (
    <Text
      style={[
        { color: getColor() },
        baseStyle,
        { fontSize: scaledFontSize, fontWeight: appliedWeight as any },
        fontStyle,
        style,
      ]}
      {...rest}
    />
  );
}
