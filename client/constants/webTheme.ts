import { Platform } from "react-native";

export const WebColors = {
  primary: "#0C7A66",
  primaryLight: "#10A688",
  primaryDark: "#095E4F",
  primarySoft: "rgba(12,122,102,0.10)",
  accent: {
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
    info: "#3B82F6",
  },
  background: {
    page: "#F2F7F5",
    start: "#EBF4F1",
    end: "#D8EDEA",
  },
  glass: {
    background: "rgba(255,255,255,0.96)",
    backgroundDark: "#ffffff",
    border: "rgba(12,122,102,0.10)",
    borderDark: "rgba(12,122,102,0.20)",
  },
  text: {
    primary: "#1A2E28",
    secondary: "#4A6B65",
    muted: "#8AADA8",
    onDark: "#FFFFFF",
  },
  sidebar: {
    top: "#0C7A66",
    mid: "#095E4F",
    bottom: "#063D33",
    activeItem: "rgba(255,255,255,0.16)",
    hoverItem: "rgba(255,255,255,0.08)",
    text: "rgba(255,255,255,0.88)",
    textMuted: "rgba(255,255,255,0.50)",
    border: "rgba(255,255,255,0.12)",
  },
  header: {
    background: "#ffffff",
    border: "#E0EDEA",
    text: "#1A2E28",
    subText: "#4A6B65",
  },
  stat: {
    income: { bg: "#E6F7F3", icon: "#10B981", text: "#065F46", border: "rgba(16,185,129,0.15)" },
    expense: { bg: "#FEF2F2", icon: "#EF4444", text: "#991B1B", border: "rgba(239,68,68,0.15)" },
    commEarned: { bg: "#E6F4F1", icon: "#0C7A66", text: "#065F46", border: "rgba(12,122,102,0.15)" },
    commPaid: { bg: "#FFFBEB", icon: "#F59E0B", text: "#92400E", border: "rgba(245,158,11,0.15)" },
    transfers: { bg: "#EFF6FF", icon: "#3B82F6", text: "#1E40AF", border: "rgba(59,130,246,0.15)" },
    deposits: { bg: "#F5F3FF", icon: "#8B5CF6", text: "#5B21B6", border: "rgba(139,92,246,0.15)" },
  },
};

export const WebSpacing = {
  sidebarWidth: 240,
  headerHeight: 60,
  pageHorizontalPadding: 36,
  pageVerticalPadding: 28,
  cardGap: 18,
  sectionGap: 32,
};

export const WebBorderRadius = {
  card: 14,
  button: 10,
  input: 9,
  badge: 6,
  icon: 10,
};

export const WebShadows = {
  card: Platform.OS === "web"
    ? { boxShadow: "0 2px 10px rgba(12,122,102,0.07)" }
    : {},
  cardHover: Platform.OS === "web"
    ? { boxShadow: "0 8px 28px rgba(12,122,102,0.14)" }
    : {},
  header: Platform.OS === "web"
    ? { boxShadow: "0 1px 6px rgba(0,0,0,0.06)" }
    : {},
  sidebar: Platform.OS === "web"
    ? { boxShadow: "-2px 0 18px rgba(0,0,0,0.10)" }
    : {},
};

export const WebTypography = {
  pageTitle: {
    fontSize: 26,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#1A2E28",
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#1A2E28",
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "600" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#1A2E28",
  },
  body: {
    fontSize: 14,
    fontWeight: "400" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#4A6B65",
  },
  caption: {
    fontSize: 12,
    fontWeight: "400" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#8AADA8",
  },
  balance: {
    fontSize: 38,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
    color: "#ffffff",
  },
};

export const isWeb = Platform.OS === "web";
