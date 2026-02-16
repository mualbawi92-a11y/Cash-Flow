import { Platform } from "react-native";

const primaryColor = "#0066FF";
const successColor = "#00C853";
const warningColor = "#FFB300";
const errorColor = "#FF3B30";

export type ThemeName = "dark" | "light" | "midnight" | "ocean" | "charcoal";

export const ThemesList: { id: ThemeName; name: string; preview: { bg: string; accent: string } }[] = [
  { id: "dark", name: "داكن", preview: { bg: "#000000", accent: "#0A84FF" } },
  { id: "light", name: "فاتح", preview: { bg: "#F8F9FA", accent: "#0066FF" } },
  { id: "midnight", name: "منتصف الليل", preview: { bg: "#0D1117", accent: "#58A6FF" } },
  { id: "ocean", name: "محيط", preview: { bg: "#0A192F", accent: "#64FFDA" } },
  { id: "charcoal", name: "فحمي", preview: { bg: "#1A1A2E", accent: "#E94560" } },
];

export const Colors = {
  light: {
    text: "#1C1C1E",
    textSecondary: "#6C6C70",
    buttonText: "#FFFFFF",
    tabIconDefault: "#6C6C70",
    tabIconSelected: primaryColor,
    link: primaryColor,
    primary: primaryColor,
    success: successColor,
    warning: warningColor,
    error: errorColor,
    backgroundRoot: "#F5F5F7",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#F0F0F5",
    backgroundTertiary: "#E8E8ED",
    border: "#D6D6DB",
    cardBorder: "#E0E0E5",
  },
  dark: {
    text: "#E8E8ED",
    textSecondary: "#8E8E93",
    buttonText: "#FFFFFF",
    tabIconDefault: "#8E8E93",
    tabIconSelected: "#3B82F6",
    link: "#3B82F6",
    primary: "#3B82F6",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#F87171",
    backgroundRoot: "#09090B",
    backgroundDefault: "#18181B",
    backgroundSecondary: "#27272A",
    backgroundTertiary: "#3F3F46",
    border: "#2E2E33",
    cardBorder: "#2E2E33",
  },
  midnight: {
    text: "#D4DCE8",
    textSecondary: "#7B8794",
    buttonText: "#FFFFFF",
    tabIconDefault: "#7B8794",
    tabIconSelected: "#60A5FA",
    link: "#60A5FA",
    primary: "#60A5FA",
    success: "#4ADE80",
    warning: "#F59E0B",
    error: "#FB7185",
    backgroundRoot: "#0D1117",
    backgroundDefault: "#151B24",
    backgroundSecondary: "#1E2630",
    backgroundTertiary: "#2A3340",
    border: "#253040",
    cardBorder: "#253040",
  },
  ocean: {
    text: "#C5D0E6",
    textSecondary: "#7B8BA8",
    buttonText: "#0A192F",
    tabIconDefault: "#7B8BA8",
    tabIconSelected: "#5EEAD4",
    link: "#5EEAD4",
    primary: "#5EEAD4",
    success: "#5EEAD4",
    warning: "#FCD34D",
    error: "#FCA5A5",
    backgroundRoot: "#0B1929",
    backgroundDefault: "#0F2137",
    backgroundSecondary: "#172D4A",
    backgroundTertiary: "#1E3A5F",
    border: "#1C3550",
    cardBorder: "#1C3550",
  },
  charcoal: {
    text: "#E0E0E5",
    textSecondary: "#9090A0",
    buttonText: "#FFFFFF",
    tabIconDefault: "#9090A0",
    tabIconSelected: "#F472B6",
    link: "#F472B6",
    primary: "#F472B6",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#FB7185",
    backgroundRoot: "#16162A",
    backgroundDefault: "#1C1E36",
    backgroundSecondary: "#252848",
    backgroundTertiary: "#30345A",
    border: "#2A2D50",
    cardBorder: "#2A2D50",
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
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
};
