import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, Modal, FlatList, Switch } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as Contacts from "expo-contacts";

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
  const [isEssential, setIsEssential] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [showContactsPicker, setShowContactsPicker] = useState(false);
  const [contactsList, setContactsList] = useState<Contacts.Contact[]>([]);
  const [contactsSearch, setContactsSearch] = useState("");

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
      isEssential,
      createdAt: new Date().toISOString(),
    };

    await saveAccount(account);
    setLoading(false);
    setSuccessMessage(`تم إنشاء حساب "${account.name}" بنجاح`);
    setName("");
    setBalance("");
    setAddress("");
    setPhone("");
    setIsEssential(false);
    setTimeout(() => setSuccessMessage(""), 3000);
  };

  const pickContact = async () => {
    if (Platform.OS === "web") {
      Alert.alert("غير متاح", "استخدم تطبيق Expo Go لاختيار جهة اتصال");
      return;
    }
    try {
      const { status, canAskAgain } = await Contacts.requestPermissionsAsync();
      if (status !== "granted") {
        if (!canAskAgain) {
          Alert.alert(
            "صلاحية مطلوبة",
            "يرجى تفعيل الوصول إلى جهات الاتصال من الإعدادات",
            [
              { text: "إلغاء", style: "cancel" },
              {
                text: "فتح الإعدادات",
                onPress: async () => {
                  try {
                    const { default: Linking } = await import("expo-linking");
                    await Linking.openSettings();
                  } catch {}
                },
              },
            ]
          );
        } else {
          Alert.alert("تنبيه", "يرجى السماح بالوصول إلى جهات الاتصال");
        }
        return;
      }
      const { data } = await Contacts.getContactsAsync({
        fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
      });
      const contactsWithPhone = data.filter(
        (c) => c.phoneNumbers && c.phoneNumbers.length > 0
      );
      if (contactsWithPhone.length === 0) {
        Alert.alert("تنبيه", "لا توجد جهات اتصال بأرقام هواتف");
        return;
      }
      setContactsList(contactsWithPhone);
      setContactsSearch("");
      setShowContactsPicker(true);
    } catch (error) {
      Alert.alert("خطأ", "تعذر الوصول إلى جهات الاتصال");
    }
  };

  const selectContact = (contact: Contacts.Contact) => {
    const phoneNumber = contact.phoneNumbers?.[0]?.number;
    if (phoneNumber) {
      setPhone(phoneNumber);
      if (!name.trim() && contact.name) {
        setName(contact.name);
      }
    }
    setShowContactsPicker(false);
  };

  const filteredContacts = contactsList.filter((c) =>
    (c.name || "").toLowerCase().includes(contactsSearch.toLowerCase()) ||
    (c.phoneNumbers?.[0]?.number || "").includes(contactsSearch)
  );

  return (
    <GradientBackground>
    <KeyboardAwareScrollViewCompat
      style={styles.container}
      contentContainerStyle={{
        paddingTop: Spacing.lg,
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
              backgroundColor: "#FFFFFF",
            },
          ]}
          placeholder="أدخل اسم الحساب"
          placeholderTextColor="rgba(0,0,0,0.35)"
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
              expense: "trending-down",
              revenue: "trending-up",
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
              backgroundColor: "#FFFFFF",
            },
          ]}
          placeholder="0.00"
          placeholderTextColor="rgba(0,0,0,0.35)"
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
              backgroundColor: "#FFFFFF",
            },
          ]}
          placeholder="عنوان العميل أو الشركة"
          placeholderTextColor="rgba(0,0,0,0.35)"
          value={address}
          onChangeText={setAddress}
          textAlign="right"
        />
      </View>

      <View style={styles.inputSection}>
        <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
          رقم الهاتف (اختياري)
        </ThemedText>
        <View style={styles.phoneRow}>
          <TextInput
            style={[
              styles.textInput,
              styles.phoneInput,
              {
                backgroundColor: "#FFFFFF",
              },
            ]}
            placeholder="رقم الهاتف"
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            textAlign="right"
          />
          <Pressable
            onPress={pickContact}
            style={[styles.contactButton, { backgroundColor: theme.primary }]}
          >
            <Feather name="book" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {successMessage ? (
        <View style={[styles.successBanner, { backgroundColor: theme.success + "20", borderColor: theme.success }]}>
          <Feather name="check-circle" size={18} color={theme.success} />
          <ThemedText type="body" style={{ color: theme.success, flex: 1 }}>
            {successMessage}
          </ThemedText>
        </View>
      ) : null}

      <View style={[styles.inputSection, { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }]}>
        <ThemedText type="body" style={{ fontWeight: "600", color: theme.text }}>حساب أساسي</ThemedText>
        <Switch
          value={isEssential}
          onValueChange={setIsEssential}
          trackColor={{ false: theme.border, true: theme.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading ? "جاري الإنشاء..." : "إنشاء الحساب"}
      </Button>
    </KeyboardAwareScrollViewCompat>

      <Modal
        visible={showContactsPicker}
        animationType="slide"
        transparent
        onRequestClose={() => setShowContactsPicker(false)}
      >
        <View style={styles.contactsModalOverlay}>
          <View style={[styles.contactsModalContent, { backgroundColor: theme.backgroundDefault }]}>
            <View style={styles.contactsModalHeader}>
              <ThemedText type="subtitle" style={{ color: theme.text }}>اختر جهة اتصال</ThemedText>
              <Pressable onPress={() => setShowContactsPicker(false)}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
            <TextInput
              style={[styles.contactsSearchInput, { backgroundColor: "#FFFFFF" }]}
              placeholder="بحث..."
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={contactsSearch}
              onChangeText={setContactsSearch}
              textAlign="right"
            />
            <FlatList
              data={filteredContacts}
              keyExtractor={(item, index) => item.id || String(index)}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => selectContact(item)}
                  style={[styles.contactItem, { borderBottomColor: theme.border }]}
                >
                  <View style={[styles.contactAvatar, { backgroundColor: theme.primary + "20" }]}>
                    <Feather name="user" size={18} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="body" style={{ color: theme.text }}>{item.name || "بدون اسم"}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.phoneNumbers?.[0]?.number || ""}</ThemedText>
                  </View>
                </Pressable>
              )}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </Modal>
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
    color: "#1A1A1A",
    backgroundColor: "#FFFFFF",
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
  phoneRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
  },
  phoneInput: {
    flex: 1,
  },
  contactButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  successBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  contactsModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  contactsModalContent: {
    height: "70%",
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    padding: Spacing.lg,
  },
  contactsModalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  contactsSearchInput: {
    height: 44,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    marginBottom: Spacing.md,
    fontSize: 16,
  },
  contactItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  contactAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  submitButton: {
    marginTop: Spacing.lg,
  },
});
