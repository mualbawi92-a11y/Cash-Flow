import React, { useState } from "react";
import {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";

type SidebarItem = {
  key: string;
  label: string;
  icon: keyof typeof Feather.glyphMap;
};

const sidebarItems: SidebarItem[] = [
  { key: "Dashboard", label: "لوحة التحكم", icon: "home" },
  { key: "Accounts", label: "الحسابات", icon: "users" },
  { key: "Transfers", label: "الحوالات", icon: "send" },
  { key: "BankDeposits", label: "الإيداعات", icon: "credit-card" },
  { key: "CurrencyExchange", label: "صرف العملات", icon: "repeat" },
  { key: "CashTransactions", label: "القبض والصرف", icon: "dollar-sign" },
  { key: "JournalEntries", label: "القيود", icon: "book" },
];

type Props = {
  activeTab: string;
  onTabChange: (tab: string) => void;
};

function NavItem({ 
  item, 
  isActive, 
  onPress 
}: { 
  item: SidebarItem; 
  isActive: boolean; 
  onPress: () => void;
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <Pressable
      style={[
        styles.navItem,
        isActive && styles.navItemActive,
        isHovered && !isActive && styles.navItemHover,
      ]}
      onPress={onPress}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <Feather
        name={item.icon}
        size={20}
        color={isActive ? WebColors.primary : WebColors.text.secondary}
      />
      <Text
        style={[
          styles.navLabel,
          isActive && styles.navLabelActive,
        ]}
      >
        {item.label}
      </Text>
    </Pressable>
  );
}

export function WebSidebar({ activeTab, onTabChange }: Props) {
  const [settingsHovered, setSettingsHovered] = useState(false);

  if (Platform.OS !== "web") return null;

  return (
    <View style={styles.sidebar}>
      <View style={styles.logoContainer}>
        <View style={styles.logoIcon}>
          <Feather name="briefcase" size={28} color="#FFFFFF" />
        </View>
        <Text style={styles.logoText}>محاسب</Text>
      </View>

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

      <View style={styles.footer}>
        <Pressable
          style={[
            styles.navItem,
            settingsHovered && styles.navItemHover,
          ]}
          onHoverIn={() => setSettingsHovered(true)}
          onHoverOut={() => setSettingsHovered(false)}
        >
          <Feather name="settings" size={20} color={WebColors.text.secondary} />
          <Text style={styles.navLabel}>الإعدادات</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: WebSpacing.sidebarWidth,
    backgroundColor: WebColors.sidebar.background,
    borderLeftWidth: 1,
    borderLeftColor: "rgba(0, 0, 0, 0.08)",
    paddingVertical: 24,
    paddingHorizontal: 16,
    position: "fixed" as any,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 100,
    ...(Platform.OS === "web" ? { boxShadow: "-4px 0 24px rgba(0, 0, 0, 0.08)" } : {}),
  },
  logoContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 12,
    marginBottom: 40,
  },
  logoIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: WebColors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  logoText: {
    ...WebTypography.sectionHeading,
    color: WebColors.text.primary,
  },
  nav: {
    flex: 1,
    gap: 4,
  },
  navItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  navItemActive: {
    backgroundColor: WebColors.sidebar.activeItem,
  },
  navItemHover: {
    backgroundColor: WebColors.sidebar.hoverItem,
  },
  navLabel: {
    ...WebTypography.body,
    color: WebColors.text.secondary,
  },
  navLabelActive: {
    color: WebColors.primary,
    fontWeight: "600",
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "rgba(0, 0, 0, 0.08)",
    paddingTop: 16,
  },
});
