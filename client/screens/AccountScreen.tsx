import React, { useState, useCallback } from "react";
import { View, StyleSheet, Image, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { UserProfile } from "@/types/transaction";
import { getProfile, saveProfile } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

interface SettingsItemProps {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  onPress?: () => void;
  showArrow?: boolean;
  danger?: boolean;
}

function SettingsItem({ icon, label, onPress, showArrow = true, danger }: SettingsItemProps) {
  const { theme } = useTheme();

  return (
    <Pressable
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress?.();
      }}
      style={[
        styles.settingsItem,
        {
          backgroundColor: theme.backgroundDefault,
          borderColor: theme.cardBorder,
        },
      ]}
    >
      <View style={styles.settingsItemContent}>
        <View
          style={[
            styles.settingsIcon,
            { backgroundColor: danger ? theme.error + "15" : theme.primary + "15" },
          ]}
        >
          <Feather
            name={icon}
            size={18}
            color={danger ? theme.error : theme.primary}
          />
        </View>
        <ThemedText
          type="body"
          style={[danger ? { color: theme.error } : null]}
        >
          {label}
        </ThemedText>
      </View>
      {showArrow ? (
        <Feather name="chevron-left" size={20} color={theme.textSecondary} />
      ) : null}
    </Pressable>
  );
}

export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [profile, setProfile] = useState<UserProfile>({
    name: "المستخدم",
    email: "user@example.com",
  });

  const loadProfile = useCallback(async () => {
    const savedProfile = await getProfile();
    if (savedProfile) {
      setProfile(savedProfile);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadProfile();
    }, [loadProfile])
  );

  return (
    <GradientBackground>
    <KeyboardAwareScrollViewCompat
      style={styles.container}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
        paddingBottom: tabBarHeight + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
      scrollIndicatorInsets={{ bottom: insets.bottom }}
    >
      <View style={styles.profileSection}>
        <View style={[styles.avatarContainer, { borderColor: theme.primary }]}>
          <Image
            source={require("../../assets/images/avatar-default.png")}
            style={styles.avatar}
            resizeMode="cover"
          />
        </View>
        <ThemedText type="h3" style={styles.name}>
          {profile.name}
        </ThemedText>
        <ThemedText type="body" style={{ color: theme.textSecondary }}>
          {profile.email}
        </ThemedText>
      </View>

      <ThemedText type="h4" style={styles.sectionTitle}>
        الإعدادات
      </ThemedText>

      <View style={styles.settingsGroup}>
        <SettingsItem icon="user" label="معلومات الحساب" />
        <SettingsItem icon="bell" label="الإشعارات" />
        <SettingsItem icon="globe" label="اللغة" />
        <SettingsItem icon="shield" label="الخصوصية والأمان" />
      </View>

      <ThemedText type="h4" style={styles.sectionTitle}>
        الدعم
      </ThemedText>

      <View style={styles.settingsGroup}>
        <SettingsItem icon="help-circle" label="مركز المساعدة" />
        <SettingsItem icon="message-circle" label="تواصل معنا" />
        <SettingsItem icon="file-text" label="الشروط والأحكام" />
      </View>

      <View style={[styles.settingsGroup, { marginTop: Spacing.xl }]}>
        <SettingsItem
          icon="log-out"
          label="تسجيل الخروج"
          showArrow={false}
          danger
        />
      </View>

      <ThemedText
        type="small"
        style={[styles.version, { color: theme.textSecondary }]}
      >
        الإصدار 1.0.0
      </ThemedText>
    </KeyboardAwareScrollViewCompat>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  profileSection: {
    alignItems: "center",
    marginBottom: Spacing["3xl"],
  },
  avatarContainer: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 3,
    overflow: "hidden",
    marginBottom: Spacing.lg,
  },
  avatar: {
    width: "100%",
    height: "100%",
  },
  name: {
    marginBottom: Spacing.xs,
  },
  sectionTitle: {
    marginBottom: Spacing.md,
  },
  settingsGroup: {
    marginBottom: Spacing.xl,
    gap: Spacing.sm,
  },
  settingsItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  settingsItemContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  settingsIcon: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  version: {
    textAlign: "center",
    marginTop: Spacing.lg,
  },
});
