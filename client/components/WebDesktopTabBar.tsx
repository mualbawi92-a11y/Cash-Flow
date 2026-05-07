import React, { useEffect, useState } from "react";
import {
  View,
  Pressable,
  StyleSheet,
  Platform,
  Image,
} from "react-native";
import { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { BlurView } from "expo-blur";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { getSettings } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { usePairRequests } from "@/contexts/PairRequestsContext";

export const DESKTOP_SIDEBAR_WIDTH = 220;
export const DESKTOP_HEADER_HEIGHT = 60;

const SIDEBAR_TOP = "#0C7A66";
const SIDEBAR_MID = "#095E4F";
const SIDEBAR_BOT = "#063D33";
const SIDEBAR_ACTIVE_BG = "rgba(255,255,255,0.15)";
const SIDEBAR_HOVER_BG = "rgba(255,255,255,0.07)";

type TabItem = {
  name: string;
  icon: keyof typeof Feather.glyphMap;
  label: string;
};

const TAB_ITEMS: TabItem[] = [
  { name: "DashboardTab", icon: "home", label: "الرئيسية" },
  { name: "AccountsTab", icon: "bar-chart-2", label: "أرصدة الحسابات" },
  { name: "TransactionsTab", icon: "list", label: "المعاملات" },
  { name: "TransfersTab", icon: "send", label: "الحوالات" },
  { name: "BankDepositsTab", icon: "credit-card", label: "الإيداعات البنكية" },
  { name: "JournalEntriesTab", icon: "book-open", label: "القيود" },
  { name: "NetworkTab", icon: "wifi", label: "شبكة الوكلاء" },
  { name: "SettingsTab", icon: "settings", label: "الإعدادات" },
];

interface WebDesktopTabBarProps extends BottomTabBarProps {
  isDesktop: boolean;
}

export function WebDesktopTabBar(props: WebDesktopTabBarProps) {
  const { state, navigation, isDesktop } = props;
  const { theme, isDark } = useTheme();
  const { pendingPairRequestCount } = usePairRequests();
  const [companyName, setCompanyName] = useState("محاسب");
  const [companyLogo, setCompanyLogo] = useState<string | undefined>();

  useEffect(() => {
    getSettings().then((s) => {
      setCompanyName(s.company?.name || "محاسب");
      setCompanyLogo(s.company?.logo);
    });
  }, []);

  if (!isDesktop) {
    return null;
  }

  const activeRouteName = state.routes[state.index]?.name;

  const fixedStyle: any = { position: "fixed" };

  return (
    <>
      {/* ─── Header ─── */}
      <View
        style={[
          styles.header,
          fixedStyle,
          {
            backgroundColor: isDark ? theme.card : "#ffffff",
            borderBottomColor: isDark ? theme.border : "#e5e7eb",
          },
        ]}
      >
        {/* Left: icons */}
        <View style={styles.headerLeft}>
          <View style={[styles.headerAvatar, { backgroundColor: isDark ? "rgba(255,255,255,0.08)" : "#f0faf8" }]}>
            <Feather name="user" size={16} color={isDark ? theme.text : SIDEBAR_TOP} />
          </View>
        </View>

        {/* Center: welcome */}
        <View style={styles.headerCenter}>
          <ThemedText style={styles.headerWelcome} numberOfLines={1}>
            {companyName} - يرحب بكم
          </ThemedText>
        </View>

        {/* Right: logo + name */}
        <View style={styles.headerRight}>
          <View style={styles.headerBrandInfo}>
            <ThemedText style={[styles.headerBrandName, { color: SIDEBAR_TOP }]} numberOfLines={1}>
              {companyName}
            </ThemedText>
            <ThemedText style={[styles.headerBrandSub, { color: theme.textSecondary }]}>
              نظام المحاسبة
            </ThemedText>
          </View>
          {companyLogo ? (
            <Image source={{ uri: companyLogo }} style={styles.headerLogoImg} resizeMode="contain" />
          ) : (
            <View style={[styles.headerLogoBox, { backgroundColor: SIDEBAR_TOP }]}>
              <ThemedText style={styles.headerLogoLetter}>
                {companyName.charAt(0)}
              </ThemedText>
            </View>
          )}
        </View>
      </View>

      {/* ─── Sidebar ─── */}
      <View style={[styles.sidebar, fixedStyle]}>
        <LinearGradient
          colors={[SIDEBAR_TOP, SIDEBAR_MID, SIDEBAR_BOT]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={StyleSheet.absoluteFill}
        />

        {/* Nav items */}
        <View style={styles.navList}>
          {TAB_ITEMS.map((item) => {
            const isFocused = activeRouteName === item.name;
            return (
              <Pressable
                key={item.name}
                onPress={() => navigation.navigate(item.name)}
                style={({ pressed }) => [
                  styles.navItem,
                  isFocused && styles.navItemActive,
                  pressed && !isFocused && { backgroundColor: SIDEBAR_HOVER_BG },
                ]}
              >
                {isFocused && <View style={styles.activeBar} />}
                <View style={styles.navItemInner}>
                  {/* Arrow indicator */}
                  <Feather
                    name="chevron-left"
                    size={13}
                    color={isFocused ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.3)"}
                  />
                  {/* Label */}
                  <ThemedText
                    style={[
                      styles.navLabel,
                      { color: isFocused ? "#ffffff" : "rgba(255,255,255,0.78)" },
                      isFocused && styles.navLabelActive,
                    ]}
                  >
                    {item.label}
                  </ThemedText>
                  {/* Icon box */}
                  <View style={styles.navIconWrapper}>
                    <View
                      style={[
                        styles.navIconBox,
                        { backgroundColor: isFocused ? "rgba(255,255,255,0.22)" : "rgba(255,255,255,0.09)" },
                      ]}
                    >
                      <Feather
                        name={item.icon}
                        size={17}
                        color={isFocused ? "#ffffff" : "rgba(255,255,255,0.72)"}
                      />
                    </View>
                    {item.name === "NetworkTab" && pendingPairRequestCount > 0 ? (
                      <View style={styles.sidebarBadge}>
                        <ThemedText style={styles.sidebarBadgeText}>
                          {pendingPairRequestCount > 9 ? "9+" : String(pendingPairRequestCount)}
                        </ThemedText>
                      </View>
                    ) : null}
                  </View>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Footer */}
        <View style={styles.sidebarFooter}>
          <View style={styles.footerDivider} />
          <ThemedText style={styles.footerText}>محاسب v1.0</ThemedText>
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  /* Header */
  header: {
    top: 0,
    left: 0,
    right: DESKTOP_SIDEBAR_WIDTH,
    height: DESKTOP_HEADER_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    borderBottomWidth: 1,
    zIndex: 1000,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.07,
    shadowRadius: 4,
    elevation: 3,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
    minWidth: 80,
  },
  headerAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 12,
  },
  headerWelcome: {
    fontSize: 13,
    fontWeight: "500",
    opacity: 0.75,
    textAlign: "center",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minWidth: 150,
    justifyContent: "flex-end",
  },
  headerBrandInfo: {
    alignItems: "flex-end",
  },
  headerBrandName: {
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right",
  },
  headerBrandSub: {
    fontSize: 10,
    textAlign: "right",
  },
  headerLogoImg: {
    width: 38,
    height: 38,
    borderRadius: 9,
  },
  headerLogoBox: {
    width: 38,
    height: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  headerLogoLetter: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },

  /* Sidebar */
  sidebar: {
    top: 0,
    right: 0,
    bottom: 0,
    width: DESKTOP_SIDEBAR_WIDTH,
    zIndex: 1000,
    overflow: "hidden",
  },
  navList: {
    paddingTop: DESKTOP_HEADER_HEIGHT + 10,
    paddingHorizontal: 8,
    flex: 1,
  },
  navItem: {
    height: 50,
    borderRadius: 10,
    marginVertical: 2,
    overflow: "hidden",
    justifyContent: "center",
  },
  navItemActive: {
    backgroundColor: SIDEBAR_ACTIVE_BG,
  },
  activeBar: {
    position: "absolute",
    right: 0,
    top: 8,
    bottom: 8,
    width: 3,
    borderRadius: 2,
    backgroundColor: "#ffffff",
  },
  navItemInner: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    gap: 7,
  },
  navLabel: {
    flex: 1,
    fontSize: 13,
    textAlign: "right",
  },
  navLabelActive: {
    fontWeight: "700",
  },
  navIconWrapper: {
    position: "relative",
  },
  navIconBox: {
    width: 34,
    height: 34,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  sidebarBadge: {
    position: "absolute",
    top: -4,
    left: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#E53E3E",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  sidebarBadgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
  sidebarFooter: {
    paddingHorizontal: 10,
    paddingBottom: 18,
  },
  footerDivider: {
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
    marginBottom: 10,
  },
  footerText: {
    color: "rgba(255,255,255,0.40)",
    fontSize: 11,
    textAlign: "center",
  },
});
