import React, { useEffect, useState } from "react";
import { View, Text, Pressable, StyleSheet, Platform, Image } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Feather } from "@expo/vector-icons";
import { WebColors, WebSpacing } from "../../constants/webTheme";
import { getSettings } from "../../lib/storage";

type SidebarItem = {
  key: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
};

const sidebarItems: SidebarItem[] = [
  { key: "Dashboard", label: "الرئيسية", icon: "home" },
  { key: "Accounts", label: "إدارة الحسابات", icon: "users" },
  { key: "Transfers", label: "الحوالات", icon: "send" },
  { key: "BankDeposits", label: "الإيداعات البنكية", icon: "credit-card" },
  { key: "CurrencyExchange", label: "صرف العملات", icon: "repeat" },
  { key: "CashTransactions", label: "القبض والصرف", icon: "dollar-sign" },
  { key: "JournalEntries", label: "القيود المحاسبية", icon: "book-open" },
  { key: "TrialBalance", label: "ميزان المراجعة", icon: "sliders" },
];

const settingsItem: SidebarItem = { key: "Settings", label: "الإعدادات", icon: "settings" };

type Props = {
  activeTab: string;
  onTabChange: (tab: string) => void;
};

function NavItem({ item, isActive, onPress }: { item: SidebarItem; isActive: boolean; onPress: () => void }) {
  const [hovered, setHovered] = useState(false);

  return (
    <Pressable
      style={[
        styles.navItem,
        isActive && styles.navItemActive,
        hovered && !isActive && styles.navItemHover,
      ]}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
    >
      {isActive && <View style={styles.activeBar} />}
      <View style={[styles.iconBox, isActive && styles.iconBoxActive]}>
        <Feather
          name={item.icon}
          size={17}
          color={isActive ? "#ffffff" : WebColors.sidebar.text}
        />
      </View>
      <Text style={[styles.navLabel, isActive && styles.navLabelActive]}>
        {item.label}
      </Text>
      <Feather
        name="chevron-left"
        size={13}
        color={isActive ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.30)"}
      />
    </Pressable>
  );
}

export function WebSidebar({ activeTab, onTabChange }: Props) {
  const [companyName, setCompanyName] = useState("Smart Ledger");
  const [companyLogo, setCompanyLogo] = useState<string | undefined>();

  useEffect(() => {
    getSettings().then((s) => {
      setCompanyName(s.company?.name || "Smart Ledger");
      setCompanyLogo(s.company?.logo);
    });
  }, []);

  if (Platform.OS !== "web") return null;

  return (
    <View style={styles.sidebar}>
      <LinearGradient
        colors={[WebColors.sidebar.top, WebColors.sidebar.mid, WebColors.sidebar.bottom]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Logo area */}
      <View style={styles.logoArea}>
        {companyLogo ? (
          <Image source={{ uri: companyLogo }} style={styles.logoImg} resizeMode="contain" />
        ) : (
          <Image source={require("../../../assets/images/icon.png")} style={styles.logoImg} resizeMode="contain" />
        )}
        <View style={styles.logoTextArea}>
          <Text style={styles.logoName} numberOfLines={1}>{companyName}</Text>
          <Text style={styles.logoSub}>نظام المحاسبة</Text>
        </View>
      </View>

      <View style={styles.divider} />

      {/* Nav items */}
      <View style={styles.nav}>
        {sidebarItems.map((item) => (
          <NavItem
            key={item.key}
            item={item}
            isActive={activeTab === item.key}
            onPress={() => onTabChange(item.key)}
          />
        ))}
      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.divider} />
        <NavItem
          item={settingsItem}
          isActive={activeTab === "Settings"}
          onPress={() => onTabChange("Settings")}
        />
        <Text style={styles.footerText}>Smart Ledger v1.0</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: WebSpacing.sidebarWidth,
    position: "fixed" as any,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 200,
    overflow: "hidden",
    ...(Platform.OS === "web" ? { boxShadow: "-2px 0 18px rgba(0,0,0,0.10)" } : {}),
  },
  logoArea: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 20,
    paddingBottom: 16,
  },
  logoIconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.18)",
    alignItems: "center",
    justifyContent: "center",
  },
  logoImg: {
    width: 42,
    height: 42,
    borderRadius: 10,
  },
  logoTextArea: {
    flex: 1,
    alignItems: "flex-end",
  },
  logoName: {
    fontSize: 15,
    fontWeight: "700",
    color: "#ffffff",
    textAlign: "right",
  },
  logoSub: {
    fontSize: 11,
    color: WebColors.sidebar.textMuted,
    textAlign: "right",
  },
  divider: {
    height: 1,
    backgroundColor: WebColors.sidebar.border,
    marginHorizontal: 16,
    marginVertical: 8,
  },
  nav: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 4,
    gap: 2,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 10,
    position: "relative",
    overflow: "hidden",
  },
  navItemActive: {
    backgroundColor: WebColors.sidebar.activeItem,
  },
  navItemHover: {
    backgroundColor: WebColors.sidebar.hoverItem,
  },
  activeBar: {
    position: "absolute",
    right: 0,
    top: 6,
    bottom: 6,
    width: 3,
    borderRadius: 2,
    backgroundColor: "#ffffff",
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.10)",
  },
  iconBoxActive: {
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  navLabel: {
    flex: 1,
    fontSize: 13,
    color: WebColors.sidebar.text,
    textAlign: "right",
    fontWeight: "400",
  },
  navLabelActive: {
    fontWeight: "700",
    color: "#ffffff",
  },
  footer: {
    paddingHorizontal: 8,
    paddingBottom: 16,
  },
  footerText: {
    fontSize: 11,
    color: WebColors.sidebar.textMuted,
    textAlign: "center",
    paddingTop: 8,
  },
});
