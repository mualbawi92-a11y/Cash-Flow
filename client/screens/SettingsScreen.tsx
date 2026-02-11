import React, { useState, useCallback } from "react";
import { View, StyleSheet, ScrollView, Pressable, Switch, TextInput, Modal, Image, Alert, Platform, FlatList, Linking } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHeaderHeight } from "@react-navigation/elements";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Paths, File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CURRENCIES, Account, ACCOUNT_TYPES, getAccountTypeName } from "@/types/transaction";
import { getSettings, saveSettings, AppSettings, CompanyInfo, getAccounts, updateAccount, saveAccount, generateId, getAccountCurrenciesWithTransactions, recalculateAllBalances, importExcelData } from "@/lib/storage";
import { getSubscriptionStatus, activateWithCode, deactivateSubscription, resetTransactionCount, getFreeLimit, SubscriptionStatus, CONTACT_INFO } from "@/lib/subscription";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, ThemesList, ThemeName } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme, themeName, setThemeName } = useTheme();
  const [showThemeModal, setShowThemeModal] = useState(false);
  const navigation = useNavigation<NavigationProp>();

  const [settings, setSettings] = useState<AppSettings>({
    activeCurrencies: ["USD", "IQD", "EUR"],
    defaultCurrency: "USD",
    company: { name: "", address: "", phone: "" },
    cities: [],
  });
  const [showCitiesModal, setShowCitiesModal] = useState(false);
  const [newCity, setNewCity] = useState("");

  const [accounts, setAccounts] = useState<Account[]>([]);
  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showCurrencyModal, setShowCurrencyModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showAccountsModal, setShowAccountsModal] = useState(false);
  const [showEditAccountModal, setShowEditAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [lockedCurrencies, setLockedCurrencies] = useState<string[]>([]);
  const [showRecalculateDialog, setShowRecalculateDialog] = useState(false);
  const [showDeleteDataDialog, setShowDeleteDataDialog] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<SubscriptionStatus>({
    isSubscribed: false,
    transactionCount: 0,
    remainingFree: getFreeLimit(),
    isLimitReached: false,
  });
  const [activationCode, setActivationCode] = useState("");

  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
  }, []);

  const loadSubscriptionStatus = useCallback(async () => {
    const status = await getSubscriptionStatus();
    setSubscriptionStatus(status);
  }, []);

  const loadAccounts = useCallback(async () => {
    const acc = await getAccounts();
    setAccounts(acc.filter(a => a.type !== "system"));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
      loadAccounts();
      loadSubscriptionStatus();
    }, [loadSettings, loadAccounts, loadSubscriptionStatus])
  );

  const toggleAccountLock = async (account: Account) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await updateAccount(account.id, { isLocked: !account.isLocked });
    loadAccounts();
  };

  const openEditAccount = async (account: Account) => {
    setShowAccountsModal(false);
    const locked = await getAccountCurrenciesWithTransactions(account.id);
    setLockedCurrencies(locked);
    setEditingAccount({ 
      ...account, 
      currencies: account.currencies || [account.currency] 
    });
    setTimeout(() => {
      setShowEditAccountModal(true);
    }, 300);
  };

  const toggleEditCurrency = (code: string) => {
    if (!editingAccount) return;
    if (lockedCurrencies.includes(code)) {
      Alert.alert("تنبيه", "لا يمكن إزالة هذه العملة لأنها مستخدمة في قيود سابقة");
      return;
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const currencies = editingAccount.currencies || [editingAccount.currency];
    
    if (currencies.includes(code)) {
      if (currencies.length === 1) {
        Alert.alert("تنبيه", "يجب أن يبقى عملة واحدة على الأقل");
        return;
      }
      const newCurrencies = currencies.filter((c) => c !== code);
      let newDefault = editingAccount.currency;
      if (editingAccount.currency === code) {
        newDefault = newCurrencies[0];
      }
      setEditingAccount({ ...editingAccount, currencies: newCurrencies, currency: newDefault });
    } else {
      setEditingAccount({ ...editingAccount, currencies: [...currencies, code] });
    }
  };

  const saveEditedAccount = async () => {
    if (!editingAccount) return;
    if (!editingAccount.name.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم الحساب");
      return;
    }
    await updateAccount(editingAccount.id, {
      name: editingAccount.name,
      address: editingAccount.address,
      phone: editingAccount.phone,
      currency: editingAccount.currency,
      currencies: editingAccount.currencies,
    });
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowEditAccountModal(false);
    setEditingAccount(null);
    setLockedCurrencies([]);
    loadAccounts();
    setTimeout(() => {
      setShowAccountsModal(true);
    }, 300);
  };

  const openNewAccount = () => {
    setShowAccountsModal(false);
    navigation.navigate("NewAccount");
  };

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

  const pickLogo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const base64Logo = `data:image/jpeg;base64,${result.assets[0].base64}`;
      const newSettings = { ...settings, company: { ...settings.company, logo: base64Logo } };
      setSettings(newSettings);
      await saveSettings(newSettings);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  };

  const removeLogo = async () => {
    const newSettings = { ...settings, company: { ...settings.company, logo: undefined } };
    setSettings(newSettings);
    await saveSettings(newSettings);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const addCity = async () => {
    if (!newCity.trim()) return;
    if (settings.cities?.includes(newCity.trim())) {
      Alert.alert("تنبيه", "المدينة موجودة بالفعل");
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const newCities = [...(settings.cities || []), newCity.trim()];
    const newSettings = { ...settings, cities: newCities };
    setSettings(newSettings);
    await saveSettings(newSettings);
    setNewCity("");
  };

  const removeCity = async (city: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const newCities = settings.cities?.filter(c => c !== city) || [];
    const newSettings = { ...settings, cities: newCities };
    setSettings(newSettings);
    await saveSettings(newSettings);
  };

  const backupToDevice = async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const data = await AsyncStorage.multiGet(keys);
      const backupData = Object.fromEntries(data);
      
      const backupString = JSON.stringify(backupData, null, 2);
      const fileName = `mohaseb_backup_${new Date().toISOString().split('T')[0]}.json`;
      
      const backupFile = new File(Paths.cache, fileName);
      await backupFile.write(backupString);
      
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(backupFile.uri);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        Alert.alert("نجاح", "تم حفظ النسخة الاحتياطية");
      }
    } catch (error) {
      Alert.alert("خطأ", "فشل إنشاء النسخة الاحتياطية");
    }
  };

  const restoreFromDevice = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/json",
      });

      if (!result.canceled && result.assets[0]) {
        const restoreFile = new File(result.assets[0].uri);
        const content = await restoreFile.text();
        const backupData = JSON.parse(content);
        
        Alert.alert(
          "استعادة النسخة الاحتياطية",
          "سيتم استبدال جميع البيانات الحالية. هل أنت متأكد؟",
          [
            { text: "إلغاء", style: "cancel" },
            {
              text: "استعادة",
              style: "destructive",
              onPress: async () => {
                await AsyncStorage.clear();
                for (const [key, value] of Object.entries(backupData)) {
                  if (typeof value === "string") {
                    await AsyncStorage.setItem(key, value);
                  }
                }
                loadSettings();
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                Alert.alert("نجاح", "تم استعادة البيانات بنجاح");
              },
            },
          ]
        );
      }
    } catch (error) {
      Alert.alert("خطأ", "فشل استعادة النسخة الاحتياطية");
    }
  };

  const SettingsItem = ({ 
    icon, 
    label, 
    value, 
    onPress 
  }: { 
    icon: keyof typeof Feather.glyphMap; 
    label: string; 
    value?: string;
    onPress: () => void;
  }) => (
    <Pressable 
      onPress={onPress}
      style={[styles.settingsItem, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
    >
      <View style={styles.settingsItemLeft}>
        <View style={[styles.iconCircle, { backgroundColor: theme.primary + "15" }]}>
          <Feather name={icon} size={20} color={theme.primary} />
        </View>
        <View>
          <ThemedText type="body" style={{ fontWeight: "500" }}>{label}</ThemedText>
          {value ? (
            <ThemedText type="small" style={{ color: theme.textSecondary }}>{value}</ThemedText>
          ) : null}
        </View>
      </View>
      <Feather name="chevron-left" size={20} color={theme.textSecondary} />
    </Pressable>
  );

  return (
    <View style={[styles.container, { backgroundColor: theme.backgroundRoot }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: headerHeight + Spacing.xl,
          paddingBottom: tabBarHeight + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
      >
        <ThemedText type="h4" style={styles.sectionTitle}>الإعدادات العامة</ThemedText>

        <SettingsItem
          icon="briefcase"
          label="بيانات الشركة"
          value={settings.company?.name || "لم يتم الإعداد"}
          onPress={() => setShowCompanyModal(true)}
        />

        <SettingsItem
          icon="moon"
          label="مظهر التطبيق"
          value={ThemesList.find(t => t.id === themeName)?.name || "داكن"}
          onPress={() => setShowThemeModal(true)}
        />

        <SettingsItem
          icon="dollar-sign"
          label="العملات المفعلة"
          value={`${settings.activeCurrencies.length} عملات`}
          onPress={() => setShowCurrencyModal(true)}
        />

        <SettingsItem
          icon="map-pin"
          label="المدن"
          value={`${settings.cities?.length || 0} مدينة`}
          onPress={() => setShowCitiesModal(true)}
        />

        <SettingsItem
          icon="save"
          label="النسخ الاحتياطي"
          value="حفظ واستعادة البيانات"
          onPress={() => setShowBackupModal(true)}
        />

        <SettingsItem
          icon="refresh-cw"
          label="إعادة حساب الأرصدة"
          value="تصحيح الأرصدة من المعاملات"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowRecalculateDialog(true);
          }}
        />

        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>الاشتراك</ThemedText>

        <View style={[styles.subscriptionCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder }]}>
          <View style={styles.subscriptionHeader}>
            <View style={[styles.subscriptionIcon, { backgroundColor: subscriptionStatus.isSubscribed ? theme.success + "20" : theme.warning + "20" }]}>
              <Feather 
                name={subscriptionStatus.isSubscribed ? "check-circle" : "alert-circle"} 
                size={24} 
                color={subscriptionStatus.isSubscribed ? theme.success : theme.warning} 
              />
            </View>
            <View style={styles.subscriptionInfo}>
              <ThemedText type="h4">
                {subscriptionStatus.isSubscribed ? "مشترك" : "نسخة تجريبية"}
              </ThemedText>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {subscriptionStatus.isSubscribed 
                  ? "لديك وصول غير محدود للتطبيق" 
                  : `${subscriptionStatus.transactionCount} / ${getFreeLimit()} عملية مستخدمة`}
              </ThemedText>
            </View>
          </View>

          {!subscriptionStatus.isSubscribed && subscriptionStatus.remainingFree > 0 ? (
            <View style={[styles.progressBar, { backgroundColor: theme.border }]}>
              <View 
                style={[
                  styles.progressFill, 
                  { 
                    backgroundColor: subscriptionStatus.remainingFree < 20 ? theme.error : theme.primary,
                    width: `${(subscriptionStatus.transactionCount / getFreeLimit()) * 100}%` 
                  }
                ]} 
              />
            </View>
          ) : null}

          {subscriptionStatus.isSubscribed ? (
            <View style={styles.subscriptionActions}>
              <ThemedText type="small" style={{ color: theme.success }}>
                الكود: {subscriptionStatus.activationCode || "مفعل"}
              </ThemedText>
              <Pressable
                onPress={async () => {
                  await deactivateSubscription();
                  loadSubscriptionStatus();
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }}
                style={[styles.subscriptionButton, { backgroundColor: theme.error + "15", borderColor: theme.error }]}
              >
                <Feather name="x-circle" size={16} color={theme.error} />
                <ThemedText style={{ color: theme.error }}>إلغاء الاشتراك</ThemedText>
              </Pressable>
            </View>
          ) : (
            <View style={{ gap: Spacing.md }}>
              <View style={[styles.contactInfo, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  للحصول على كود التفعيل، تواصل معنا:
                </ThemedText>
                <View style={styles.subscriptionActions}>
                  <Pressable
                    onPress={() => Linking.openURL(`tel:${CONTACT_INFO.phone}`)}
                    style={[styles.subscriptionButton, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
                  >
                    <Feather name="phone" size={16} color={theme.primary} />
                    <ThemedText style={{ color: theme.primary }}>اتصال</ThemedText>
                  </Pressable>
                  <Pressable
                    onPress={() => Linking.openURL(`https://wa.me/${CONTACT_INFO.whatsapp.replace(/^0/, "964")}`)}
                    style={[styles.subscriptionButton, { backgroundColor: "#25D36620", borderColor: "#25D366" }]}
                  >
                    <Feather name="message-circle" size={16} color="#25D366" />
                    <ThemedText style={{ color: "#25D366" }}>واتساب</ThemedText>
                  </Pressable>
                </View>
              </View>

              <View style={styles.codeInputRow}>
                <TextInput
                  value={activationCode}
                  onChangeText={setActivationCode}
                  placeholder="أدخل كود التفعيل"
                  placeholderTextColor={theme.textSecondary}
                  style={[styles.codeInput, { backgroundColor: theme.backgroundDefault, borderColor: theme.border, color: theme.text }]}
                  autoCapitalize="characters"
                />
                <Pressable
                  onPress={async () => {
                    if (!activationCode.trim()) {
                      Alert.alert("خطأ", "الرجاء إدخال كود التفعيل");
                      return;
                    }
                    const success = await activateWithCode(activationCode);
                    if (success) {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      Alert.alert("تم التفعيل", "تم تفعيل الاشتراك بنجاح!");
                      setActivationCode("");
                      loadSubscriptionStatus();
                    } else {
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
                      Alert.alert("خطأ", "كود التفعيل غير صحيح");
                    }
                  }}
                  style={[styles.activateButton, { backgroundColor: theme.success }]}
                >
                  <Feather name="check" size={20} color="#FFFFFF" />
                </Pressable>
              </View>
            </View>
          )}
        </View>

        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>إدارة الحسابات</ThemedText>

        <SettingsItem
          icon="download"
          label="استيراد بيانات"
          value={importLoading ? "جاري الاستيراد..." : "استيراد من ملف إكسل"}
          onPress={() => {
            if (!importLoading) {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setShowImportDialog(true);
            }
          }}
        />

        <SettingsItem
          icon="users"
          label="الحسابات"
          value={`${accounts.length} حساب`}
          onPress={() => setShowAccountsModal(true)}
        />
      </ScrollView>

      <Modal visible={showCompanyModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">بيانات الشركة</ThemedText>
            <Pressable onPress={() => setShowCompanyModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={styles.logoSection}>
              {settings.company?.logo ? (
                <View style={styles.logoPreview}>
                  <Image source={{ uri: settings.company.logo }} style={styles.logoImage} />
                  <View style={styles.logoActions}>
                    <Pressable onPress={pickLogo} style={[styles.logoButton, { backgroundColor: theme.primary }]}>
                      <Feather name="edit-2" size={16} color="#FFFFFF" />
                      <ThemedText type="small" style={{ color: "#FFFFFF" }}>تغيير</ThemedText>
                    </Pressable>
                    <Pressable onPress={removeLogo} style={[styles.logoButton, { backgroundColor: theme.error }]}>
                      <Feather name="trash-2" size={16} color="#FFFFFF" />
                      <ThemedText type="small" style={{ color: "#FFFFFF" }}>حذف</ThemedText>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Pressable onPress={pickLogo} style={[styles.logoPlaceholder, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                  <Feather name="image" size={40} color={theme.textSecondary} />
                  <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.sm }}>اضغط لإضافة اللوجو</ThemedText>
                </Pressable>
              )}
            </View>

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
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showCurrencyModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">العملات المفعلة</ThemedText>
            <Pressable onPress={() => setShowCurrencyModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning }]}>
              <Feather name="info" size={16} color={theme.warning} />
              <ThemedText type="small" style={{ color: theme.warning, flex: 1 }}>
                يجب تفعيل عملة واحدة على الأقل. العملة الافتراضية تُستخدم عند إنشاء معاملات جديدة.
              </ThemedText>
            </View>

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
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showThemeModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">مظهر التطبيق</ThemedText>
            <Pressable onPress={() => setShowThemeModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
              <Feather name="info" size={16} color={theme.primary} />
              <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
                اختر المظهر المناسب لك. التغيير يُطبق فوراً.
              </ThemedText>
            </View>

            <View style={styles.themeGrid}>
              {ThemesList.map((themeOption) => {
                const isSelected = themeName === themeOption.id;
                return (
                  <Pressable
                    key={themeOption.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      setThemeName(themeOption.id);
                    }}
                    style={[
                      styles.themeCard,
                      { 
                        backgroundColor: themeOption.preview.bg,
                        borderColor: isSelected ? themeOption.preview.accent : theme.border,
                        borderWidth: isSelected ? 3 : 1,
                      },
                    ]}
                  >
                    <View style={[styles.themePreviewAccent, { backgroundColor: themeOption.preview.accent }]} />
                    <ThemedText 
                      type="body" 
                      style={{ 
                        color: themeOption.id === "light" ? "#1A1A1A" : "#FFFFFF",
                        fontWeight: isSelected ? "700" : "500",
                        marginTop: Spacing.sm,
                      }}
                    >
                      {themeOption.name}
                    </ThemedText>
                    {isSelected ? (
                      <View style={[styles.selectedBadge, { backgroundColor: themeOption.preview.accent }]}>
                        <Feather name="check" size={14} color={themeOption.id === "ocean" ? "#0A192F" : "#FFFFFF"} />
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showCitiesModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">إدارة المدن</ThemedText>
            <Pressable onPress={() => setShowCitiesModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
              <Feather name="info" size={16} color={theme.primary} />
              <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
                أضف المدن التي تحول إليها لاختيارها بسهولة عند تسجيل الحوالات.
              </ThemedText>
            </View>

            <View style={styles.addCityRow}>
              <TextInput
                style={[styles.cityInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                placeholder="أدخل اسم المدينة"
                placeholderTextColor={theme.textSecondary}
                value={newCity}
                onChangeText={setNewCity}
                textAlign="right"
                onSubmitEditing={addCity}
              />
              <Pressable onPress={addCity} style={[styles.addCityButton, { backgroundColor: theme.primary }]}>
                <Feather name="plus" size={20} color="#FFFFFF" />
              </Pressable>
            </View>

            {settings.cities?.length > 0 ? (
              <View style={styles.citiesList}>
                {settings.cities.map((city) => (
                  <View key={city} style={[styles.cityItem, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
                    <View style={styles.cityInfo}>
                      <Feather name="map-pin" size={18} color={theme.primary} />
                      <ThemedText type="body">{city}</ThemedText>
                    </View>
                    <Pressable onPress={() => removeCity(city)}>
                      <Feather name="trash-2" size={18} color={theme.error} />
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.emptyCities}>
                <Feather name="map" size={40} color={theme.textSecondary} />
                <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
                  لم تتم إضافة أي مدن بعد
                </ThemedText>
              </View>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={showBackupModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">النسخ الاحتياطي</ThemedText>
            <Pressable onPress={() => setShowBackupModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <View style={styles.modalContent}>
            <View style={[styles.infoBox, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
              <Feather name="info" size={16} color={theme.primary} />
              <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
                يُنصح بإنشاء نسخة احتياطية بشكل دوري لحماية بياناتك.
              </ThemedText>
            </View>

            <Pressable 
              onPress={backupToDevice}
              style={[styles.backupOption, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.success + "15" }]}>
                <Feather name="download" size={24} color={theme.success} />
              </View>
              <View style={styles.backupOptionText}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>نسخ إلى الجهاز</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  حفظ نسخة احتياطية على جهازك
                </ThemedText>
              </View>
              <Feather name="chevron-left" size={20} color={theme.textSecondary} />
            </Pressable>

            <Pressable 
              onPress={restoreFromDevice}
              style={[styles.backupOption, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.warning + "15" }]}>
                <Feather name="upload" size={24} color={theme.warning} />
              </View>
              <View style={styles.backupOptionText}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>استعادة من الجهاز</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  استعادة نسخة احتياطية من ملف
                </ThemedText>
              </View>
              <Feather name="chevron-left" size={20} color={theme.textSecondary} />
            </Pressable>

            <Pressable
              onPress={() => {
                setShowBackupModal(false);
                setShowDeleteDataDialog(true);
              }}
              style={[styles.backupOption, { backgroundColor: theme.error + "10", borderColor: theme.error }]}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.error + "15" }]}>
                <Feather name="trash-2" size={24} color={theme.error} />
              </View>
              <View style={styles.backupOptionText}>
                <ThemedText type="body" style={{ fontWeight: "600", color: theme.error }}>حذف جميع البيانات</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  مسح كل البيانات والبدء من جديد
                </ThemedText>
              </View>
              <Feather name="chevron-left" size={20} color={theme.error} />
            </Pressable>

            <View style={[styles.backupOption, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, opacity: 0.6 }]}>
              <View style={[styles.iconCircle, { backgroundColor: theme.textSecondary + "15" }]}>
                <Feather name="cloud" size={24} color={theme.textSecondary} />
              </View>
              <View style={styles.backupOptionText}>
                <ThemedText type="body" style={{ fontWeight: "600", color: theme.textSecondary }}>Google Drive</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  قريباً - النسخ الاحتياطي السحابي
                </ThemedText>
              </View>
              <Feather name="lock" size={20} color={theme.textSecondary} />
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={showAccountsModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">إدارة الحسابات</ThemedText>
            <View style={styles.headerActions}>
              <Pressable onPress={openNewAccount} style={[styles.addButton, { backgroundColor: theme.primary }]}>
                <Feather name="plus" size={20} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setShowAccountsModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="x" size={24} color={theme.text} />
              </Pressable>
            </View>
          </View>

          <FlatList
            data={accounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ padding: Spacing.lg }}
            renderItem={({ item }) => {
              const typeIcons: Record<string, keyof typeof Feather.glyphMap> = {
                client: "user",
                supplier: "truck",
                bank: "credit-card",
                cash: "dollar-sign",
              };
              return (
                <View
                  style={[
                    styles.accountItem,
                    { 
                      backgroundColor: item.isLocked ? theme.backgroundSecondary : theme.backgroundDefault,
                      borderColor: item.isLocked ? theme.warning : theme.cardBorder,
                    },
                  ]}
                >
                  <View style={styles.accountInfo}>
                    <View style={[styles.accountIcon, { backgroundColor: item.isLocked ? theme.warning + "20" : theme.primary + "15" }]}>
                      <Feather name={typeIcons[item.type] || "folder"} size={20} color={item.isLocked ? theme.warning : theme.primary} />
                    </View>
                    <View style={styles.accountDetails}>
                      <View style={styles.accountNameRow}>
                        <ThemedText type="body" style={{ fontWeight: "600" }}>
                          {item.name}
                        </ThemedText>
                        {item.isLocked ? (
                          <View style={[styles.lockedBadge, { backgroundColor: theme.warning + "20" }]}>
                            <Feather name="lock" size={12} color={theme.warning} />
                            <ThemedText type="small" style={{ color: theme.warning }}>مقفل</ThemedText>
                          </View>
                        ) : null}
                      </View>
                      <ThemedText type="small" style={{ color: theme.textSecondary }}>
                        {getAccountTypeName(item.type)} - {item.currency}
                      </ThemedText>
                    </View>
                  </View>
                  <View style={styles.accountActions}>
                    <Pressable
                      onPress={() => openEditAccount(item)}
                      style={[styles.actionButton, { backgroundColor: theme.primary + "15" }]}
                    >
                      <Feather name="edit-2" size={16} color={theme.primary} />
                    </Pressable>
                    <Pressable
                      onPress={() => toggleAccountLock(item)}
                      style={[styles.actionButton, { backgroundColor: item.isLocked ? theme.success + "15" : theme.warning + "15" }]}
                    >
                      <Feather name={item.isLocked ? "unlock" : "lock"} size={16} color={item.isLocked ? theme.success : theme.warning} />
                    </Pressable>
                  </View>
                </View>
              );
            }}
            ListEmptyComponent={
              <View style={styles.emptyState}>
                <Feather name="users" size={48} color={theme.textSecondary} />
                <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
                  لا توجد حسابات
                </ThemedText>
                <Button onPress={openNewAccount} style={{ marginTop: Spacing.lg }}>
                  إنشاء حساب جديد
                </Button>
              </View>
            }
          />
        </View>
      </Modal>

      <Modal visible={showEditAccountModal} animationType="slide" presentationStyle="formSheet">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">تعديل الحساب</ThemedText>
            <Pressable onPress={() => setShowEditAccountModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {editingAccount ? (
            <ScrollView contentContainerStyle={styles.modalContent}>
              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  اسم الحساب
                </ThemedText>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  placeholder="اسم الحساب"
                  placeholderTextColor={theme.textSecondary}
                  value={editingAccount.name}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, name: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  العنوان
                </ThemedText>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  placeholder="عنوان الحساب"
                  placeholderTextColor={theme.textSecondary}
                  value={editingAccount.address || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, address: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  رقم الهاتف
                </ThemedText>
                <TextInput
                  style={[styles.textInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  placeholder="رقم الهاتف"
                  placeholderTextColor={theme.textSecondary}
                  value={editingAccount.phone || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, phone: text })}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              <View style={styles.inputGroup}>
                <ThemedText type="small" style={[styles.inputLabel, { color: theme.textSecondary }]}>
                  العملات التي يتعامل بها الحساب
                </ThemedText>
                <View style={styles.currencyEditGrid}>
                  {settings.activeCurrencies.map((code) => {
                    const curr = CURRENCIES.find((c) => c.code === code);
                    const isSelected = (editingAccount.currencies || [editingAccount.currency]).includes(code);
                    const isLocked = lockedCurrencies.includes(code);
                    return (
                      <Pressable
                        key={code}
                        onPress={() => toggleEditCurrency(code)}
                        style={[
                          styles.currencyEditChip,
                          {
                            backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                            borderColor: isLocked ? theme.warning : (isSelected ? theme.primary : theme.border),
                          },
                        ]}
                      >
                        <ThemedText
                          type="small"
                          style={{ color: isSelected ? "#FFFFFF" : theme.text }}
                        >
                          {curr?.symbol} {code}
                        </ThemedText>
                        {isLocked ? (
                          <Feather name="lock" size={12} color={isSelected ? "#FFFFFF" : theme.warning} />
                        ) : isSelected ? (
                          <Feather name="check" size={12} color="#FFFFFF" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
                {lockedCurrencies.length > 0 ? (
                  <View style={[styles.infoBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning, marginTop: Spacing.sm }]}>
                    <Feather name="lock" size={14} color={theme.warning} />
                    <ThemedText type="small" style={{ color: theme.warning, flex: 1 }}>
                      العملات المقفلة لا يمكن إزالتها لوجود قيود عليها
                    </ThemedText>
                  </View>
                ) : null}
              </View>

              <View style={[styles.infoBox, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
                <Feather name="info" size={16} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
                  نوع الحساب لا يمكن تغييره
                </ThemedText>
              </View>

              <Button onPress={saveEditedAccount} style={{ marginTop: Spacing.lg }}>
                حفظ التغييرات
              </Button>
            </ScrollView>
          ) : null}
        </View>
      </Modal>

      <ConfirmDialog
        visible={showRecalculateDialog}
        title="إعادة حساب الأرصدة"
        message="سيتم إعادة حساب جميع أرصدة الحسابات من المعاملات. هل تريد المتابعة؟"
        confirmText="متابعة"
        cancelText="إلغاء"
        onCancel={() => setShowRecalculateDialog(false)}
        onConfirm={async () => {
          setShowRecalculateDialog(false);
          await recalculateAllBalances();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        }}
      />

      <ConfirmDialog
        visible={showImportDialog}
        title="استيراد بيانات"
        message="سيتم استيراد البيانات من ملف إكسل وإنشاء الحسابات والقيود. هل تريد المتابعة؟"
        confirmText="استيراد"
        cancelText="إلغاء"
        onCancel={() => setShowImportDialog(false)}
        onConfirm={async () => {
          setShowImportDialog(false);
          setImportLoading(true);
          try {
            const stats = await importExcelData();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            Alert.alert(
              "تم الاستيراد",
              `تم إنشاء ${stats.accountsCreated} حساب واستيراد ${stats.transactionsImported} قيد بنجاح`
            );
            loadAccounts();
          } catch (error) {
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
            Alert.alert("خطأ", "فشل استيراد البيانات. الرجاء المحاولة مرة أخرى.");
          } finally {
            setImportLoading(false);
          }
        }}
      />

      <ConfirmDialog
        visible={showDeleteDataDialog}
        title="تحذير"
        message="سيتم حذف جميع البيانات بشكل نهائي. هل أنت متأكد؟"
        confirmText="نعم، حذف"
        cancelText="إلغاء"
        destructive
        onCancel={() => setShowDeleteDataDialog(false)}
        onConfirm={async () => {
          setShowDeleteDataDialog(false);
          try {
            const keys = await AsyncStorage.getAllKeys();
            await AsyncStorage.multiRemove(keys);
            const { initializeSystemAccounts } = await import("@/lib/storage");
            await initializeSystemAccounts();
            loadSettings();
            loadAccounts();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          } catch (error) {
            console.error("Failed to delete data:", error);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  sectionTitle: { marginBottom: Spacing.lg },
  settingsItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  settingsItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalContainer: { flex: 1 },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  closeButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  modalContent: {
    padding: Spacing.lg,
  },
  logoSection: {
    alignItems: "center",
    marginBottom: Spacing.xl,
  },
  logoPlaceholder: {
    width: 150,
    height: 150,
    borderRadius: BorderRadius.xl,
    borderWidth: 2,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
  },
  logoPreview: {
    alignItems: "center",
  },
  logoImage: {
    width: 120,
    height: 120,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.md,
  },
  logoActions: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  logoButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
  },
  inputGroup: {
    marginBottom: Spacing.lg,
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
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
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
  backupOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    marginBottom: Spacing.md,
    gap: Spacing.md,
  },
  backupOptionText: {
    flex: 1,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  accountItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  accountInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  accountIcon: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  accountDetails: {
    flex: 1,
  },
  accountNameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  lockedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  accountActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  actionButton: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
  currencyEditGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  currencyEditChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  addCityRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginBottom: Spacing.lg,
  },
  cityInput: {
    flex: 1,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    fontSize: 16,
  },
  addCityButton: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  citiesList: {
    gap: Spacing.sm,
  },
  cityItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  cityInfo: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  emptyCities: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing["3xl"],
  },
  themeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.md,
    justifyContent: "space-between",
  },
  themeCard: {
    width: "47%",
    aspectRatio: 1.2,
    borderRadius: BorderRadius.xl,
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.lg,
    position: "relative",
  },
  themePreviewAccent: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.full,
  },
  selectedBadge: {
    position: "absolute",
    top: Spacing.sm,
    left: Spacing.sm,
    width: 24,
    height: 24,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  subscriptionCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.md,
  },
  subscriptionHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  subscriptionIcon: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  subscriptionInfo: {
    flex: 1,
    gap: 4,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 4,
  },
  subscriptionActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  subscriptionButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  contactInfo: {
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  codeInputRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    alignItems: "center",
  },
  codeInput: {
    flex: 1,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    fontSize: 16,
    fontWeight: "600",
  },
  activateButton: {
    width: 48,
    height: 48,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
});
