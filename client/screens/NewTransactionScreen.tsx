import React from "react";
import { View, StyleSheet, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface QuickActionProps {
  icon: string;
  title: string;
  description: string;
  color: string;
  onPress: () => void;
}

function QuickAction({ icon, title, description, color, onPress }: QuickActionProps) {
  const { theme } = useTheme();

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      style={[styles.actionCard, { backgroundColor: color + "10", borderColor: color }]}
    >
      <View style={[styles.iconContainer, { backgroundColor: color + "20" }]}>
        <Feather name={icon as any} size={24} color={color} />
      </View>
      <View style={styles.actionText}>
        <ThemedText type="h4">{title}</ThemedText>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>{description}</ThemedText>
      </View>
      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
    </Pressable>
  );
}

export default function NewTransactionScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const handleNavigate = (screen: keyof RootStackParamList) => {
    navigation.replace(screen as any);
  };

  const quickActions = [
    {
      icon: "send",
      title: "حوالة",
      description: "تسجيل حوالة واردة أو صادرة",
      color: theme.primary,
      screen: "NewTransfer",
    },
    {
      icon: "dollar-sign",
      title: "سند قبض / صرف",
      description: "قبض أو صرف نقدي من/إلى حساب",
      color: "#E91E63",
      screen: "NewCashTransaction",
    },
    {
      icon: "credit-card",
      title: "إيداع بنكي",
      description: "إيداع مبلغ في حساب بنكي",
      color: theme.success,
      screen: "NewBankDeposit",
    },
    {
      icon: "repeat",
      title: "بيع وشراء العملات",
      description: "صرف عملات مع حساب فروقات الصرف",
      color: "#9C27B0",
      screen: "CurrencyExchange",
    },
    {
      icon: "book",
      title: "قيد مزدوج",
      description: "تسجيل قيد محاسبي يدوي",
      color: theme.warning,
      screen: "NewJournalEntry",
    },
  ];

  return (
    <GradientBackground>
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <ThemedText type="h3" style={styles.sectionTitle}>اختر نوع المعاملة</ThemedText>

      {quickActions.map((action) => (
        <QuickAction
          key={action.screen}
          icon={action.icon}
          title={action.title}
          description={action.description}
          color={action.color}
          onPress={() => handleNavigate(action.screen as keyof RootStackParamList)}
        />
      ))}
    </ScrollView>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  sectionTitle: { marginBottom: Spacing.xl },
  actionCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: Spacing.md,
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  actionText: { flex: 1, gap: Spacing.xs },
});
