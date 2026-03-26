import { Platform } from "react-native";

const primaryColor = "#00A68A";
const successColor = "#00D4A8";
const warningColor = "#FFB347";
const errorColor = "#FF6B6B";

export type ThemeName = "dark" | "light" | "midnight" | "ocean" | "charcoal";

export const ThemesList: { id: ThemeName; name: string; preview: { bg: string; accent: string } }[] = [
  { id: "dark", name: "داكن", preview: { bg: "#003A2D", accent: "#00C9A7" } },
  { id: "light", name: "فاتح", preview: { bg: "#E0F5F0", accent: "#00896F" } },
  { id: "midnight", name: "منتصف الليل", preview: { bg: "#001E17", accent: "#00B894" } },
  { id: "ocean", name: "محيط", preview: { bg: "#002E25", accent: "#00C9A7" } },
  { id: "charcoal", name: "فحمي", preview: { bg: "#1A2E28", accent: "#00B894" } },
];

export const GradientColors = {
  light: {
    background: ["#5EC4B6", "#2A9A8A", "#007A6A"] as const,
    header: ["#00A68A", "#007A65"] as const,
    card: ["#00A68A", "#007A65"] as const,
  },
  dark: {
    background: ["#009584", "#005048", "#002420"] as const,
    header: ["#00A68A", "#007A65"] as const,
    card: ["#00A68A", "#007A65"] as const,
  },
  midnight: {
    background: ["#007A6C", "#003F38", "#001C18"] as const,
    header: ["#00896F", "#006650"] as const,
    card: ["#00896F", "#006650"] as const,
  },
  ocean: {
    background: ["#00A090", "#00584C", "#002820"] as const,
    header: ["#00A68A", "#007A65"] as const,
    card: ["#00A68A", "#007A65"] as const,
  },
  charcoal: {
    background: ["#3A6058", "#1C3832", "#0A1E18"] as const,
    header: ["#00B894", "#008A6E"] as const,
    card: ["#00B894", "#008A6E"] as const,
  },
};

export const Colors = {
  light: {
    text: "#0A2E26",
    textSecondary: "#3D7268",
    buttonText: "#FFFFFF",
    tabIconDefault: "#7AB8AD",
    tabIconSelected: "#00896F",
    link: "#00896F",
    primary: "#00896F",
    success: "#00A68A",
    warning: warningColor,
    error: errorColor,
    backgroundRoot: "#E8F8F4",
    backgroundDefault: "#FFFFFF",
    backgroundSecondary: "#D0EFE8",
    backgroundTertiary: "#B8E5DC",
    border: "#98D5CA",
    cardBorder: "#A8DDCF",
  },
  dark: {
    text: "#E0FAF5",
    textSecondary: "#7ABFB4",
    buttonText: "#FFFFFF",
    tabIconDefault: "#3A7068",
    tabIconSelected: "#00C9A7",
    link: "#00C9A7",
    primary: "#00C9A7",
    success: "#00D4A8",
    warning: "#FFB347",
    error: "#FF6B6B",
    backgroundRoot: "#002920",
    backgroundDefault: "#003A2D",
    backgroundSecondary: "#004A3A",
    backgroundTertiary: "#005A48",
    border: "#005040",
    cardBorder: "#005848",
  },
  midnight: {
    text: "#D0F5EC",
    textSecondary: "#5A9E90",
    buttonText: "#FFFFFF",
    tabIconDefault: "#2A5E56",
    tabIconSelected: "#00B894",
    link: "#00B894",
    primary: "#00B894",
    success: "#00D4A8",
    warning: "#FFB347",
    error: "#FF6B6B",
    backgroundRoot: "#001510",
    backgroundDefault: "#002018",
    backgroundSecondary: "#002D22",
    backgroundTertiary: "#003A2C",
    border: "#003028",
    cardBorder: "#003830",
  },
  ocean: {
    text: "#D0F5EC",
    textSecondary: "#5AB5A8",
    buttonText: "#FFFFFF",
    tabIconDefault: "#3A7870",
    tabIconSelected: "#00C9A7",
    link: "#00C9A7",
    primary: "#00C9A7",
    success: "#00D4A8",
    warning: "#FFB347",
    error: "#FF6B6B",
    backgroundRoot: "#001C18",
    backgroundDefault: "#002E25",
    backgroundSecondary: "#003D30",
    backgroundTertiary: "#004C3C",
    border: "#004038",
    cardBorder: "#004840",
  },
  charcoal: {
    text: "#D8F0E8",
    textSecondary: "#6A9E90",
    buttonText: "#FFFFFF",
    tabIconDefault: "#3A5850",
    tabIconSelected: "#00B894",
    link: "#00B894",
    primary: "#00B894",
    success: "#00D4A8",
    warning: "#FFB347",
    error: "#FF6B6B",
    backgroundRoot: "#081410",
    backgroundDefault: "#102218",
    backgroundSecondary: "#1A3028",
    backgroundTertiary: "#223C30",
    border: "#1E3428",
    cardBorder: "#243C30",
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
  inputHeight: 44,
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
    shadowColor: "#00A68A",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
};
