import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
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
import { Commission, Account, getAccountTypeName, formatAmountInput, parseAmountInput } from "@/types/transaction";
import { saveCommission, getAccounts, generateId } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function NewCommissionScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();

  const [type, setType] = useState<"earned" | "paid">("earned");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [description, setDescription] = useState("");
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [status, setStatus] = useState<"pending" | "completed">("completed");
  const [loading, setLoading] = useState(false);
  const [accountModalVisible, setAccountModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    const accts = await getAccounts();
    setAccounts(accts);
  };

  const handleSubmit = async () => {
    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }

    if (!description.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال وصف للعمولة");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const commission: Commission = {
      id: generateId(),
      type,
      amount: parseFloat(parseAmountInput(amount)),
      currency,
      description: description.trim(),
      accountId: selectedAccount?.id,
      accountName: selectedAccount?.name,
      status,
      createdAt: new Date().toISOString(),
    };

    await saveCommission(commission);
    setLoading(false);
    navigation.goBack();
  };

  const isEarned = type === "earned";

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
      <View style={styles.typeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("earned");
          }}
          style={[
            styles.typeButton,
            {
              backgroundColor: isEarned ? theme.success : theme.backgroundSecondary,
            },
          ]}
        >
          <Feather
            name="arrow-down-left"
            size={20}
            color={isEarned ? "#FFFFFF" : theme.textSecondary}
          />
          <ThemedText
            type="body"
            style={{ color: isEarned ? "#FFFFFF" : theme.textSecondary }}
          >
            عمولة محققة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setType("paid");
          }}
          style={[
            styles.typeButton,
            {
              backgroundColor: !isEarned ? theme.error : theme.backgroundSecondary,
            },
          ]}
        >
          <Feather
            name="arrow-up-right"
            size={20}
            color={!isEarned ? "#FFFFFF" : theme.textSecondary}
          />
          <ThemedText
            type="body"
            style={{ color: !isEarned ? "#FFFFFF" : theme.textSecondary }}
          >
            عمولة مدفوعة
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
            onChangeText={(t) => setAmount(formatAmountInput(t))}
            textAlign="right"
          />
        </View>
      </View>

      <CurrencyPicker
        value={currency}
        onChange={setCurrency}
        label="العملة"
      />

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الوصف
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
          placeholder="وصف العمولة..."
          placeholderTextColor={theme.textSecondary}
          value={description}
          onChangeText={setDescription}
          textAlign="right"
        />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الحساب (اختياري)
        </ThemedText>
        <Pressable
          onPress={() => setAccountModalVisible(true)}
          style={[
            styles.accountSelector,
            {
              backgroundColor: theme.backgroundSecondary,
              borderColor: theme.border,
            },
          ]}
        >
          {selectedAccount ? (
            <View>
              <ThemedText type="body">{selectedAccount.name}</ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {getAccountTypeName(selectedAccount.type)}
              </ThemedText>
            </View>
          ) : (
            <ThemedText type="body" style={{ color: theme.textSecondary }}>
              اختر حساب...
            </ThemedText>
          )}
          <Feather name="chevron-down" size={20} color={theme.textSecondary} />
        </Pressable>
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          الحالة
        </ThemedText>
        <View style={styles.statusRow}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setStatus("completed");
            }}
            style={[
              styles.statusButton,
              {
                backgroundColor: status === "completed" ? theme.success : theme.backgroundSecondary,
              },
            ]}
          >
            <ThemedText
              type="small"
              style={{ color: status === "completed" ? "#FFFFFF" : theme.textSecondary }}
            >
              مكتمل
            </ThemedText>
          </Pressable>

          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setStatus("pending");
            }}
            style={[
              styles.statusButton,
              {
                backgroundColor: status === "pending" ? theme.warning : theme.backgroundSecondary,
              },
            ]}
          >
            <ThemedText
              type="small"
              style={{ color: status === "pending" ? "#FFFFFF" : theme.textSecondary }}
            >
              قيد الانتظار
            </ThemedText>
          </Pressable>
        </View>
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الإنشاء..." : "تسجيل العمولة"}
      </Button>

      <Modal
        visible={accountModalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => { setAccountSearch(""); setAccountModalVisible(false); }}
      >
        <View
          style={[
            styles.modalContainer,
            {
              backgroundColor: theme.backgroundRoot,
              paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl,
            },
          ]}
        >
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر حساب</ThemedText>
            <Pressable onPress={() => { setAccountSearch(""); setAccountModalVisible(false); }}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <View style={styles.searchContainer}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث عن حساب..."
              placeholderTextColor={theme.textSecondary}
              value={accountSearch}
              onChangeText={setAccountSearch}
              textAlign="right"
            />
            {accountSearch ? (
              <Pressable onPress={() => setAccountSearch("")}>
                <Feather name="x" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>

          <FlatList
            data={accounts.filter((a) => !accountSearch || a.name.includes(accountSearch))}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{
              paddingHorizontal: Spacing.lg,
              paddingBottom: insets.bottom + Spacing.xl,
            }}
            ListEmptyComponent={
              <View style={styles.emptyAccounts}>
                <ThemedText type="body" style={{ color: theme.textSecondary }}>
                  لا توجد حسابات
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedAccount(item);
                  setAccountSearch("");
                  setAccountModalVisible(false);
                }}
                style={[
                  styles.accountItem,
                  {
                    backgroundColor:
                      selectedAccount?.id === item.id
                        ? theme.primary + "15"
                        : theme.backgroundDefault,
                    borderColor:
                      selectedAccount?.id === item.id ? theme.primary : theme.border,
                  },
                ]}
              >
                <View>
                  <ThemedText type="h4">{item.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {getAccountTypeName(item.type)}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    </KeyboardAwareScrollViewCompat>
    </GradientBackground>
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
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    minHeight: 56,
  },
  amountText: {
    fontSize: 32,
    fontWeight: "700",
    paddingVertical: 4,
  },
  inputSection: {
    marginBottom: Spacing.lg,
  },
  textInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 14,
    height: 40,
  },
  accountSelector: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    height: 40,
  },
  statusRow: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  statusButton: {
    flex: 1,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
  },
  submitButton: {
    marginTop: Spacing.lg,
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
  accountItem: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  emptyAccounts: {
    padding: Spacing.xl,
    alignItems: "center",
  },
  searchContainer: { 
    flexDirection: "row", 
    alignItems: "center", 
    gap: Spacing.sm, 
    paddingHorizontal: Spacing.lg, 
    paddingBottom: Spacing.md 
  },
  searchInput: { 
    flex: 1, 
    fontSize: 16 
  },
});
