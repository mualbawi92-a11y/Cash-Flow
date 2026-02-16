import { Platform } from "react-native";

const primaryColor = "#4DAF88";
const successColor = "#10B981";
const warningColor = "#F59E0B";
const errorColor = "#EF4444";

export type ThemeName = "dark" | "light" | "midnight" | "ocean" | "charcoal";

export const ThemesList: { id: ThemeName; name: string; preview: { bg: string; accent: string } }[] = [
  { id: "dark", name: "داكن", preview: { bg: "#1B2E28", accent: "#8ECFB5" } },
  { id: "light", name: "فاتح", preview: { bg: "#F0FAF5", accent: "#4DAF88" } },
  { id: "midnight", name: "منتصف الليل", preview: { bg: "#0A1F18", accent: "#6BBF9E" } },
  { id: "ocean", name: "محيط", preview: { bg: "#102E22", accent: "#8ECFB5" } },
  { id: "charcoal", name: "فحمي", preview: { bg: "#1C2820", accent: "#A8D8C0" } },
];

export const GradientColors = {
  light: {
    background: ["#E8F5F0", "#D4EDE4", "#B8E0D0"] as const,
    header: ["#4DAF88", "#3D9A76"] as const,
    card: ["#4DAF88", "#3D9A76"] as const,
  },
  dark: {
    background: ["#1B2E28", "#243D34", "#1B2E28"] as const,
    header: ["#4DAF88", "#3D9A76"] as const,
    card: ["#4DAF88", "#3D9A76"] as const,
  },
  midnight: {
    background: ["#0A1F18", "#142E24", "#0A1F18"] as const,
    header: ["#3D9A76", "#2D7A5E"] as const,
    card: ["#3D9A76", "#2D7A5E"] as const,
  },
  ocean: {
    background: ["#102E22", "#1A4030", "#102E22"] as const,
    header: ["#4DAF88", "#3D9A76"] as const,
    card: ["#4DAF88", "#3D9A76"] as const,
  },
  charcoal: {
    background: ["#1C2820", "#263830", "#1C2820"] as const,
    header: ["#5BBF96", "#4DAF88"] as const,
    card: ["#5BBF96", "#4DAF88"] as const,
  },
};

export const Colors = {
  light: {
    text: "#1C1C1E",
    textSecondary: "#6C6C70",
    buttonText: "#FFFFFF",
    tabIconDefault: "#9CA3AF",
    tabIconSelected: primaryColor,
    link: primaryColor,
    primary: primaryColor,
    success: successColor,
    warning: warningColor,
    error: errorColor,
    backgroundRoot: "#F0FAF5",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#E8F5F0",
    backgroundTertiary: "#D4EDE4",
    border: "#B8E0D0",
    cardBorder: "#C8E8DA",
  },
  dark: {
    text: "#E0F5EC",
    textSecondary: "#9BB8A8",
    buttonText: "#FFFFFF",
    tabIconDefault: "#607870",
    tabIconSelected: "#8ECFB5",
    link: "#8ECFB5",
    primary: "#8ECFB5",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#F87171",
    backgroundRoot: "#1B2E28",
    backgroundDefault: "#243D34",
    backgroundSecondary: "#2D4A40",
    backgroundTertiary: "#36574C",
    border: "#36574C",
    cardBorder: "#36574C",
  },
  midnight: {
    text: "#D4EDE4",
    textSecondary: "#7A9E8E",
    buttonText: "#FFFFFF",
    tabIconDefault: "#506860",
    tabIconSelected: "#6BBF9E",
    link: "#6BBF9E",
    primary: "#6BBF9E",
    success: "#4ADE80",
    warning: "#F59E0B",
    error: "#FB7185",
    backgroundRoot: "#0A1F18",
    backgroundDefault: "#142E24",
    backgroundSecondary: "#1E3D30",
    backgroundTertiary: "#284C3C",
    border: "#284C3C",
    cardBorder: "#284C3C",
  },
  ocean: {
    text: "#D4EDE4",
    textSecondary: "#7A9E90",
    buttonText: "#FFFFFF",
    tabIconDefault: "#506860",
    tabIconSelected: "#8ECFB5",
    link: "#8ECFB5",
    primary: "#8ECFB5",
    success: "#5EEAD4",
    warning: "#FCD34D",
    error: "#FCA5A5",
    backgroundRoot: "#102E22",
    backgroundDefault: "#1A4030",
    backgroundSecondary: "#24503E",
    backgroundTertiary: "#2E604C",
    border: "#24503E",
    cardBorder: "#24503E",
  },
  charcoal: {
    text: "#E0F5EC",
    textSecondary: "#8EA89A",
    buttonText: "#FFFFFF",
    tabIconDefault: "#607870",
    tabIconSelected: "#A8D8C0",
    link: "#A8D8C0",
    primary: "#A8D8C0",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#FB7185",
    backgroundRoot: "#1C2820",
    backgroundDefault: "#263830",
    backgroundSecondary: "#304840",
    backgroundTertiary: "#3A5850",
    border: "#304840",
    cardBorder: "#304840",
  },
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  "2xl": 24,
  "3xl": 32,
  "4xl": 40,
  "5xl": 48,
  inputHeight: 48,
  buttonHeight: 52,
  fabSize: 56,
};

export const BorderRadius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  "2xl": 32,
  "3xl": 40,
  full: 9999,
};

export const Typography = {
  h1: {
    fontSize: 28,
    lineHeight: 34,
    fontWeight: "700" as const,
  },
  h2: {
    fontSize: 24,
    lineHeight: 30,
    fontWeight: "700" as const,
  },
  h3: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: "600" as const,
  },
  h4: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: "600" as const,
  },
  body: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "400" as const,
  },
  small: {
    fontSize: 14,
    lineHeight: 18,
    fontWeight: "400" as const,
  },
  caption: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "400" as const,
  },
  link: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: "500" as const,
  },
};

export const Fonts = Platform.select({
  ios: {
    sans: "system-ui",
    serif: "ui-serif",
    rounded: "ui-rounded",
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded:
      "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});

export const Shadows = {
  small: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  medium: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  fab: {
    shadowColor: "#4DAF88",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
};
