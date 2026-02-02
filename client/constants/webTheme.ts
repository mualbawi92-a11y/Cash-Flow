import { Platform } from "react-native";

export const WebColors = {
  primary: "#1E3A8A",
  primaryLight: "#3B82F6",
  accent: {
    success: "#10B981",
    warning: "#F59E0B",
    error: "#EF4444",
  },
  background: {
    gradient: ["#F9FAFB", "#E5E7EB"],
    start: "#F9FAFB",
    end: "#E5E7EB",
  },
  glass: {
    background: "rgba(255, 255, 255, 0.7)",
    backgroundDark: "rgba(255, 255, 255, 0.85)",
    border: "rgba(255, 255, 255, 0.5)",
    borderDark: "rgba(255, 255, 255, 0.8)",
  },
  text: {
    primary: "#111827",
    secondary: "#6B7280",
    muted: "#9CA3AF",
  },
  sidebar: {
    background: "#FFFFFF",
    activeItem: "rgba(30, 58, 138, 0.1)",
    hoverItem: "rgba(30, 58, 138, 0.05)",
  },
};

export const WebSpacing = {
  sidebarWidth: 280,
  pageHorizontalPadding: 60,
  pageVerticalPadding: 40,
  cardGap: 24,
  sectionGap: 40,
};

export const WebBorderRadius = {
  card: 16,
  button: 12,
  input: 10,
  badge: 8,
};

export const WebShadows = {
  glass: {
    boxShadow: "0 8px 32px rgba(31, 38, 135, 0.15)",
  },
  sidebar: {
    boxShadow: "4px 0 24px rgba(0, 0, 0, 0.08)",
  },
  card: {
    boxShadow: "0 4px 16px rgba(0, 0, 0, 0.08)",
  },
  cardHover: {
    boxShadow: "0 12px 40px rgba(0, 0, 0, 0.12)",
  },
};

export const WebTypography = {
  pageTitle: {
    fontSize: 36,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
  sectionHeading: {
    fontSize: 24,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "600" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
  body: {
    fontSize: 16,
    fontWeight: "400" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
  caption: {
    fontSize: 14,
    fontWeight: "400" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
  balance: {
    fontSize: 48,
    fontWeight: "700" as const,
    fontFamily: Platform.OS === "web" ? "'Tajawal', sans-serif" : undefined,
  },
};

export const isWeb = Platform.OS === "web";
