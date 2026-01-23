import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, RefreshControl, TextInput, ActivityIndicator, Pressable, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import { Picker } from "@react-native-picker/picker";
import * as Haptics from "expo-haptics";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { Account, formatCurrency, getAccountTypeName, getCurrencySymbol } from "@/types/transaction";
import { getAccounts, getSettings } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface AccountCardProps {
  account: Account;
  onPress: () => void;
  selectedCurrency: string;
}

function AccountCard({ account, onPress, selectedCurrency }: AccountCardProps) {
  const { theme } = useTheme();
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const getTypeIcon = () => {
    switch (account.type) {
      case "client": return "user";
      case "supplier": return "truck";
      case "bank": return "credit-card";
      case "cash": return "dollar-sign";
      case "system": return "settings";
      default: return "folder";
    }
  };

  const getTypeColor = () => {
    switch (account.type) {
      case "client": return theme.primary;
      case "supplier": return theme.warning;
      case "bank": return theme.success;
      case "cash": return "#9C27B0";
      case "system": return theme.textSecondary;
      default: return theme.textSecondary;
    }
  };

  return (
    <AnimatedPressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={() => { scale.value = withSpring(0.98); }}
      onPressOut={() => { scale.value = withSpring(1); }}
      style={[
        styles.accountCard,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
        animatedStyle,
      ]}
    >
      <View style={[styles.accountIcon, { backgroundColor: getTypeColor() + "15" }]}>
        <Feather name={getTypeIcon()} size={20} color={getTypeColor()} />
      </View>

      <View style={styles.accountInfo}>
        <ThemedText type="h4">{account.name}</ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {getAccountTypeName(account.type, account.systemType)}
        </ThemedText>
      </View>

      <View style={styles.accountBalance}>
        {(() => {
          const bal = account.balances?.[selectedCurrency] ?? (account.currency === selectedCurrency ? account.balance : 0);
          return (
            <>
              <ThemedText
                type="h4"
                style={{ color: bal <= 0 ? theme.success : theme.error }}
              >
                {Math.abs(bal).toLocaleString()}
              </ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {bal > 0 ? "عليه" : bal < 0 ? "له" : ""}
              </ThemedText>
            </>
          );
        })()}
      </View>

      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
    </AnimatedPressable>
  );
}

export default function AccountsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["USD"]);
  const [selectedCurrency, setSelectedCurrency] = useState<string>("USD");

  const loadData = useCallback(async () => {
    const [accts, settings] = await Promise.all([getAccounts(), getSettings()]);
    setAccounts(accts);
    const currencies = settings.activeCurrencies || ["USD"];
    setActiveCurrencies(currencies);
    if (!currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || "USD");
    }
    setLoading(false);
  }, [selectedCurrency]);

  useFocusEffect(
    useCallback(() => {
      loadData();
    }, [loadData])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const filteredAccounts = accounts.filter((a) =>
    a.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const handleAccountPress = (account: Account) => {
    navigation.navigate("AccountDetails", { account });
  };

  const renderHeader = () => (
    <View>
      <View
        style={[
          styles.searchContainer,
          {
            backgroundColor: theme.backgroundSecondary,
            borderColor: theme.border,
          },
        ]}
      >
        <Feather name="search" size={20} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث عن حساب..."
          placeholderTextColor={theme.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      <View style={[styles.currencyFilterRow, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>العملة:</ThemedText>
        <View style={[styles.pickerContainer, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <Picker
            selectedValue={selectedCurrency}
            onValueChange={(value: string) => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setSelectedCurrency(value);
            }}
            style={[styles.picker, { color: theme.text }]}
            dropdownIconColor={theme.text}
          >
            {activeCurrencies.map((currency) => (
              <Picker.Item key={currency} label={`${getCurrencySymbol(currency)} - ${currency}`} value={currency} color={Platform.OS === "ios" ? "#000000" : "#FFFFFF"} />
            ))}
          </Picker>
        </View>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-dashboard.png")}
      title="لا توجد حسابات"
      description="أضف حساب جديد لبدء إدارة حساباتك"
    />
  );

  if (loading) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: theme.backgroundRoot }]}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <FlatList
        style={styles.list}
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.fabSize + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredAccounts}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={({ item }) => (
          <AccountCard account={item} onPress={() => handleAccountPress(item)} selectedCurrency={selectedCurrency} />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    flex: 1,
  },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    height: Spacing.inputHeight,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  searchInput: {
    flex: 1,
    marginRight: Spacing.sm,
    fontSize: 16,
    textAlign: "right",
  },
  accountCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: Spacing.md,
  },
  accountInfo: {
    flex: 1,
    gap: Spacing.xs,
  },
  accountBalance: {
    alignItems: "flex-end",
    marginLeft: Spacing.md,
  },
  currencyFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  pickerContainer: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    overflow: "hidden",
    minWidth: 140,
  },
  picker: {
    height: 44,
  },
});
