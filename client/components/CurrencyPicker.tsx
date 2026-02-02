import React, { useState, useEffect } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Modal,
  FlatList,
  Platform,
} from "react-native";
import { Feather } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { CURRENCIES } from "@/types/transaction";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getSettings } from "@/lib/storage";

interface CurrencyPickerProps {
  value: string;
  onChange: (currency: string) => void;
  label: string;
  excludeCurrencies?: string[];
}

export function CurrencyPicker({
  value,
  onChange,
  label,
  excludeCurrencies = [],
}: CurrencyPickerProps) {
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const [modalVisible, setModalVisible] = useState(false);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>([
    "USD",
    "IQD",
    "EUR",
  ]);

  useEffect(() => {
    getSettings().then((settings) => {
      setActiveCurrencies(settings.activeCurrencies);
    });
  }, [modalVisible]);

  const filteredCurrencies = CURRENCIES.filter(
    (c) =>
      activeCurrencies.includes(c.code) &&
      !excludeCurrencies.includes(c.code)
  );

  const selectedCurrency = CURRENCIES.find((c) => c.code === value);

  const handleSelect = (code: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onChange(code);
    setModalVisible(false);
  };

  return (
    <View style={styles.container}>
      <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
        {label}
      </ThemedText>

      <Pressable
        onPress={() => setModalVisible(true)}
        style={[
          styles.selector,
          {
            backgroundColor: "#FFFFFF", // ✅ خلفية بيضاء
            borderColor: theme.border,
          },
        ]}
      >
        <View style={styles.currencyInfo}>
          <ThemedText type="h4" style={{ color: "#000000" }}>
            {selectedCurrency?.code || value}
          </ThemedText>
          <ThemedText type="small" style={{ color: "#000000" }}>
            {selectedCurrency?.name}
          </ThemedText>
        </View>

        <Feather name="chevron-down" size={20} color="#000000" />
      </Pressable>

      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: theme.backgroundRoot,
              paddingTop:
                Platform.OS === "ios"
                  ? Spacing.xl
                  : insets.top + Spacing.xl,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر العملة</ThemedText>
            <Pressable onPress={() => setModalVisible(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <FlatList
            data={filteredCurrencies}
            keyExtractor={(item) => item.code}
            contentContainerStyle={{
              paddingHorizontal: Spacing.lg,
              paddingBottom: insets.bottom + Spacing.xl,
            }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => handleSelect(item.code)}
                style={[
                  styles.currencyItem,
                  {
                    backgroundColor:
                      item.code === value
                        ? theme.primary + "15"
                        : theme.backgroundDefault,
                    borderColor:
                      item.code === value
                        ? theme.primary
                        : theme.border,
                  },
                ]}
              >
                <View style={styles.currencyItemContent}>
                  <ThemedText type="h4">{item.code}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {item.name}
                  </ThemedText>
                </View>
                <ThemedText type="h3" style={{ color: theme.textSecondary }}>
                  {item.symbol}
                </ThemedText>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.lg,
  },
  label: {
    marginBottom: Spacing.sm,
  },
  selector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  currencyInfo: {
    gap: Spacing.xs,
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  currencyItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  currencyItemContent: {
    gap: Spacing.xs,
  },
});
