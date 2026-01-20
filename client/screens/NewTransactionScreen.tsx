import React, { useState } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import {
  TransactionType,
  Transaction,
  getExchangeRate,
  formatCurrency,
} from "@/types/transaction";
import { saveTransaction, generateId } from "@/lib/storage";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type NewTransactionRouteProp = RouteProp<RootStackParamList, "NewTransaction">;

export default function NewTransactionScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<NewTransactionRouteProp>();

  const initialType = route.params?.type || "transfer";
  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [toCurrency, setToCurrency] = useState("SAR");
  const [recipient, setRecipient] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);

  const isTransfer = type === "transfer";
  const exchangeRate = getExchangeRate(currency, toCurrency);
  const toAmount = parseFloat(amount || "0") * exchangeRate;

  const handleSubmit = async () => {
    if (!amount || parseFloat(amount) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (isTransfer && !recipient.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم المستلم");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const transaction: Transaction = {
      id: generateId(),
      type,
      amount: parseFloat(amount),
      currency,
      toCurrency: isTransfer ? undefined : toCurrency,
      toAmount: isTransfer ? undefined : toAmount,
      exchangeRate: isTransfer ? undefined : exchangeRate,
      recipient: isTransfer ? recipient : undefined,
      notes: notes.trim() || undefined,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    await saveTransaction(transaction);
    setLoading(false);
    navigation.goBack();
  };

  return (
    <KeyboardAwareScrollViewCompat
      style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      contentContainerStyle={{
        paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl,
        paddingBottom: insets.bottom + Spacing.xl,
        paddingHorizontal: Spacing.lg,
      }}
    >
      <View style={styles.typeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("transfer");
          }}
          style={[
            styles.typeButton,
            {
              backgroundColor: isTransfer ? theme.primary : theme.backgroundSecondary,
            },
          ]}
        >
          <Feather
            name="send"
            size={20}
            color={isTransfer ? "#FFFFFF" : theme.textSecondary}
          />
          <ThemedText
            type="body"
            style={{ color: isTransfer ? "#FFFFFF" : theme.textSecondary }}
          >
            حوالة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("exchange");
          }}
          style={[
            styles.typeButton,
            {
              backgroundColor: !isTransfer ? theme.primary : theme.backgroundSecondary,
            },
          ]}
        >
          <Feather
            name="repeat"
            size={20}
            color={!isTransfer ? "#FFFFFF" : theme.textSecondary}
          />
          <ThemedText
            type="body"
            style={{ color: !isTransfer ? "#FFFFFF" : theme.textSecondary }}
          >
            صرف
          </ThemedText>
        </Pressable>
      </View>

      <View style={styles.amountSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          المبلغ
        </ThemedText>
        <View
          style={[
            styles.amountInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
        >
          <TextInput
            style={[styles.amountText, { color: theme.text }]}
            placeholder="0.00"
            placeholderTextColor={theme.textSecondary}
            keyboardType="decimal-pad"
            value={amount}
            onChangeText={setAmount}
            textAlign="right"
          />
        </View>
      </View>

      <CurrencyPicker
        value={currency}
        onChange={setCurrency}
        label={isTransfer ? "العملة" : "من"}
      />

      {!isTransfer ? (
        <>
          <CurrencyPicker
            value={toCurrency}
            onChange={setToCurrency}
            label="إلى"
          />

          <View
            style={[
              styles.conversionCard,
              {
                backgroundColor: theme.success + "15",
                borderColor: theme.success,
              },
            ]}
          >
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              ستحصل على
            </ThemedText>
            <ThemedText type="h3" style={{ color: theme.success }}>
              {formatCurrency(toAmount, toCurrency)}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              سعر الصرف: 1 {currency} = {exchangeRate.toFixed(4)} {toCurrency}
            </ThemedText>
          </View>
        </>
      ) : null}

      {isTransfer ? (
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
            المستلم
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
            placeholder="اسم المستلم"
            placeholderTextColor={theme.textSecondary}
            value={recipient}
            onChangeText={setRecipient}
            textAlign="right"
          />
        </View>
      ) : null}

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          ملاحظات (اختياري)
        </ThemedText>
        <TextInput
          style={[
            styles.textInput,
            styles.notesInput,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
              color: theme.text,
            },
          ]}
          placeholder="أضف ملاحظة..."
          placeholderTextColor={theme.textSecondary}
          value={notes}
          onChangeText={setNotes}
          multiline
          numberOfLines={3}
          textAlign="right"
          textAlignVertical="top"
        />
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الإنشاء..." : isTransfer ? "إنشاء الحوالة" : "إتمام الصرف"}
      </Button>
    </KeyboardAwareScrollViewCompat>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  typeSelector: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  typeButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
  },
  amountSection: {
    marginBottom: Spacing.lg,
  },
  label: {
    marginBottom: Spacing.sm,
  },
  amountInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
  },
  amountText: {
    fontSize: 32,
    fontWeight: "700",
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  textInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    fontSize: 16,
  },
  notesInput: {
    minHeight: 100,
  },
  conversionCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: "center",
    gap: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  submitButton: {
    marginTop: Spacing.lg,
  },
});
