import React, { useState, useCallback } from "react";
import { View, StyleSheet, ScrollView, Pressable, Switch, TextInput, Modal, Image, Alert, Platform, FlatList, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather, FontAwesome } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import * as ImagePicker from "expo-image-picker";
import { Paths, File } from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Linking from "expo-linking";
import * as SecureStore from "expo-secure-store";

import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CURRENCIES, Account, ACCOUNT_TYPES, getAccountTypeName } from "@/types/transaction";
import { getSettings, saveSettings, AppSettings, CompanyInfo, getAccounts, generateId, recalculateAllBalances, importExcelData, importBalanceSheet } from "@/lib/storage";
import { getApiUrl } from "@/lib/query-client";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, ThemesList, ThemeName } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import { useSubscription } from "@/hooks/useSubscription";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useFontSettings, FontFamily, FontSizeLevel, FontWeightLevel, FONT_SIZE_LABELS, FONT_WEIGHT_LABELS, FONT_FAMILY_LABELS } from "@/contexts/FontSettingsContext";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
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
  const [showRecalculateDialog, setShowRecalculateDialog] = useState(false);
  const [showDeleteDataDialog, setShowDeleteDataDialog] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [showFontModal, setShowFontModal] = useState(false);
  const [contactInfo, setContactInfo] = useState({ whatsapp: "", phone: "", facebook: "", website: "" });
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null);
  const [backupDest, setBackupDest] = useState<"device" | "email">("device");
  const [driveEmail, setDriveEmail] = useState("");
  const [drivePassword, setDrivePassword] = useState("");
  const [driveConnected, setDriveConnected] = useState(false);
  const [showBackupDestModal, setShowBackupDestModal] = useState(false);
  const [showDriveCredsModal, setShowDriveCredsModal] = useState(false);
  const [backupSending, setBackupSending] = useState(false);
  const [currencySearch, setCurrencySearch] = useState("");
  const { status: subStatus, showModal: showSubModal, closeModal: closeSubModal, openModal: openSubModal, refresh: refreshSub } = useSubscription();
  const { fontFamily, fontSizeLevel, fontWeightLevel, setFontFamily, setFontSizeLevel, setFontWeightLevel } = useFontSettings();


  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
  }, []);

  const loadAccounts = useCallback(async () => {
    const acc = await getAccounts();
    setAccounts(acc.filter(a => a.type !== "system"));
  }, []);

  const loadContactInfo = useCallback(async () => {
    try {
      const res = await fetch(new URL("/api/contact-info", getApiUrl()).toString());
      const data = await res.json();
      setContactInfo({ whatsapp: data.whatsapp || "", phone: data.phone || "", facebook: data.facebook || "", website: data.website || "" });
    } catch {}
  }, []);

  // نسخ تلقائي صامت إلى الجهاز (بدون نافذة مشاركة)
  const autoBackupToDevice = useCallback(async () => {
    try {
      if (Platform.OS === "web") return;
      const keys = await AsyncStorage.getAllKeys();
      const data = await AsyncStorage.multiGet(keys);
      const backupString = JSON.stringify(Object.fromEntries(data));
      const now = new Date();
      const backupFile = new File(Paths.document || Paths.cache, "mohaseb_backup_latest.json");
      await backupFile.write(backupString);
      await AsyncStorage.setItem("last_auto_backup", now.toISOString());
      setLastBackupTime(now.toLocaleString("ar-IQ"));
    } catch {}
  }, []);

  // نسخ تلقائي إلى البريد الإلكتروني (جيميل)
  const autoBackupToEmail = useCallback(async (email: string, password: string) => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const data = await AsyncStorage.multiGet(keys);
      const backupData = JSON.stringify(Object.fromEntries(data));
      const fileName = `mohaseb_backup_${new Date().toISOString().split("T")[0]}.json`;
      const res = await fetch(new URL("/api/backup/email", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, backupData, fileName }),
      });
      if (res.ok) {
        const now = new Date();
        await AsyncStorage.setItem("last_auto_backup", now.toISOString());
        setLastBackupTime(now.toLocaleString("ar-IQ"));
      }
    } catch {}
  }, []);

  // تحميل إعدادات النسخ الاحتياطي ثم تشغيل النسخ التلقائي
  const loadAndAutoBackup = useCallback(async () => {
    try {
      const dest = (await AsyncStorage.getItem("backup_destination")) || "device";
      setBackupDest(dest as "device" | "email");
      const storedEmail = Platform.OS !== "web" ? await SecureStore.getItemAsync("drive_email").catch(() => null) : null;
      const storedPassword = Platform.OS !== "web" ? await SecureStore.getItemAsync("drive_password").catch(() => null) : null;
      if (storedEmail) { setDriveEmail(storedEmail); setDriveConnected(true); }

      if (dest === "device") {
        await autoBackupToDevice();
      } else if (dest === "email" && storedEmail && storedPassword) {
        await autoBackupToEmail(storedEmail, storedPassword);
      }
    } catch {}
  }, [autoBackupToDevice, autoBackupToEmail]);

  const loadLastBackup = useCallback(async () => {
    try {
      const val = await AsyncStorage.getItem("last_auto_backup");
      if (val) setLastBackupTime(new Date(val).toLocaleString("ar-IQ"));
    } catch {}
  }, []);

  // حفظ بيانات جوجل الإلكترونية بشكل آمن
  const saveDriveCreds = async () => {
    if (!driveEmail.trim() || !drivePassword.trim()) {
      Alert.alert("تنبيه", "يرجى إدخال البريد الإلكتروني وكلمة المرور");
      return;
    }
    try {
      setBackupSending(true);
      // اختبار الاتصال بالإرسال
      const testData = JSON.stringify({ test: true });
      const res = await fetch(new URL("/api/backup/email", getApiUrl()).toString(), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: driveEmail.trim(), password: drivePassword.trim(), backupData: testData, fileName: "test.json" }),
      });
      if (res.ok) {
        if (Platform.OS !== "web") {
          await SecureStore.setItemAsync("drive_email", driveEmail.trim());
          await SecureStore.setItemAsync("drive_password", drivePassword.trim());
        }
        await AsyncStorage.setItem("backup_destination", "email");
        setBackupDest("email");
        setDriveConnected(true);
        setShowDriveCredsModal(false);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        Alert.alert("نجاح", "تم الاتصال بجوجل بنجاح! سيتم إرسال النسخ الاحتياطية تلقائياً إلى بريدك.");
      } else {
        const err = await res.json().catch(() => ({}));
        Alert.alert("خطأ في الاتصال", err.details || "تأكد من البريد الإلكتروني وكلمة مرور التطبيق");
      }
    } catch {
      Alert.alert("خطأ", "فشل الاتصال. تأكد من الاتصال بالإنترنت.");
    } finally {
      setBackupSending(false);
    }
  };

  // قطع الاتصال بجوجل
  const disconnectDrive = async () => {
    try {
      if (Platform.OS !== "web") {
        await SecureStore.deleteItemAsync("drive_email").catch(() => {});
        await SecureStore.deleteItemAsync("drive_password").catch(() => {});
      }
      await AsyncStorage.setItem("backup_destination", "device");
      setBackupDest("device");
      setDriveConnected(false);
      setDriveEmail("");
      setDrivePassword("");
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {}
  };

  useFocusEffect(
    useCallback(() => {
      loadSettings();
      loadAccounts();
      loadContactInfo();
      loadLastBackup();
      loadAndAutoBackup();
    }, [loadSettings, loadAccounts, loadContactInfo, loadLastBackup, loadAndAutoBackup])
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

  const pickLogo = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0]) {
      const asset = result.assets[0];
      const uri = asset.uri || "";
      let mimeType = asset.mimeType || "image/jpeg";
      if (!asset.mimeType) {
        const ext = uri.split(".").pop()?.toLowerCase();
        if (ext === "png") mimeType = "image/png";
        else if (ext === "jpg" || ext === "jpeg") mimeType = "image/jpeg";
        else if (ext === "webp") mimeType = "image/webp";
        else if (ext === "gif") mimeType = "image/gif";
        else if (ext === "bmp") mimeType = "image/bmp";
        else if (ext === "svg") mimeType = "image/svg+xml";
      }
      const base64Logo = `data:${mimeType};base64,${asset.base64}`;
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

      if (Platform.OS === "web") {
        const blob = new Blob([backupString], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        const backupFile = new File(Paths.cache, fileName);
        await backupFile.write(backupString);
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(backupFile.uri);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        } else {
          Alert.alert("نجاح", "تم حفظ النسخة الاحتياطية");
        }
      }
    } catch (error) {
      Alert.alert("خطأ", "فشل إنشاء النسخة الاحتياطية");
    }
  };

  const restoreFromDevice = async () => {
    try {
      if (Platform.OS === "web") {
        const input = document.createElement("input");
        input.type = "file";
        input.accept = ".json,application/json";
        input.onchange = async (e: any) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = async (event) => {
            try {
              const content = event.target?.result as string;
              const backupData = JSON.parse(content);
              const confirmRestore = window.confirm("سيتم استبدال جميع البيانات الحالية. هل أنت متأكد؟");
              if (confirmRestore) {
                await AsyncStorage.clear();
                for (const [key, value] of Object.entries(backupData)) {
                  if (typeof value === "string") {
                    await AsyncStorage.setItem(key, value);
                  }
                }
                loadSettings();
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                window.alert("تم استعادة البيانات بنجاح");
              }
            } catch {
              window.alert("فشل قراءة ملف النسخة الاحتياطية");
            }
          };
          reader.readAsText(file);
        };
        input.click();
        return;
      }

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
          <Feather name={icon} size={18} color={theme.primary} />
        </View>
        <View>
          <ThemedText type="small" style={{ fontWeight: "500" }}>{label}</ThemedText>
          {value ? (
            <ThemedText type="caption" style={{ color: theme.textSecondary }}>{value}</ThemedText>
          ) : null}
        </View>
      </View>
      <Feather name="chevron-left" size={18} color={theme.textSecondary} />
    </Pressable>
  );

  return (
    <GradientBackground>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
      >
        {!subStatus.isReviewMode ? (
          <>
            <ThemedText type="h4" style={styles.sectionTitle}>الاشتراك</ThemedText>

            <View style={[styles.subscriptionCard, {
              backgroundColor: (!subStatus.isTrial && subStatus.isSubscribed) ? theme.success + "12"
                : subStatus.isExpired || subStatus.isTrialExceeded ? theme.error + "12"
                : theme.primary + "10",
              borderColor: (!subStatus.isTrial && subStatus.isSubscribed) ? theme.success
                : subStatus.isExpired || subStatus.isTrialExceeded ? theme.error
                : theme.primary,
            }]}>
              <View style={styles.subscriptionRow}>
                <Feather
                  name={(!subStatus.isTrial && subStatus.isSubscribed) ? "check-circle" : subStatus.isExpired || subStatus.isTrialExceeded ? "alert-circle" : "clock"}
                  size={24}
                  color={(!subStatus.isTrial && subStatus.isSubscribed) ? theme.success : subStatus.isExpired || subStatus.isTrialExceeded ? theme.error : theme.primary}
                />
                <View style={{ flex: 1, marginRight: Spacing.md }}>
                  <ThemedText type="h4" style={{
                    color: (!subStatus.isTrial && subStatus.isSubscribed) ? theme.success
                      : subStatus.isExpired || subStatus.isTrialExceeded ? theme.error
                      : theme.primary
                  }}>
                    {(!subStatus.isTrial && subStatus.isSubscribed)
                      ? "الاشتراك فعال"
                      : subStatus.isExpired
                      ? "انتهى الاشتراك"
                      : subStatus.isTrialExceeded
                      ? "انتهت الفترة التجريبية"
                      : "نسخة تجريبية"}
                  </ThemedText>

                  {(!subStatus.isTrial && subStatus.isSubscribed) ? (
                    <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                      متبقي {subStatus.daysRemaining} يوم
                      {subStatus.expiryDate ? `  |  ينتهي ${new Date(subStatus.expiryDate).toLocaleDateString("ar-IQ")}` : ""}
                    </ThemedText>
                  ) : subStatus.isTrialExceeded ? (
                    <ThemedText type="small" style={{ color: theme.error, marginTop: 2 }}>
                      استخدمت {subStatus.operationCount} / {subStatus.trialLimit} قيد — يجب التفعيل للمتابعة
                    </ThemedText>
                  ) : subStatus.isExpired ? (
                    <ThemedText type="small" style={{ color: theme.error, marginTop: 2 }}>
                      انتهت صلاحية الكود — يرجى تجديد الاشتراك
                    </ThemedText>
                  ) : (
                    <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                      {subStatus.operationCount} / {subStatus.trialLimit} قيد مستخدم — يمكنك التفعيل الآن
                    </ThemedText>
                  )}
                </View>
              </View>

              {(subStatus.isTrial || subStatus.isExpired || subStatus.isTrialExceeded) ? (
                <Pressable
                  onPress={openSubModal}
                  style={[styles.activateBtn, {
                    backgroundColor: subStatus.isTrialExceeded || subStatus.isExpired ? theme.error : theme.primary,
                  }]}
                >
                  <Feather name="unlock" size={15} color="#fff" />
                  <ThemedText style={[styles.activateBtnText]}>
                    {subStatus.isTrialExceeded || subStatus.isExpired ? "تفعيل البرنامج الآن" : "تواصل لتفعيل البرنامج"}
                  </ThemedText>
                </Pressable>
              ) : null}
            </View>
          </>
        ) : null}

        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>الإعدادات العامة</ThemedText>

        <SettingsItem
          icon="briefcase"
          label="بيانات الشركة"
          value={settings.company?.name || "لم يتم الإعداد"}
          onPress={() => setShowCompanyModal(true)}
        />

        <SettingsItem
          icon="moon"
          label="مظهر التطبيق"
          value={themeName === "light" ? "نهاري" : "ليلي"}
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
          value={
            backupDest === "email" && driveConnected
              ? (lastBackupTime ? `جوجل — آخر نسخة: ${lastBackupTime}` : `جوجل: ${driveEmail}`)
              : (lastBackupTime ? `جهاز — آخر نسخة: ${lastBackupTime}` : "اختر موقع الحفظ التلقائي")
          }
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

        <SettingsItem
          icon="type"
          label="إعدادات الخط"
          value={`${FONT_FAMILY_LABELS[fontFamily]} — ${FONT_SIZE_LABELS[fontSizeLevel]} — ${FONT_WEIGHT_LABELS[fontWeightLevel]}`}
          onPress={() => setShowFontModal(true)}
        />

        {/* قسم التواصل - أيقونات شبكات التواصل الحقيقية */}
        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>تواصل معنا</ThemedText>
        <View style={styles.contactIconsRow}>
          <View style={styles.contactIconWrapper}>
            <Pressable
              style={[styles.contactIconBtn, { backgroundColor: contactInfo.whatsapp ? "#25D366" : theme.border }]}
              onPress={() => {
                if (!contactInfo.whatsapp) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                Linking.openURL(`https://wa.me/${contactInfo.whatsapp.replace(/\D/g, "")}`).catch(() => {});
              }}
            >
              <FontAwesome name="whatsapp" size={22} color="#fff" />
            </Pressable>
            <ThemedText style={styles.contactIconLabel}>واتساب</ThemedText>
          </View>
          <View style={styles.contactIconWrapper}>
            <Pressable
              style={[styles.contactIconBtn, { backgroundColor: contactInfo.phone ? theme.primary : theme.border }]}
              onPress={() => {
                if (!contactInfo.phone) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                Linking.openURL(`tel:${contactInfo.phone}`).catch(() => {});
              }}
            >
              <Feather name="phone" size={18} color="#fff" />
            </Pressable>
            <ThemedText style={styles.contactIconLabel}>اتصال</ThemedText>
          </View>
          <View style={styles.contactIconWrapper}>
            <Pressable
              style={[styles.contactIconBtn, { backgroundColor: contactInfo.facebook ? "#1877F2" : theme.border }]}
              onPress={() => {
                if (!contactInfo.facebook) return;
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                Linking.openURL(contactInfo.facebook).catch(() => {});
              }}
            >
              <FontAwesome name="facebook" size={22} color="#fff" />
            </Pressable>
            <ThemedText style={styles.contactIconLabel}>فيسبوك</ThemedText>
          </View>
          {contactInfo.website ? (
            <View style={styles.contactIconWrapper}>
              <Pressable
                style={[styles.contactIconBtn, { backgroundColor: theme.primary }]}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  Linking.openURL(contactInfo.website).catch(() => {});
                }}
              >
                <Feather name="globe" size={18} color="#fff" />
              </Pressable>
              <ThemedText style={styles.contactIconLabel}>موقعنا</ThemedText>
            </View>
          ) : null}
        </View>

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
              <ThemedText type="small" style={[styles.inputLabel, { color: "#3D5A55" }]}>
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
              <ThemedText type="small" style={[styles.inputLabel, { color: "#3D5A55" }]}>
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
              <ThemedText type="small" style={[styles.inputLabel, { color: "#3D5A55" }]}>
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
            <Pressable onPress={() => { setShowCurrencyModal(false); setCurrencySearch(""); }} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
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

            {/* بحث عن العملة */}
            <View style={[styles.currencySearchBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <Feather name="search" size={16} color={theme.textSecondary} />
              <TextInput
                value={currencySearch}
                onChangeText={setCurrencySearch}
                placeholder="ابحث عن عملة..."
                placeholderTextColor={theme.textSecondary}
                style={[styles.currencySearchInput, { color: theme.text }]}
              />
              {currencySearch.length > 0 ? (
                <Pressable onPress={() => setCurrencySearch("")}>
                  <Feather name="x" size={15} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            <View style={styles.currencyList}>
              {CURRENCIES.filter((c) =>
                currencySearch.length === 0 ||
                c.name.includes(currencySearch) ||
                c.code.toLowerCase().includes(currencySearch.toLowerCase())
              ).map((currency) => {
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
              {[
                { id: "light" as const, name: "نهاري", icon: "sun" as const, bg: "#E0F5F0", accent: "#00896F", textColor: "#1A1A1A" },
                { id: "dark" as const,  name: "ليلي",  icon: "moon" as const, bg: "#003A2D", accent: "#00C9A7", textColor: "#FFFFFF" },
              ].map((themeOption) => {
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
                        backgroundColor: themeOption.bg,
                        borderColor: isSelected ? themeOption.accent : theme.border,
                        borderWidth: isSelected ? 3 : 1,
                      },
                    ]}
                  >
                    <Feather name={themeOption.icon} size={32} color={themeOption.accent} />
                    <ThemedText
                      type="body"
                      style={{
                        color: themeOption.textColor,
                        fontWeight: isSelected ? "700" : "500",
                        marginTop: Spacing.sm,
                      }}
                    >
                      {themeOption.name}
                    </ThemedText>
                    {isSelected ? (
                      <View style={[styles.selectedBadge, { backgroundColor: themeOption.accent }]}>
                        <Feather name="check" size={14} color="#FFFFFF" />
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

          <ScrollView contentContainerStyle={styles.modalContent}>
            {/* ── موقع النسخ التلقائي ── */}
            <ThemedText type="small" style={{ color: theme.textSecondary, fontWeight: "700", marginBottom: Spacing.sm }}>
              موقع النسخ الاحتياطي التلقائي
            </ThemedText>

            <View style={styles.destRow}>
              {/* بطاقة الجهاز */}
              <Pressable
                onPress={async () => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  await AsyncStorage.setItem("backup_destination", "device");
                  setBackupDest("device");
                }}
                style={[
                  styles.destCard,
                  {
                    backgroundColor: backupDest === "device" ? theme.primary + "15" : theme.backgroundDefault,
                    borderColor: backupDest === "device" ? theme.primary : theme.cardBorder,
                    borderWidth: backupDest === "device" ? 2 : 1,
                  },
                ]}
              >
                <View style={[styles.destIconCircle, { backgroundColor: backupDest === "device" ? theme.primary : theme.backgroundSecondary }]}>
                  <Feather name="smartphone" size={22} color={backupDest === "device" ? "#fff" : theme.textSecondary} />
                </View>
                <ThemedText type="small" style={{ fontWeight: "700", marginTop: Spacing.xs, color: backupDest === "device" ? theme.primary : theme.text }}>
                  نسخ إلى الجهاز
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", fontSize: 10, marginTop: 2 }}>
                  يحفظ تلقائياً في ذاكرة الجهاز
                </ThemedText>
                {backupDest === "device" ? (
                  <View style={[styles.destBadge, { backgroundColor: theme.primary }]}>
                    <Feather name="check" size={10} color="#fff" />
                    <ThemedText style={{ fontSize: 10, color: "#fff" }}>فعّال</ThemedText>
                  </View>
                ) : null}
              </Pressable>

              {/* بطاقة جوجل */}
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  if (driveConnected) {
                    AsyncStorage.setItem("backup_destination", "email");
                    setBackupDest("email");
                  } else {
                    setShowDriveCredsModal(true);
                  }
                }}
                style={[
                  styles.destCard,
                  {
                    backgroundColor: backupDest === "email" ? "#EA433515" : theme.backgroundDefault,
                    borderColor: backupDest === "email" ? "#EA4335" : theme.cardBorder,
                    borderWidth: backupDest === "email" ? 2 : 1,
                  },
                ]}
              >
                <View style={[styles.destIconCircle, { backgroundColor: backupDest === "email" ? "#EA4335" : theme.backgroundSecondary }]}>
                  <Feather name="mail" size={22} color={backupDest === "email" ? "#fff" : theme.textSecondary} />
                </View>
                <ThemedText type="small" style={{ fontWeight: "700", marginTop: Spacing.xs, color: backupDest === "email" ? "#EA4335" : theme.text }}>
                  نسخ إلى جوجل
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", fontSize: 10, marginTop: 2 }}>
                  {driveConnected ? driveEmail : "يرسل إلى بريد جوجل تلقائياً"}
                </ThemedText>
                {backupDest === "email" && driveConnected ? (
                  <View style={[styles.destBadge, { backgroundColor: "#EA4335" }]}>
                    <Feather name="check" size={10} color="#fff" />
                    <ThemedText style={{ fontSize: 10, color: "#fff" }}>فعّال</ThemedText>
                  </View>
                ) : null}
                {driveConnected ? (
                  <Pressable
                    onPress={(e) => { e.stopPropagation?.(); disconnectDrive(); }}
                    style={{ marginTop: Spacing.xs }}
                  >
                    <ThemedText style={{ fontSize: 10, color: theme.error }}>قطع الاتصال</ThemedText>
                  </Pressable>
                ) : (
                  <ThemedText style={{ fontSize: 10, color: "#4285F4", marginTop: Spacing.xs }}>إعداد الاتصال</ThemedText>
                )}
              </Pressable>
            </View>

            {/* آخر نسخة */}
            {lastBackupTime ? (
              <View style={[styles.infoBox, { backgroundColor: theme.success + "10", borderColor: theme.success, marginTop: Spacing.md }]}>
                <Feather name="check-circle" size={15} color={theme.success} />
                <ThemedText type="small" style={{ color: theme.success, flex: 1 }}>
                  آخر نسخة احتياطية: {lastBackupTime}
                </ThemedText>
              </View>
            ) : null}

            <View style={{ height: Spacing.lg }} />

            {/* ── العمليات اليدوية ── */}
            <ThemedText type="small" style={{ color: theme.textSecondary, fontWeight: "700", marginBottom: Spacing.sm }}>
              عمليات يدوية
            </ThemedText>

            <Pressable
              onPress={backupToDevice}
              style={[styles.backupOption, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
            >
              <View style={[styles.iconCircle, { backgroundColor: theme.success + "15" }]}>
                <Feather name="download" size={24} color={theme.success} />
              </View>
              <View style={styles.backupOptionText}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>تصدير نسخة الآن</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  حفظ نسخة يدوية على الجهاز أو مشاركتها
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
                <ThemedText type="body" style={{ fontWeight: "600" }}>استعادة من ملف</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>
                  استعادة نسخة احتياطية من ملف JSON
                </ThemedText>
              </View>
              <Feather name="chevron-left" size={20} color={theme.textSecondary} />
            </Pressable>

            <Pressable
              onPress={() => { setShowBackupModal(false); setShowDeleteDataDialog(true); }}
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
          </ScrollView>
        </View>
      </Modal>

      {/* ── موديل ربط جوجل — 3 خطوات ── */}
      <Modal visible={showDriveCredsModal} animationType="slide" transparent>
        <View style={styles.driveModalOverlay}>
          <View style={[styles.driveModalContainer, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>

            {/* رأس */}
            <View style={[styles.modalHeader, { paddingTop: Spacing.lg, paddingHorizontal: Spacing.lg, borderBottomWidth: 1, borderBottomColor: theme.cardBorder, paddingBottom: Spacing.md }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: "#4285F420", alignItems: "center", justifyContent: "center" }}>
                  <Feather name="mail" size={18} color="#4285F4" />
                </View>
                <ThemedText type="h3">ربط حساب جوجل</ThemedText>
              </View>
              <Pressable onPress={() => { setShowDriveCredsModal(false); setDrivePassword(""); }} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: Spacing.lg, paddingBottom: Spacing.xl + 20 }}>

              {/* ── الخطوة 1 ── */}
              <View style={[styles.driveStep, { borderColor: theme.cardBorder, backgroundColor: theme.backgroundSecondary }]}>
                <View style={[styles.driveStepNum, { backgroundColor: "#4285F4" }]}>
                  <ThemedText style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>1</ThemedText>
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText type="body" style={{ fontWeight: "700", marginBottom: 4 }}>افتح إعدادات جوجل</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, lineHeight: 18 }}>
                    اضغط الزر أدناه لفتح صفحة «كلمات مرور التطبيقات» في حسابك على جوجل
                  </ThemedText>
                  <Pressable
                    onPress={() => Linking.openURL("https://myaccount.google.com/apppasswords")}
                    style={[styles.driveOpenBtn, { backgroundColor: "#4285F4" }]}
                  >
                    <Feather name="external-link" size={15} color="#fff" />
                    <ThemedText style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>فتح إعدادات جوجل</ThemedText>
                  </Pressable>
                </View>
              </View>

              {/* ── الخطوة 2 ── */}
              <View style={[styles.driveStep, { borderColor: theme.cardBorder, backgroundColor: theme.backgroundSecondary }]}>
                <View style={[styles.driveStepNum, { backgroundColor: "#34A853" }]}>
                  <ThemedText style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>2</ThemedText>
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText type="body" style={{ fontWeight: "700", marginBottom: 4 }}>أنشئ كلمة مرور تطبيق</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, lineHeight: 18 }}>
                    {"في الصفحة التي فتحت:\n• اكتب اسماً مثل «محاسب» في حقل الاسم\n• اضغط «إنشاء» وستظهر كلمة مرور مكونة من 16 حرفاً\n• انسخها"}
                  </ThemedText>
                </View>
              </View>

              {/* ── الخطوة 3 ── */}
              <View style={[styles.driveStep, { borderColor: theme.cardBorder, backgroundColor: theme.backgroundSecondary }]}>
                <View style={[styles.driveStepNum, { backgroundColor: "#EA4335" }]}>
                  <ThemedText style={{ color: "#fff", fontWeight: "700", fontSize: 13 }}>3</ThemedText>
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText type="body" style={{ fontWeight: "700", marginBottom: Spacing.sm }}>أدخل بياناتك هنا</ThemedText>

                  <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4 }}>البريد الإلكتروني (جيميل)</ThemedText>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: theme.backgroundDefault, borderColor: theme.border, color: theme.text, marginBottom: Spacing.sm }]}
                    placeholder="example@gmail.com"
                    placeholderTextColor={theme.textSecondary}
                    value={driveEmail}
                    onChangeText={setDriveEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    textAlign="left"
                  />

                  <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4 }}>كلمة مرور التطبيق (16 حرف)</ThemedText>
                  <TextInput
                    style={[styles.textInput, { backgroundColor: theme.backgroundDefault, borderColor: theme.border, color: theme.text, marginBottom: Spacing.md }]}
                    placeholder="xxxx xxxx xxxx xxxx"
                    placeholderTextColor={theme.textSecondary}
                    value={drivePassword}
                    onChangeText={setDrivePassword}
                    secureTextEntry
                    textAlign="left"
                  />

                  <Pressable
                    onPress={saveDriveCreds}
                    disabled={backupSending}
                    style={[styles.saveBtn, { backgroundColor: backupSending ? theme.textSecondary : "#34A853", opacity: backupSending ? 0.7 : 1 }]}
                  >
                    {backupSending ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <Feather name="check-circle" size={18} color="#fff" />
                    )}
                    <ThemedText style={{ color: "#fff", fontWeight: "700", fontSize: 15 }}>
                      {backupSending ? "جارٍ الاتصال..." : "ربط الحساب"}
                    </ThemedText>
                  </Pressable>
                </View>
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* نافذة إعدادات الخط */}
      <Modal visible={showFontModal} animationType="slide" transparent>
        <View style={[styles.fontModalOverlay]}>
          <View style={[styles.fontModalContainer, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}>
            <View style={[styles.modalHeader, { paddingTop: Spacing.lg, borderBottomColor: theme.cardBorder, borderBottomWidth: 1, marginBottom: Spacing.lg }]}>
              <ThemedText type="h3">إعدادات الخط</ThemedText>
              <Pressable onPress={() => setShowFontModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing.xl }}>

              {/* نوع الخط */}
              <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm, fontWeight: "600" }}>نوع الخط</ThemedText>
              <View style={styles.fontOptionsRow}>
                {(["Tajawal", "Cairo"] as FontFamily[]).map(f => (
                  <Pressable
                    key={f}
                    onPress={() => { setFontFamily(f); Haptics.selectionAsync(); }}
                    style={[styles.fontOption, {
                      backgroundColor: fontFamily === f ? theme.primary + "20" : theme.backgroundSecondary,
                      borderColor: fontFamily === f ? theme.primary : theme.cardBorder,
                    }]}
                  >
                    <ThemedText type="small" style={{ color: fontFamily === f ? theme.primary : theme.text, fontWeight: fontFamily === f ? "700" : "400" }}>
                      {FONT_FAMILY_LABELS[f]}
                    </ThemedText>
                    <ThemedText style={{ fontSize: 11, color: theme.textSecondary, textAlign: "center" }}>
                      {f === "Tajawal" ? "تجوال" : "كايرو"}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              {/* حجم الخط */}
              <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm, marginTop: Spacing.lg, fontWeight: "600" }}>حجم الخط</ThemedText>
              <View style={styles.fontOptionsRow}>
                {(["sm", "md", "lg", "xl"] as FontSizeLevel[]).map(s => (
                  <Pressable
                    key={s}
                    onPress={() => { setFontSizeLevel(s); Haptics.selectionAsync(); }}
                    style={[styles.fontOption, {
                      backgroundColor: fontSizeLevel === s ? theme.primary + "20" : theme.backgroundSecondary,
                      borderColor: fontSizeLevel === s ? theme.primary : theme.cardBorder,
                    }]}
                  >
                    <ThemedText type="small" style={{ color: fontSizeLevel === s ? theme.primary : theme.text, fontWeight: fontSizeLevel === s ? "700" : "400" }}>
                      {FONT_SIZE_LABELS[s]}
                    </ThemedText>
                    <ThemedText style={{ fontSize: 10, color: theme.textSecondary }}>
                      {s === "sm" ? "أ" : s === "md" ? "أأ" : s === "lg" ? "أأأ" : "أأأأ"}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              {/* سمك الخط */}
              <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm, marginTop: Spacing.lg, fontWeight: "600" }}>سمك الخط</ThemedText>
              <View style={styles.fontOptionsRow}>
                {(["normal", "medium", "bold"] as FontWeightLevel[]).map(w => (
                  <Pressable
                    key={w}
                    onPress={() => { setFontWeightLevel(w); Haptics.selectionAsync(); }}
                    style={[styles.fontOption, {
                      backgroundColor: fontWeightLevel === w ? theme.primary + "20" : theme.backgroundSecondary,
                      borderColor: fontWeightLevel === w ? theme.primary : theme.cardBorder,
                    }]}
                  >
                    <ThemedText type="small" style={{
                      color: fontWeightLevel === w ? theme.primary : theme.text,
                      fontWeight: w === "normal" ? "400" : w === "medium" ? "600" : "700",
                    }}>
                      {FONT_WEIGHT_LABELS[w]}
                    </ThemedText>
                  </Pressable>
                ))}
              </View>

              {/* معاينة */}
              <View style={[styles.fontPreview, { backgroundColor: theme.backgroundSecondary, borderColor: theme.cardBorder, marginTop: Spacing.xl }]}>
                <ThemedText type="h4">معاينة النص</ThemedText>
                <ThemedText type="body" style={{ marginTop: 4 }}>هذا مثال على نص عادي في التطبيق</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>حساب العميل — الرصيد: ١٠٠٠ دولار</ThemedText>
              </View>

            </ScrollView>
          </View>
        </View>
      </Modal>

      <SubscriptionModal
        visible={showSubModal}
        onClose={closeSubModal}
        onActivated={refreshSub}
        isExpired={subStatus.isExpired}
        isTrialExceeded={subStatus.isTrialExceeded}
        operationCount={subStatus.operationCount}
        trialLimit={subStatus.trialLimit}
      />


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
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  sectionTitle: { marginBottom: Spacing.lg },
  contactIconsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.xl,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
    flexWrap: "wrap",
  },
  contactIconWrapper: {
    alignItems: "center",
    gap: Spacing.xs,
  },
  contactIconBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 5,
    elevation: 4,
  },
  contactIconLabel: {
    fontSize: 11,
    fontWeight: "600",
    textAlign: "center",
  },
  subscriptionCard: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  subscriptionRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: Spacing.sm,
  },
  activateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  activateBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  settingsItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.xs,
  },
  settingsItemLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: BorderRadius.sm,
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
    color: "#1A1A1A",
    backgroundColor: "#FFFFFF",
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
  currencySearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.md,
  },
  currencySearchInput: {
    flex: 1,
    fontSize: 15,
    textAlign: "right",
    paddingVertical: 0,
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
  destRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.sm,
  },
  destCard: {
    flex: 1,
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    minHeight: 120,
    position: "relative",
  },
  destIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  destBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginTop: Spacing.xs,
  },
  driveModalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  driveModalContainer: {
    borderTopLeftRadius: BorderRadius.xl,
    borderTopRightRadius: BorderRadius.xl,
    borderWidth: 1,
    maxHeight: "90%",
  },
  driveStep: {
    flexDirection: "row",
    gap: Spacing.md,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  driveStepNum: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  driveOpenBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md,
    alignSelf: "flex-start",
    marginTop: Spacing.sm,
  },
  saveBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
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
  fontModalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  fontModalContainer: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    maxHeight: "85%",
    paddingBottom: 20,
  },
  fontOptionsRow: {
    flexDirection: "row-reverse",
    gap: Spacing.sm,
    flexWrap: "wrap",
  },
  fontOption: {
    flex: 1,
    minWidth: 70,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.md,
    borderWidth: 1.5,
    gap: 4,
  },
  fontPreview: {
    padding: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
});
