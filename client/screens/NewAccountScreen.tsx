import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Account, ACCOUNT_TYPES, CURRENCIES } from "@/types/transaction";
import { saveAccount, generateId, getSettings } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function NewAccountScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [name, setName] = useState("");
  const [type, setType] = useState<Account["type"]>("client");
  const [currency, setCurrency] = useState("USD");
  const [selectedCurrencies, setSelectedCurrencies] = useState<string[]>(["USD"]);
  const [availableCurrencies, setAvailableCurrencies] = useState<string[]>(["USD", "IQD", "EUR"]);
  const [balance, setBalance] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    const settings = await getSettings();
    setAvailableCurrencies(settings.activeCurrencies);
  };

  const toggleCurrency = (code: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setSelectedCurrencies((prev) => {
      if (prev.includes(code)) {
        if (prev.length === 1) return prev;
        const newList = prev.filter((c) => c !== code);
        if (currency === code) setCurrency(newList[0]);
        return newList;
      }
      return [...prev, code];
    });
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم الحساب");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const account: Account = {
      id: generateId(),
      name: name.trim(),
      type,
      currency,
      currencies: selectedCurrencies,
      balance: parseFloat(balance) || 0,
      address: address.trim() || undefined,
      phone: phone.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    await saveAccount(account);
    setLoading(false);
    navigation.goBack();
  };

  return (
    <GradientBackground>
    <KeyboardAwareScrollViewCompat
      style={styles.container}
      contentContainerStyle={{
        paddingTop: headerHeight + Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          اسم الحساب
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="أدخل اسم الحساب"
          placeholderTextColor={theme.textSecondary}
          value={name}
          onChangeText={setName}
          textAlign="right"
        />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          نوع الحساب
        </ThemedText>
        <View style={styles.typeGrid}>
          {ACCOUNT_TYPES.map((accountType) => {
            const icons: Record<string, keyof typeof Feather.glyphMap> = {
              client: "user",
              supplier: "truck",
              bank: "credit-card",
              cash: "dollar-sign",
            };
            const isSelected = type === accountType.code;

            return (
              <Pressable
                key={accountType.code}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setType(accountType.code as Account["type"]);
                }}
                style={[
                  styles.typeButton,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
              >
                <Feather
                  name={icons[accountType.code]}
                  size={20}
                  color={isSelected ? "#FFFFFF" : theme.textSecondary}
                />
                <ThemedText
                  type="small"
                  style={{ color: isSelected ? "#FFFFFF" : theme.text }}
                >
                  {accountType.name}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          العملات التي يتعامل بها الحساب
        </ThemedText>
        <View style={styles.currencyGrid}>
          {availableCurrencies.map((code) => {
            const curr = CURRENCIES.find((c) => c.code === code);
            const isSelected = selectedCurrencies.includes(code);
            return (
              <Pressable
                key={code}
                onPress={() => toggleCurrency(code)}
                style={[
                  styles.currencyChip,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: isSelected ? "#FFFFFF" : theme.text }}
                >
                  {curr?.symbol} {code}
                </ThemedText>
                {isSelected ? (
                  <Feather name="check" size={14} color="#FFFFFF" />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <CurrencyPicker
        value={currency}
        onChange={setCurrency}
        label="العملة الرئيسية"
      />

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الرصيد الافتتاحي
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="0.00"
          placeholderTextColor={theme.textSecondary}
          value={balance}
          onChangeText={setBalance}
          keyboardType="decimal-pad"
          textAlign="right"
        />
        <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
          موجب = له، سالب = عليه
        </ThemedText>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          العنوان (اختياري)
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="عنوان العميل أو الشركة"
          placeholderTextColor={theme.textSecondary}
          value={address}
          onChangeText={setAddress}
          textAlign="right"
        />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          رقم الهاتف (اختياري)
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="رقم الهاتف"
          placeholderTextColor={theme.textSecondary}
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          textAlign="right"
        />
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الإنشاء..." : "إنشاء الحساب"}
      </Button>
    </KeyboardAwareScrollViewCompat>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  label: {
    marginBottom: Spacing.sm,
  },
  textInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 14,
    height: 40,
  },
  typeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  typeButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  currencyGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  currencyChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  submitButton: {
    marginTop: Spacing.lg,
  },
});
