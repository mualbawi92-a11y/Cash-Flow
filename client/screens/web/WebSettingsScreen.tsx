import React, { useState, useEffect, useRef } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getSettings, saveSettings, AppSettings } from "../../lib/storage";

type Props = { onNavigate?: (screen: string) => void };

const ALL_CURRENCIES = ["USD", "IQD", "EUR", "GBP", "SAR", "AED", "KWD", "JOD", "EGP", "TRY"];

export default function WebSettingsScreen({ onNavigate }: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [companyPhone, setCompanyPhone] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("USD");
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["USD", "IQD"]);

  const [cities, setCities] = useState<string[]>([]);
  const [newCity, setNewCity] = useState("");

  const [backupStatus, setBackupStatus] = useState<"idle" | "success" | "error">("idle");

  useEffect(() => {
    getSettings().then((s) => {
      setCompanyName(s.company?.name || "");
      setCompanyAddress(s.company?.address || "");
      setCompanyPhone(s.company?.phone || "");
      setDefaultCurrency(s.defaultCurrency || "USD");
      setActiveCurrencies(s.activeCurrencies || ["USD", "IQD"]);
      setCities(s.cities || []);
      setLoading(false);
    });
  }, []);

  const handleSave = async () => {
    setSaving(true);
    await saveSettings({
      company: {
        name: companyName.trim() || "شركتي",
        address: companyAddress.trim(),
        phone: companyPhone.trim(),
      },
      defaultCurrency,
      activeCurrencies,
      cities,
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  const toggleCurrency = (c: string) => {
    if (activeCurrencies.includes(c)) {
      if (activeCurrencies.length <= 1) return;
      setActiveCurrencies(activeCurrencies.filter((x) => x !== c));
    } else {
      setActiveCurrencies([...activeCurrencies, c]);
    }
  };

  const addCity = () => {
    const trimmed = newCity.trim();
    if (!trimmed || cities.includes(trimmed)) return;
    setCities([...cities, trimmed]);
    setNewCity("");
  };

  const removeCity = (city: string) => setCities(cities.filter((c) => c !== city));

  const handleBackup = async () => {
    try {
      const keys = await AsyncStorage.getAllKeys();
      const data = await AsyncStorage.multiGet(keys);
      const backupData = Object.fromEntries(data);
      const backupString = JSON.stringify(backupData, null, 2);
      const fileName = `mohaseb_backup_${new Date().toISOString().split("T")[0]}.json`;
      const blob = new Blob([backupString], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = fileName;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setBackupStatus("success");
      setTimeout(() => setBackupStatus("idle"), 3000);
    } catch {
      setBackupStatus("error");
      setTimeout(() => setBackupStatus("idle"), 3000);
    }
  };

  const handleRestore = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async (e: any) => {
      const file = e.target?.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const content = event.target?.result as string;
          const backupData = JSON.parse(content);
          const ok = window.confirm("سيتم استبدال جميع البيانات الحالية. هل أنت متأكد؟");
          if (ok) {
            await AsyncStorage.clear();
            for (const [key, value] of Object.entries(backupData)) {
              if (typeof value === "string") await AsyncStorage.setItem(key, value);
            }
            window.alert("تم استعادة البيانات بنجاح. سيتم إعادة تحميل الصفحة.");
            window.location.reload();
          }
        } catch { window.alert("فشل قراءة ملف النسخة الاحتياطية"); }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>الإعدادات</Text>

      {/* Company Info */}
      <GlassCard style={styles.card}>
        <View style={styles.sectionHeader}>
          <Feather name="briefcase" size={18} color={WebColors.primary} />
          <Text style={styles.sectionTitle}>بيانات الشركة</Text>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>اسم الشركة</Text>
          <TextInput style={styles.input} value={companyName} onChangeText={setCompanyName}
            placeholder="أدخل اسم الشركة" placeholderTextColor={WebColors.text.muted} textAlign="right" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>رقم الهاتف</Text>
          <TextInput style={styles.input} value={companyPhone} onChangeText={setCompanyPhone}
            placeholder="07xxxxxxxxx" placeholderTextColor={WebColors.text.muted} keyboardType="phone-pad" textAlign="right" />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>العنوان</Text>
          <TextInput style={styles.input} value={companyAddress} onChangeText={setCompanyAddress}
            placeholder="أدخل العنوان" placeholderTextColor={WebColors.text.muted} textAlign="right" />
        </View>
      </GlassCard>

      {/* Currencies */}
      <GlassCard style={styles.card}>
        <View style={styles.sectionHeader}>
          <Feather name="dollar-sign" size={18} color={WebColors.primary} />
          <Text style={styles.sectionTitle}>إعدادات العملات</Text>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>العملة الافتراضية</Text>
          <View style={styles.currencyDefault}>
            {["USD", "IQD", "EUR", "SAR", "AED"].map((c) => (
              <Pressable key={c}
                style={[styles.currencyBtn, defaultCurrency === c && styles.currencyBtnActive]}
                onPress={() => setDefaultCurrency(c)}>
                <Text style={[styles.currencyBtnText, defaultCurrency === c && styles.currencyBtnTextActive]}>{c}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>العملات النشطة</Text>
          <View style={styles.currencyGrid}>
            {ALL_CURRENCIES.map((c) => {
              const isActive = activeCurrencies.includes(c);
              return (
                <Pressable key={c}
                  style={[styles.currencyTag, isActive && styles.currencyTagActive]}
                  onPress={() => toggleCurrency(c)}>
                  {isActive && <Feather name="check" size={12} color="#fff" />}
                  <Text style={[styles.currencyTagText, isActive && styles.currencyTagTextActive]}>{c}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </GlassCard>

      {/* Cities */}
      <GlassCard style={styles.card}>
        <View style={styles.sectionHeader}>
          <Feather name="map-pin" size={18} color={WebColors.primary} />
          <Text style={styles.sectionTitle}>إدارة المدن</Text>
        </View>
        <Text style={styles.hintText}>المدن تُستخدم في نماذج الحوالات</Text>
        <View style={styles.addCityRow}>
          <Pressable style={styles.addCityBtn} onPress={addCity}>
            <Feather name="plus" size={16} color="#fff" />
          </Pressable>
          <TextInput
            style={[styles.input, { flex: 1 }]}
            value={newCity}
            onChangeText={setNewCity}
            placeholder="اسم المدينة..."
            placeholderTextColor={WebColors.text.muted}
            textAlign="right"
            onSubmitEditing={addCity}
          />
        </View>
        <View style={styles.citiesGrid}>
          {cities.length > 0 ? cities.map((city) => (
            <View key={city} style={styles.cityTag}>
              <Pressable onPress={() => removeCity(city)} style={styles.cityRemove}>
                <Feather name="x" size={12} color={WebColors.accent.error} />
              </Pressable>
              <Text style={styles.cityText}>{city}</Text>
            </View>
          )) : (
            <Text style={styles.noCity}>لا توجد مدن بعد. أضف مدينة من الحقل أعلاه.</Text>
          )}
        </View>
      </GlassCard>

      {/* Backup */}
      <GlassCard style={styles.card}>
        <View style={styles.sectionHeader}>
          <Feather name="archive" size={18} color={WebColors.primary} />
          <Text style={styles.sectionTitle}>النسخ الاحتياطي</Text>
        </View>
        <View style={styles.backupRow}>
          <Pressable style={styles.backupBtn} onPress={handleBackup}>
            <Feather name="download" size={16} color={WebColors.primary} />
            <View>
              <Text style={styles.backupBtnTitle}>تصدير النسخة الاحتياطية</Text>
              <Text style={styles.backupBtnSub}>تحميل ملف JSON بجميع البيانات</Text>
            </View>
          </Pressable>
          <Pressable style={styles.backupBtn} onPress={handleRestore}>
            <Feather name="upload" size={16} color={WebColors.accent.warning} />
            <View>
              <Text style={[styles.backupBtnTitle, { color: WebColors.accent.warning }]}>استعادة من نسخة احتياطية</Text>
              <Text style={styles.backupBtnSub}>استيراد ملف JSON (سيستبدل البيانات الحالية)</Text>
            </View>
          </Pressable>
        </View>
        {backupStatus === "success" && (
          <View style={styles.backupSuccess}>
            <Feather name="check-circle" size={16} color={WebColors.accent.success} />
            <Text style={[styles.backupBtnSub, { color: WebColors.accent.success }]}>تم تصدير النسخة الاحتياطية بنجاح</Text>
          </View>
        )}
        {backupStatus === "error" && (
          <View style={styles.backupSuccess}>
            <Feather name="alert-circle" size={16} color={WebColors.accent.error} />
            <Text style={[styles.backupBtnSub, { color: WebColors.accent.error }]}>حدث خطأ أثناء التصدير</Text>
          </View>
        )}
      </GlassCard>

      {/* Save */}
      <Pressable style={[styles.saveBtn, saving && styles.saveBtnDisabled]} onPress={handleSave} disabled={saving}>
        {saved ? (
          <View style={styles.saveRow}>
            <Feather name="check-circle" size={18} color="#fff" />
            <Text style={styles.saveBtnText}>تم الحفظ</Text>
          </View>
        ) : saving ? (
          <Text style={styles.saveBtnText}>جاري الحفظ...</Text>
        ) : (
          <View style={styles.saveRow}>
            <Feather name="save" size={18} color="#fff" />
            <Text style={styles.saveBtnText}>حفظ الإعدادات</Text>
          </View>
        )}
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding, maxWidth: 720 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, marginBottom: WebSpacing.cardGap, textAlign: "right" } as any,
  card: { padding: 24, marginBottom: WebSpacing.cardGap },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 20, justifyContent: "flex-end" },
  sectionTitle: { ...WebTypography.sectionHeading, color: WebColors.text.primary, textAlign: "right" } as any,
  field: { marginBottom: 16, gap: 8 },
  label: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600", textAlign: "right" } as any,
  hintText: { ...WebTypography.caption, color: WebColors.text.muted, textAlign: "right", marginBottom: 12 } as any,
  input: {
    height: 48, borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12, paddingHorizontal: 16, fontSize: 15,
    color: WebColors.text.primary, backgroundColor: "#FAFCFB",
  } as any,
  currencyDefault: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  currencyBtn: {
    paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10,
    borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", backgroundColor: "#FAFCFB",
  },
  currencyBtnActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  currencyBtnText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  currencyBtnTextActive: { color: "#fff" },
  currencyGrid: { flexDirection: "row", gap: 8, flexWrap: "wrap" },
  currencyTag: {
    flexDirection: "row", alignItems: "center", gap: 5,
    paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20,
    borderWidth: 1.5, borderColor: "rgba(12,122,102,0.15)", backgroundColor: "#FAFCFB",
  },
  currencyTagActive: { backgroundColor: WebColors.primary, borderColor: WebColors.primary },
  currencyTagText: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600" } as any,
  currencyTagTextActive: { color: "#fff" },
  addCityRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16 },
  addCityBtn: {
    width: 48, height: 48, borderRadius: 12, backgroundColor: WebColors.primary,
    alignItems: "center", justifyContent: "center",
  },
  citiesGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cityTag: {
    flexDirection: "row", alignItems: "center", gap: 8,
    backgroundColor: WebColors.primarySoft, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 8,
    borderWidth: 1, borderColor: "rgba(12,122,102,0.2)",
  },
  cityRemove: { padding: 2 },
  cityText: { ...WebTypography.caption, color: WebColors.primary, fontWeight: "600" } as any,
  noCity: { ...WebTypography.caption, color: WebColors.text.muted, textAlign: "right" } as any,
  backupRow: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  backupBtn: {
    flex: 1, flexDirection: "row", alignItems: "center", gap: 14,
    backgroundColor: WebColors.glass.background, borderRadius: 14,
    padding: 18, borderWidth: 1.5, borderColor: WebColors.glass.border, minWidth: 200,
  },
  backupBtnTitle: { ...WebTypography.caption, color: WebColors.text.primary, fontWeight: "700", textAlign: "right", marginBottom: 2 } as any,
  backupBtnSub: { ...WebTypography.caption, color: WebColors.text.muted, fontSize: 12 } as any,
  backupSuccess: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 14, justifyContent: "flex-end" },
  saveBtn: {
    backgroundColor: WebColors.primary, borderRadius: 14,
    paddingVertical: 16, alignItems: "center", justifyContent: "center", marginBottom: 40,
  },
  saveBtnDisabled: { opacity: 0.7 },
  saveBtnText: { ...WebTypography.body, color: "#fff", fontWeight: "700" } as any,
  saveRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
