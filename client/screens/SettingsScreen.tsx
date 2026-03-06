import React, { useState, useCallback, useEffect } from "react";
import { View, StyleSheet, ScrollView, Pressable, Switch, TextInput, Modal, Image, Alert, Platform, FlatList, ActivityIndicator } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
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
import * as WebBrowser from "expo-web-browser";
import * as Linking from "expo-linking";
import {
  saveGDriveToken,
  getGDriveToken,
  saveGDriveUser,
  getGDriveUser,
  clearGDriveSession,
  fetchGDriveUserInfo,
  backupToDrive,
  listDriveBackups,
  downloadFromDrive,
  DriveUser,
  DriveBackupFile,
} from "@/lib/googleDrive";

WebBrowser.maybeCompleteAuthSession();

import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { CURRENCIES, Account, ACCOUNT_TYPES, getAccountTypeName } from "@/types/transaction";
import { getSettings, saveSettings, AppSettings, CompanyInfo, getAccounts, updateAccount, saveAccount, generateId, getAccountCurrenciesWithTransactions, recalculateAllBalances, importExcelData, importBalanceSheet } from "@/lib/storage";
import { getApiUrl } from "@/lib/query-client";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius, ThemesList, ThemeName } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import { useSubscription } from "@/hooks/useSubscription";
import { SubscriptionModal } from "@/components/SubscriptionModal";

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
  const [showAccountsModal, setShowAccountsModal] = useState(false);
  const [showEditAccountModal, setShowEditAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [lockedCurrencies, setLockedCurrencies] = useState<string[]>([]);
  const [showRecalculateDialog, setShowRecalculateDialog] = useState(false);
  const [showDeleteDataDialog, setShowDeleteDataDialog] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const { status: subStatus, showModal: showSubModal, closeModal: closeSubModal, openModal: openSubModal, refresh: refreshSub } = useSubscription();

  const [gdriveUser, setGdriveUser] = useState<DriveUser | null>(null);
  const [gdriveLoading, setGdriveLoading] = useState(false);
  const [showGDriveModal, setShowGDriveModal] = useState(false);
  const [gdriveBackups, setGdriveBackups] = useState<DriveBackupFile[]>([]);
  const [gdriveBackupsLoading, setGdriveBackupsLoading] = useState(false);
  const [gdriveActionLoading, setGdriveActionLoading] = useState(false);

  const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || "";

  useEffect(() => {
    getGDriveUser().then(setGdriveUser);
  }, []);

  const handleGDriveAuthSuccess = async (accessToken: string, expiresIn?: number) => {
    try {
      await saveGDriveToken(accessToken, expiresIn);
      const user = await fetchGDriveUserInfo(accessToken);
      await saveGDriveUser(user);
      setGdriveUser(user);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      Alert.alert("خطأ", "فشل جلب معلومات حساب جوجل");
    } finally {
      setGdriveLoading(false);
    }
  };

  const connectGDrive = async () => {
    if (!GOOGLE_CLIENT_ID) {
      Alert.alert(
        "تنبيه",
        "لم يتم إعداد Google Client ID بعد.\n\nيرجى التواصل مع الدعم الفني لإعداد الربط مع Google Drive.",
        [{ text: "حسناً" }]
      );
      return;
    }

    setGdriveLoading(true);
    try {
      const serverUrl = getApiUrl().replace(/\/+$/, '');
      const redirectUri = `${serverUrl}/api/auth/google/callback`;
      const appRedirectUri = Linking.createURL("auth/google");
      const scopes = [
        "https://www.googleapis.com/auth/drive.file",
        "https://www.googleapis.com/auth/userinfo.email",
        "https://www.googleapis.com/auth/userinfo.profile",
      ].join(" ");

      const stateData = btoa(appRedirectUri);
      const authUrl =
        `https://accounts.google.com/o/oauth2/v2/auth` +
        `?client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
        `&redirect_uri=${encodeURIComponent(redirectUri)}` +
        `&response_type=token` +
        `&scope=${encodeURIComponent(scopes)}` +
        `&state=${encodeURIComponent(stateData)}` +
        `&prompt=select_account`;

      const result = await WebBrowser.openAuthSessionAsync(authUrl, appRedirectUri);

      if (result.type === "success" && result.url) {
        const url = result.url;
        const queryStr = url.split("?")[1] || "";
        const params: Record<string, string> = {};
        queryStr.split("&").forEach((pair) => {
          const [key, val] = pair.split("=");
          if (key && val) params[key] = decodeURIComponent(val);
        });

        if (params.access_token) {
          await handleGDriveAuthSuccess(
            params.access_token,
            params.expires_in ? Number(params.expires_in) : undefined
          );
        } else {
          setGdriveLoading(false);
          Alert.alert("خطأ", "لم يتم استلام رمز الدخول من جوجل");
        }
      } else if (result.type === "cancel" || result.type === "dismiss") {
        setGdriveLoading(false);
      } else {
        setGdriveLoading(false);
        Alert.alert("خطأ", "فشل تسجيل الدخول بجوجل");
      }
    } catch (err: any) {
      setGdriveLoading(false);
      Alert.alert("خطأ", err?.message || "فشل فتح نافذة تسجيل الدخول");
    }
  };

  const disconnectGDrive = async () => {
    Alert.alert(
      "قطع الاتصال",
      "هل تريد قطع الاتصال بـ Google Drive؟",
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "قطع",
          style: "destructive",
          onPress: async () => {
            await clearGDriveSession();
            setGdriveUser(null);
            setGdriveBackups([]);
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          },
        },
      ]
    );
  };

  const openGDriveModal = async () => {
    setShowGDriveModal(true);
    if (gdriveUser) {
      loadGDriveBackups();
    }
  };

  const loadGDriveBackups = async () => {
    const token = await getGDriveToken();
    if (!token) return;
    setGdriveBackupsLoading(true);
    try {
      const files = await listDriveBackups(token);
      setGdriveBackups(files);
    } catch {
      setGdriveBackups([]);
    } finally {
      setGdriveBackupsLoading(false);
    }
  };

  const backupNowToDrive = async () => {
    const token = await getGDriveToken();
    if (!token) {
      Alert.alert("خطأ", "يرجى ربط حساب Google Drive أولاً");
      return;
    }
    setGdriveActionLoading(true);
    try {
      const keys = await AsyncStorage.getAllKeys();
      const data = await AsyncStorage.multiGet(keys);
      const backupData = JSON.stringify(Object.fromEntries(data), null, 2);
      await backupToDrive(token, backupData);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("نجاح", "تم رفع النسخة الاحتياطية إلى Google Drive بنجاح");
      await loadGDriveBackups();
    } catch (error: any) {
      Alert.alert("خطأ", error?.message || "فشل رفع النسخة الاحتياطية");
    } finally {
      setGdriveActionLoading(false);
    }
  };

  const restoreFromDriveFile = async (file: DriveBackupFile) => {
    Alert.alert(
      "استعادة النسخة الاحتياطية",
      `سيتم استعادة البيانات من "${file.name}" وسيتم مسح البيانات الحالية. هل أنت متأكد؟`,
      [
        { text: "إلغاء", style: "cancel" },
        {
          text: "استعادة",
          style: "destructive",
          onPress: async () => {
            const token = await getGDriveToken();
            if (!token) return;
            setGdriveActionLoading(true);
            try {
              const content = await downloadFromDrive(token, file.id);
              const backupData = JSON.parse(content);
              await AsyncStorage.clear();
              for (const [key, value] of Object.entries(backupData)) {
                if (typeof value === "string") {
                  await AsyncStorage.setItem(key, value);
                }
              }
              loadSettings();
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert("نجاح", "تم استعادة البيانات بنجاح من Google Drive");
              setShowGDriveModal(false);
            } catch (error: any) {
              Alert.alert("خطأ", error?.message || "فشل استعادة النسخة الاحتياطية");
            } finally {
              setGdriveActionLoading(false);
            }
          },
        },
      ]
    );
  };

  const loadSettings = useCallback(async () => {
    const s = await getSettings();
    setSettings(s);
  }, []);

  const loadAccounts = useCallback(async () => {
    const acc = await getAccounts();
    setAccounts(acc.filter(a => a.type !== "system"));
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadSettings();
      loadAccounts();
    }, [loadSettings, loadAccounts])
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
        <ThemedText type="h4" style={styles.sectionTitle}>الاشتراك</ThemedText>

        <Pressable
          onPress={openSubModal}
          style={[styles.subscriptionCard, {
            backgroundColor: subStatus.isSubscribed ? theme.success + "15" : theme.warning + "15",
            borderColor: subStatus.isSubscribed ? theme.success : theme.warning,
          }]}
        >
          <View style={styles.subscriptionRow}>
            <Feather
              name={subStatus.isSubscribed ? "check-circle" : "alert-circle"}
              size={24}
              color={subStatus.isSubscribed ? theme.success : theme.warning}
            />
            <View style={{ flex: 1, marginRight: Spacing.md }}>
              <ThemedText type="h4" style={{ color: subStatus.isSubscribed ? theme.success : theme.warning }}>
                {subStatus.isSubscribed ? "الاشتراك فعال" : subStatus.isExpired ? "انتهى الاشتراك" : subStatus.isTrialExceeded ? "انتهت الفترة التجريبية" : "نسخة تجريبية"}
              </ThemedText>
              {subStatus.isSubscribed ? (
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                  متبقي {subStatus.daysRemaining} يوم | ينتهي {subStatus.expiryDate ? new Date(subStatus.expiryDate).toLocaleDateString("ar-IQ") : ""}
                </ThemedText>
              ) : subStatus.isExpired ? (
                <ThemedText type="small" style={{ color: theme.warning, marginTop: 2 }}>
                  اضغط هنا لتجديد الاشتراك
                </ThemedText>
              ) : subStatus.isTrialExceeded ? (
                <ThemedText type="small" style={{ color: theme.warning, marginTop: 2 }}>
                  استخدمت {subStatus.operationCount} / {subStatus.trialLimit} قيد - اضغط للاشتراك
                </ThemedText>
              ) : (
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
                  {subStatus.operationCount} / {subStatus.trialLimit} قيد مستخدم
                </ThemedText>
              )}
            </View>
            {subStatus.activationCode ? (
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                {subStatus.activationCode}
              </ThemedText>
            ) : null}
          </View>
        </Pressable>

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

        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>النسخ الاحتياطي السحابي</ThemedText>

        <Pressable
          onPress={gdriveUser ? openGDriveModal : connectGDrive}
          disabled={gdriveLoading}
          style={[
            styles.gdriveCard,
            {
              backgroundColor: gdriveUser
                ? theme.success + "12"
                : theme.backgroundDefault,
              borderColor: gdriveUser ? theme.success : theme.cardBorder,
            },
          ]}
        >
          <View style={[styles.gdriveIconBox, { backgroundColor: gdriveUser ? "#4285F4" + "20" : theme.backgroundSecondary }]}>
            {gdriveLoading ? (
              <ActivityIndicator size="small" color="#4285F4" />
            ) : (
              <Feather name="hard-drive" size={22} color="#4285F4" />
            )}
          </View>
          <View style={{ flex: 1 }}>
            <ThemedText type="body" style={{ fontWeight: "600" }}>
              {gdriveUser ? "Google Drive" : "ربط Google Drive"}
            </ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 2 }}>
              {gdriveLoading
                ? "جاري الاتصال..."
                : gdriveUser
                  ? gdriveUser.email
                  : "اضغط لربط حسابك على Google Drive"}
            </ThemedText>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
            {gdriveUser ? (
              <>
                <View style={[styles.connectedBadge, { backgroundColor: theme.success + "20" }]}>
                  <Feather name="check-circle" size={14} color={theme.success} />
                  <ThemedText type="caption" style={{ color: theme.success }}>مرتبط</ThemedText>
                </View>
                <Feather name="chevron-left" size={16} color={theme.textSecondary} />
              </>
            ) : (
              <Feather name="chevron-left" size={16} color={theme.textSecondary} />
            )}
          </View>
        </Pressable>

        <SettingsItem
          icon="refresh-cw"
          label="إعادة حساب الأرصدة"
          value="تصحيح الأرصدة من المعاملات"
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            setShowRecalculateDialog(true);
          }}
        />

        <ThemedText type="h4" style={[styles.sectionTitle, { marginTop: Spacing.xl }]}>إدارة الحسابات</ThemedText>

        <SettingsItem
          icon="download"
          label="استيراد معاملات"
          value={importLoading ? "جاري الاستيراد..." : "اختر ملف إكسل"}
          onPress={async () => {
            if (importLoading) return;
            try {
              const result = await DocumentPicker.getDocumentAsync({
                type: "*/*",
                copyToCacheDirectory: true,
              });
              if (result.canceled || !result.assets?.length) return;
              const file = result.assets[0];
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setImportLoading(true);
              const stats = await importExcelData(file.uri, file.name, file.mimeType || undefined);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert("تم الاستيراد", `تم إنشاء ${stats.accountsCreated} حساب واستيراد ${stats.transactionsImported} قيد بنجاح`);
              loadAccounts();
            } catch (error: any) {
              console.log("Import error:", error);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              Alert.alert("خطأ في الاستيراد", error?.message || "فشل استيراد البيانات");
            } finally {
              setImportLoading(false);
            }
          }}
        />

        <SettingsItem
          icon="file-text"
          label="استيراد أرصدة"
          value={importLoading ? "جاري الاستيراد..." : "اختر ملف إكسل"}
          onPress={async () => {
            if (importLoading) return;
            try {
              const result = await DocumentPicker.getDocumentAsync({
                type: "*/*",
                copyToCacheDirectory: true,
              });
              if (result.canceled || !result.assets?.length) return;
              const file = result.assets[0];
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
              setImportLoading(true);
              const stats = await importBalanceSheet(file.uri, file.name, file.mimeType || undefined);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              Alert.alert("تم الاستيراد", `تم إنشاء ${stats.accountsCreated} حساب وتعيين ${stats.balancesSet} رصيد بنجاح`);
              loadAccounts();
            } catch (error: any) {
              console.log("Balance import error:", error);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
              Alert.alert("خطأ في الاستيراد", error?.message || "فشل استيراد الأرصدة");
            } finally {
              setImportLoading(false);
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

      <SubscriptionModal
        visible={showSubModal}
        onClose={closeSubModal}
        onActivated={refreshSub}
        isExpired={subStatus.isExpired}
        isTrialExceeded={subStatus.isTrialExceeded}
        operationCount={subStatus.operationCount}
        trialLimit={subStatus.trialLimit}
      />

      <Modal visible={showGDriveModal} animationType="slide" presentationStyle="fullScreen">
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingTop: insets.top + Spacing.lg }]}>
            <ThemedText type="h3">Google Drive</ThemedText>
            <Pressable onPress={() => setShowGDriveModal(false)} style={[styles.closeButton, { backgroundColor: theme.backgroundSecondary }]}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            {gdriveUser ? (
              <View style={[styles.gdriveUserCard, { backgroundColor: "#4285F4" + "15", borderColor: "#4285F4" + "40" }]}>
                <View style={[styles.gdriveAvatarBox, { backgroundColor: "#4285F4" }]}>
                  <Feather name="user" size={20} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText type="body" style={{ fontWeight: "600" }}>{gdriveUser.name}</ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>{gdriveUser.email}</ThemedText>
                </View>
                <Pressable
                  onPress={() => { setShowGDriveModal(false); setTimeout(disconnectGDrive, 300); }}
                  style={[styles.disconnectBtn, { backgroundColor: theme.error + "15", borderColor: theme.error + "40" }]}
                >
                  <Feather name="log-out" size={14} color={theme.error} />
                  <ThemedText type="small" style={{ color: theme.error }}>قطع</ThemedText>
                </Pressable>
              </View>
            ) : null}

            <Pressable
              onPress={backupNowToDrive}
              disabled={gdriveActionLoading}
              style={[styles.driveActionBtn, { backgroundColor: theme.primary, opacity: gdriveActionLoading ? 0.7 : 1 }]}
            >
              {gdriveActionLoading ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Feather name="upload-cloud" size={20} color="#FFFFFF" />
              )}
              <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "600" }}>
                {gdriveActionLoading ? "جاري الرفع..." : "نسخ احتياطي الآن"}
              </ThemedText>
            </Pressable>

            <View style={{ marginTop: Spacing.xl }}>
              <View style={styles.backupsHeader}>
                <ThemedText type="h4">النسخ المحفوظة</ThemedText>
                <Pressable onPress={loadGDriveBackups} style={[styles.refreshBtn, { backgroundColor: theme.backgroundSecondary }]}>
                  <Feather name="refresh-cw" size={16} color={theme.textSecondary} />
                </Pressable>
              </View>

              {gdriveBackupsLoading ? (
                <ActivityIndicator size="large" color={theme.primary} style={{ marginTop: Spacing.xl }} />
              ) : gdriveBackups.length > 0 ? (
                gdriveBackups.map((file) => (
                  <View key={file.id} style={[styles.backupFileCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
                    <View style={[styles.fileIconBox, { backgroundColor: theme.backgroundSecondary }]}>
                      <Feather name="file" size={18} color={theme.primary} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <ThemedText type="small" style={{ fontWeight: "500" }}>{file.name}</ThemedText>
                      <ThemedText type="caption" style={{ color: theme.textSecondary }}>
                        {new Date(file.modifiedTime).toLocaleDateString("ar-IQ", {
                          year: "numeric",
                          month: "long",
                          day: "numeric",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </ThemedText>
                    </View>
                    <Pressable
                      onPress={() => restoreFromDriveFile(file)}
                      disabled={gdriveActionLoading}
                      style={[styles.restoreBtn, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "40" }]}
                    >
                      <Feather name="download" size={14} color={theme.primary} />
                      <ThemedText type="small" style={{ color: theme.primary }}>استعادة</ThemedText>
                    </Pressable>
                  </View>
                ))
              ) : (
                <View style={[styles.emptyState, { backgroundColor: theme.backgroundSecondary, borderRadius: BorderRadius.xl }]}>
                  <Feather name="cloud-off" size={36} color={theme.textSecondary} />
                  <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md }}>
                    لا توجد نسخ احتياطية محفوظة
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: Spacing.xs }}>
                    اضغط "نسخ احتياطي الآن" لإنشاء أول نسخة
                  </ThemedText>
                </View>
              )}
            </View>
          </ScrollView>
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
  container: { flex: 1 },
  sectionTitle: { marginBottom: Spacing.lg },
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
  gdriveCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  gdriveIconBox: {
    width: 46,
    height: 46,
    borderRadius: BorderRadius.lg,
    alignItems: "center",
    justifyContent: "center",
  },
  connectedBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.md,
  },
  gdriveUserCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  gdriveAvatarBox: {
    width: 44,
    height: 44,
    borderRadius: BorderRadius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  disconnectBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  driveActionBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    padding: Spacing.lg,
    borderRadius: BorderRadius.xl,
    marginBottom: Spacing.md,
  },
  backupsHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.md,
  },
  refreshBtn: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  backupFileCard: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
    gap: Spacing.md,
  },
  fileIconBox: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  restoreBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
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
});
