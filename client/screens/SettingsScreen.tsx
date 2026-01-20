import React, { useState, useCallback } from "react";
import { View, StyleSheet, ScrollView, Pressable, Switch, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { CURRENCIES } from "@/types/transaction";
import { getSettings, saveSettings, AppSettings, CompanyInfo } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();

  const [settings, setSettings] = useState<AppSettings>({
    activeCurrencies: ["USD", "IQD", "EUR"],
    defaultCurrency: "USD",
    company: { name: "", address: "", phone: "" },
  });

  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
    }, [loadSettings])
  );

  const toggleCurrency = async (code: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    
    const isActive = settings.activeCurrencies.includes(code);
    let newCurrencies: string[];
    
    if (isActive) {
      if (settings.activeCurrencies.length <= 1) {
        return;
      }
      newCurrencies = settings.activeCurrencies.filter((c) => c !== code);
      
      let newDefault = settings.defaultCurrency;
      if (settings.defaultCurrency === code) {
        newDefault = newCurrencies[0];
      }
      
      const newSettings = {
        ...settings,
        activeCurrencies: newCurrencies,
        defaultCurrency: newDefault,
      };
      setSettings(newSettings);
      await saveSettings(newSettings);
    } else {
      newCurrencies = [...settings.activeCurrencies, code];
      const newSettings = { ...settings, activeCurrencies: newCurrencies };
      setSettings(newSettings);
      await saveSettings(newSettings);
    }
  };

  const setDefaultCurrency = async (code: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    
    if (!settings.activeCurrencies.includes(code)) {
      const newCurrencies = [...settings.activeCurrencies, code];
      const newSettings = { ...settings, activeCurrencies: newCurrencies, defaultCurrency: code };
      setSettings(newSettings);
      await saveSettings(newSettings);
    } else {
      const newSettings = { ...settings, defaultCurrency: code };
      setSettings(newSettings);
      await saveSettings(newSettings);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
        paddingBottom: tabBarHeight + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={[styles.section, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
        <View style={styles.sectionHeader}>
          <Feather name="dollar-sign" size={20} color={theme.primary} />
          <ThemedText type="h4">العملات المفعلة</ThemedText>
        </View>
        <ThemedText type="small" style={[styles.sectionDesc, { color: theme.textSecondary }]}>
          اختر العملات التي تتعامل بها. العملات المفعلة ستظهر في قوائم الاختيار وملخص الأرصدة.
        </ThemedText>

        <View style={styles.currencyList}>
          {CURRENCIES.map((currency) => {
            const isActive = settings.activeCurrencies.includes(currency.code);
            const isDefault = settings.defaultCurrency === currency.code;

            return (
              <View
                key={currency.code}
                style={[
                  styles.currencyItem,
                  { 
                    backgroundColor: isActive ? theme.primary + "10" : theme.backgroundSecondary,
                    borderColor: isActive ? theme.primary : theme.border,
                  },
                ]}
              >
                <View style={styles.currencyInfo}>
                  <View style={[styles.currencySymbol, { backgroundColor: isActive ? theme.primary : theme.textSecondary }]}>
                    <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "700" }}>
                      {currency.symbol}
                    </ThemedText>
                  </View>
                  <View>
                    <ThemedText type="body" style={{ fontWeight: isActive ? "600" : "400" }}>
                      {currency.name}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>
                      {currency.code}
                    </ThemedText>
                  </View>
                </View>

                <View style={styles.currencyActions}>
                  {isActive ? (
                    <Pressable
                      onPress={() => setDefaultCurrency(currency.code)}
                      style={[
                        styles.defaultButton,
                        { backgroundColor: isDefault ? theme.success : theme.backgroundSecondary },
                      ]}
                    >
                      <ThemedText
                        type="small"
                        style={{ color: isDefault ? "#FFFFFF" : theme.textSecondary }}
                      >
                        {isDefault ? "افتراضي" : "تعيين افتراضي"}
                      </ThemedText>
                    </Pressable>
                  ) : null}
                  <Switch
                    value={isActive}
                    onValueChange={() => toggleCurrency(currency.code)}
                    trackColor={{ false: theme.border, true: theme.primary + "50" }}
                    thumbColor={isActive ? theme.primary : theme.textSecondary}
                  />
                </View>
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.infoBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning }]}>
        <Feather name="info" size={16} color={theme.warning} />
        <ThemedText type="small" style={{ color: theme.warning, flex: 1 }}>
          يجب تفعيل عملة واحدة على الأقل. العملة الافتراضية تُستخدم عند إنشاء معاملات جديدة.
        </ThemedText>
      </View>

      <View style={[styles.section, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
        <View style={styles.sectionHeader}>
          <Feather name="briefcase" size={20} color={theme.primary} />
          <ThemedText type="h4">بيانات الشركة</ThemedText>
        </View>
        <ThemedText type="small" style={[styles.sectionDesc, { color: theme.textSecondary }]}>
          هذه البيانات ستظهر في كشف الحساب عند الطباعة أو التصدير.
        </ThemedText>

        <View style={styles.inputGroup}>
          <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
            اسم الشركة
          </ThemedText>
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
            placeholder="اسم شركتك"
            placeholderTextColor={theme.textSecondary}
            value={settings.company?.name || ""}
            onChangeText={(text) => {
              const newSettings = { ...settings, company: { ...settings.company, name: text } };
              setSettings(newSettings);
              saveSettings(newSettings);
            }}
            textAlign="right"
          />
        </View>

        <View style={styles.inputGroup}>
          <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
            عنوان الشركة
          </ThemedText>
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
            placeholder="عنوان الشركة"
            placeholderTextColor={theme.textSecondary}
            value={settings.company?.address || ""}
            onChangeText={(text) => {
              const newSettings = { ...settings, company: { ...settings.company, address: text } };
              setSettings(newSettings);
              saveSettings(newSettings);
            }}
            textAlign="right"
          />
        </View>

        <View style={styles.inputGroup}>
          <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
            رقم هاتف الشركة
          </ThemedText>
          <TextInput
            style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
            placeholder="رقم الهاتف"
            placeholderTextColor={theme.textSecondary}
            value={settings.company?.phone || ""}
            onChangeText={(text) => {
              const newSettings = { ...settings, company: { ...settings.company, phone: text } };
              setSettings(newSettings);
              saveSettings(newSettings);
            }}
            keyboardType="phone-pad"
            textAlign="right"
          />
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  section: {
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  sectionDesc: {
    marginBottom: Spacing.lg,
  },
  currencyList: {
    gap: Spacing.sm,
  },
  currencyItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  currencyInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  currencySymbol: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  currencyActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  defaultButton: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
  },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.lg,
  },
  inputGroup: {
    marginBottom: Spacing.md,
  },
  inputLabel: {
    marginBottom: Spacing.xs,
  },
  textInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    fontSize: 16,
  },
});
