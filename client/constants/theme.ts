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
    text: "#1A1A1A",
    textSecondary: "#6B6B6B",
    buttonText: "#FFFFFF",
    tabIconDefault: "#6B6B6B",
    tabIconSelected: primaryColor,
    link: primaryColor,
    primary: primaryColor,
    success: successColor,
    warning: warningColor,
    error: errorColor,
    backgroundRoot: "#F8F9FA",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#F2F2F7",
    backgroundTertiary: "#E5E5EA",
    border: "#E0E0E0",
    cardBorder: "#E0E0E0",
  },
  dark: {
    text: "#ECEDEE",
    textSecondary: "#9BA1A6",
    buttonText: "#FFFFFF",
    tabIconDefault: "#9BA1A6",
    tabIconSelected: "#0A84FF",
    link: "#0A84FF",
    primary: "#0A84FF",
    success: "#30D158",
    warning: "#FFD60A",
    error: "#FF453A",
    backgroundRoot: "#000000",
    backgroundDefault: "#1C1C1E",
    backgroundSecondary: "#2C2C2E",
    backgroundTertiary: "#3A3A3C",
    border: "#38383A",
    cardBorder: "#38383A",
  },
  midnight: {
    text: "#E6EDF3",
    textSecondary: "#8B949E",
    buttonText: "#FFFFFF",
    tabIconDefault: "#8B949E",
    tabIconSelected: "#58A6FF",
    link: "#58A6FF",
    primary: "#58A6FF",
    success: "#3FB950",
    warning: "#D29922",
    error: "#F85149",
    backgroundRoot: "#0D1117",
    backgroundDefault: "#161B22",
    backgroundSecondary: "#21262D",
    backgroundTertiary: "#30363D",
    border: "#30363D",
    cardBorder: "#30363D",
  },
  ocean: {
    text: "#CCD6F6",
    textSecondary: "#8892B0",
    buttonText: "#0A192F",
    tabIconDefault: "#8892B0",
    tabIconSelected: "#64FFDA",
    link: "#64FFDA",
    primary: "#64FFDA",
    success: "#64FFDA",
    warning: "#FFD700",
    error: "#FF6B6B",
    backgroundRoot: "#0A192F",
    backgroundDefault: "#112240",
    backgroundSecondary: "#1D3461",
    backgroundTertiary: "#233554",
    border: "#233554",
    cardBorder: "#233554",
  },
  charcoal: {
    text: "#EAEAEA",
    textSecondary: "#A0A0A0",
    buttonText: "#FFFFFF",
    tabIconDefault: "#A0A0A0",
    tabIconSelected: "#E94560",
    link: "#E94560",
    primary: "#E94560",
    success: "#00D9A5",
    warning: "#FFB830",
    error: "#FF4757",
    backgroundRoot: "#1A1A2E",
    backgroundDefault: "#16213E",
    backgroundSecondary: "#0F3460",
    backgroundTertiary: "#1F4068",
    border: "#1F4068",
    cardBorder: "#1F4068",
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
