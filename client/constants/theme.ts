import { Platform } from "react-native";

const primaryColor = "#7C3AED";
const successColor = "#10B981";
const warningColor = "#F59E0B";
const errorColor = "#EF4444";

export type ThemeName = "dark" | "light" | "midnight" | "ocean" | "charcoal";

export const ThemesList: { id: ThemeName; name: string; preview: { bg: string; accent: string } }[] = [
  { id: "dark", name: "داكن", preview: { bg: "#1E1B2E", accent: "#A78BFA" } },
  { id: "light", name: "فاتح", preview: { bg: "#F5F3FF", accent: "#7C3AED" } },
  { id: "midnight", name: "منتصف الليل", preview: { bg: "#0F0A1F", accent: "#C4B5FD" } },
  { id: "ocean", name: "محيط", preview: { bg: "#1A1040", accent: "#818CF8" } },
  { id: "charcoal", name: "فحمي", preview: { bg: "#1C1528", accent: "#DDD6FE" } },
];

export const GradientColors = {
  light: {
    background: ["#EDE9FE", "#DDD6FE", "#C4B5FD"] as const,
    header: ["#7C3AED", "#6D28D9"] as const,
    card: ["#7C3AED", "#6D28D9"] as const,
  },
  dark: {
    background: ["#1E1B2E", "#2D2640", "#1E1B2E"] as const,
    header: ["#7C3AED", "#5B21B6"] as const,
    card: ["#7C3AED", "#5B21B6"] as const,
  },
  midnight: {
    background: ["#0F0A1F", "#1A1040", "#0F0A1F"] as const,
    header: ["#6D28D9", "#4C1D95"] as const,
    card: ["#6D28D9", "#4C1D95"] as const,
  },
  ocean: {
    background: ["#1A1040", "#2E1065", "#1A1040"] as const,
    header: ["#7C3AED", "#5B21B6"] as const,
    card: ["#7C3AED", "#5B21B6"] as const,
  },
  charcoal: {
    background: ["#1C1528", "#261D38", "#1C1528"] as const,
    header: ["#8B5CF6", "#6D28D9"] as const,
    card: ["#8B5CF6", "#6D28D9"] as const,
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
    backgroundRoot: "#F5F3FF",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#F3F0FF",
    backgroundTertiary: "#EDE9FE",
    border: "#DDD6FE",
    cardBorder: "#E9E5F5",
  },
  dark: {
    text: "#EDE9FE",
    textSecondary: "#A5A0B8",
    buttonText: "#FFFFFF",
    tabIconDefault: "#6B6580",
    tabIconSelected: "#A78BFA",
    link: "#A78BFA",
    primary: "#A78BFA",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#F87171",
    backgroundRoot: "#1E1B2E",
    backgroundDefault: "#28243A",
    backgroundSecondary: "#332E48",
    backgroundTertiary: "#3E3856",
    border: "#3E3856",
    cardBorder: "#3E3856",
  },
  midnight: {
    text: "#E0DAFB",
    textSecondary: "#8B84A8",
    buttonText: "#FFFFFF",
    tabIconDefault: "#5E5680",
    tabIconSelected: "#C4B5FD",
    link: "#C4B5FD",
    primary: "#C4B5FD",
    success: "#4ADE80",
    warning: "#F59E0B",
    error: "#FB7185",
    backgroundRoot: "#0F0A1F",
    backgroundDefault: "#181230",
    backgroundSecondary: "#221A40",
    backgroundTertiary: "#2E2450",
    border: "#2E2450",
    cardBorder: "#2E2450",
  },
  ocean: {
    text: "#DDD6FE",
    textSecondary: "#8B84B0",
    buttonText: "#FFFFFF",
    tabIconDefault: "#5E5688",
    tabIconSelected: "#818CF8",
    link: "#818CF8",
    primary: "#818CF8",
    success: "#5EEAD4",
    warning: "#FCD34D",
    error: "#FCA5A5",
    backgroundRoot: "#1A1040",
    backgroundDefault: "#221650",
    backgroundSecondary: "#2C1E60",
    backgroundTertiary: "#362870",
    border: "#2C1E60",
    cardBorder: "#2C1E60",
  },
  charcoal: {
    text: "#EDE9FE",
    textSecondary: "#9890B0",
    buttonText: "#FFFFFF",
    tabIconDefault: "#6B6080",
    tabIconSelected: "#DDD6FE",
    link: "#DDD6FE",
    primary: "#DDD6FE",
    success: "#34D399",
    warning: "#FBBF24",
    error: "#FB7185",
    backgroundRoot: "#1C1528",
    backgroundDefault: "#261D38",
    backgroundSecondary: "#302648",
    backgroundTertiary: "#3A3058",
    border: "#302648",
    cardBorder: "#302648",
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
    shadowColor: "#7C3AED",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
};
