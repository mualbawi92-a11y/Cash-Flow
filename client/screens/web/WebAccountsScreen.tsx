import React, { useState, useCallback } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography, WebBorderRadius } from "../../constants/webTheme";
import { getAccounts, getSettings, AppSettings } from "../../lib/storage";
import { Account, getCurrencySymbol } from "../../types/transaction";

type Props = {
  onNavigate?: (screen: string) => void;
};

export default function WebAccountsScreen({ onNavigate }: Props) {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    const [accts, sett] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    setSettings(sett);
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const accountTypes = [
    { key: null, label: "الكل" },
    { key: "client", label: "عملاء" },
    { key: "supplier", label: "موردين" },
    { key: "bank", label: "بنوك" },
    { key: "system", label: "حسابات النظام" },
  ];

  const filteredAccounts = accounts.filter((account) => {
    const matchesSearch = account.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = selectedType === null || account.type === selectedType;
    return matchesSearch && matchesType;
  });

  const getTypeIcon = (type: string): keyof typeof Feather.glyphMap => {
    const icons: Record<string, keyof typeof Feather.glyphMap> = {
      client: "user",
      supplier: "truck",
      bank: "credit-card",
      system: "settings",
      cash: "dollar-sign",
    };
    return icons[type] || "folder";
  };

  const getTypeColor = (type: string) => {
    const colors: Record<string, string> = {
      client: WebColors.primaryLight,
      supplier: WebColors.accent.warning,
      bank: WebColors.accent.success,
      system: WebColors.text.secondary,
    };
    return colors[type] || WebColors.text.secondary;
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={WebColors.primary} />
      </View>
    );
  }

  return (
    <ScrollView 
      style={styles.container} 
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.pageTitle}>الحسابات</Text>

      <View style={styles.searchRow}>
        <GlassCard style={styles.searchCard}>
          <View style={styles.searchInputContainer}>
            <Feather name="search" size={20} color={WebColors.text.muted} />
            <TextInput
              style={styles.searchInput}
              placeholder="بحث عن حساب..."
              placeholderTextColor={WebColors.text.muted}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>
        </GlassCard>
      </View>

      <View style={styles.filterRow}>
        {accountTypes.map((type) => (
          <FilterChip
            key={type.key || "all"}
            label={type.label}
            isActive={selectedType === type.key}
            onPress={() => setSelectedType(type.key)}
          />
        ))}
      </View>

      <GlassCard style={styles.accountsCard}>
        {filteredAccounts.length > 0 ? (
          filteredAccounts.map((account, index) => (
            <AccountRowWeb
              key={account.id}
              account={account}
              settings={settings}
              isLast={index === filteredAccounts.length - 1}
              typeIcon={getTypeIcon(account.type)}
              typeColor={getTypeColor(account.type)}
            />
          ))
        ) : (
          <View style={styles.emptyState}>
            <Feather name="users" size={48} color={WebColors.text.muted} />
            <Text style={styles.emptyText}>لا توجد حسابات</Text>
          </View>
        )}
      </GlassCard>
    </ScrollView>
  );
}

function FilterChip({ 
  label, 
  isActive, 
  onPress 
}: { 
  label: string; 
  isActive: boolean; 
  onPress: () => void;
}) {
  const [isHovered, setIsHovered] = useState(false);

  return (
    <Pressable
      style={[
        styles.filterChip,
        isActive && styles.filterChipActive,
        isHovered && !isActive && styles.filterChipHovered,
      ]}
      onPress={onPress}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <Text style={[styles.filterChipText, isActive && styles.filterChipTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function AccountRowWeb({
  account,
  settings,
  isLast,
  typeIcon,
  typeColor,
}: {
  account: Account;
  settings: AppSettings | null;
  isLast: boolean;
  typeIcon: keyof typeof Feather.glyphMap;
  typeColor: string;
}) {
  const [isHovered, setIsHovered] = useState(false);
  const activeCurrencies = settings?.activeCurrencies || ["USD"];

  const getBalanceDisplay = () => {
    if (account.balances) {
      return activeCurrencies
        .filter((c) => account.balances?.[c] !== undefined && account.balances[c] !== 0)
        .map((c) => `${getCurrencySymbol(c)} ${(account.balances?.[c] || 0).toLocaleString("en-US")}`)
        .join(" | ") || "0";
    }
    return `${getCurrencySymbol(account.currency || "USD")} ${(account.balance || 0).toLocaleString("en-US")}`;
  };

  return (
    <Pressable
      style={[
        styles.accountRow,
        !isLast && styles.accountRowBorder,
        isHovered && styles.accountRowHovered,
      ]}
      onHoverIn={() => setIsHovered(true)}
      onHoverOut={() => setIsHovered(false)}
    >
      <View style={[styles.accountIcon, { backgroundColor: `${typeColor}15` }]}>
        <Feather name={typeIcon} size={20} color={typeColor} />
      </View>
      <View style={styles.accountInfo}>
        <Text style={styles.accountName}>{account.name}</Text>
        <Text style={styles.accountType}>{account.type === "client" ? "عميل" : account.type === "supplier" ? "مورد" : account.type === "bank" ? "بنك" : "نظام"}</Text>
      </View>
      <Text style={styles.accountBalance}>{getBalanceDisplay()}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: WebSpacing.pageHorizontalPadding,
    paddingTop: WebSpacing.pageVerticalPadding,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  pageTitle: {
    ...WebTypography.pageTitle,
    color: WebColors.text.primary,
    marginBottom: WebSpacing.cardGap,
    textAlign: "right",
  },
  searchRow: {
    marginBottom: WebSpacing.cardGap,
  },
  searchCard: {
    padding: 16,
    maxWidth: 400,
  },
  searchInputContainer: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  searchInput: {
    flex: 1,
    ...WebTypography.body,
    color: WebColors.text.primary,
    textAlign: "right",
  },
  filterRow: {
    flexDirection: "row",
    gap: 12,
    marginBottom: WebSpacing.cardGap,
    flexWrap: "wrap",
  },
  filterChip: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: WebColors.glass.background,
    borderWidth: 1,
    borderColor: WebColors.glass.border,
  },
  filterChipActive: {
    backgroundColor: WebColors.primary,
    borderColor: WebColors.primary,
  },
  filterChipHovered: {
    backgroundColor: "rgba(30, 58, 138, 0.1)",
  },
  filterChipText: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
    fontWeight: "500",
  },
  filterChipTextActive: {
    color: "#FFFFFF",
  },
  accountsCard: {
    padding: 0,
    overflow: "hidden",
  },
  accountRow: {
    flexDirection: "row",
    alignItems: "center",
    padding: 20,
    gap: 16,
  },
  accountRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(0, 0, 0, 0.06)",
  },
  accountRowHovered: {
    backgroundColor: "rgba(59, 130, 246, 0.05)",
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  accountInfo: {
    flex: 1,
  },
  accountName: {
    ...WebTypography.body,
    color: WebColors.text.primary,
    fontWeight: "600",
    marginBottom: 2,
  },
  accountType: {
    ...WebTypography.caption,
    color: WebColors.text.secondary,
  },
  accountBalance: {
    ...WebTypography.body,
    color: WebColors.primary,
    fontWeight: "600",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    padding: 60,
  },
  emptyText: {
    ...WebTypography.body,
    color: WebColors.text.muted,
    marginTop: 16,
  },
});
