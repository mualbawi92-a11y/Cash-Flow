import React, { useState, useEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Pressable, TextInput, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import { GlassCard } from "../../components/web/GlassCard";
import { WebColors, WebSpacing, WebTypography } from "../../constants/webTheme";
import { getSettings, saveSettings, AppSettings } from "../../lib/storage";

type Props = { onNavigate?: (screen: string) => void };

export default function WebSettingsScreen({ onNavigate }: Props) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const [companyName, setCompanyName] = useState("");
  const [companyAddress, setCompanyAddress] = useState("");
  const [companyPhone, setCompanyPhone] = useState("");
  const [defaultCurrency, setDefaultCurrency] = useState("USD");
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>(["USD", "IQD"]);

  const ALL_CURRENCIES = ["USD", "IQD", "EUR", "GBP", "SAR", "AED", "KWD", "JOD", "EGP", "TRY"];

  useEffect(() => {
    getSettings().then((s) => {
      setCompanyName(s.company?.name || "");
      setCompanyAddress(s.company?.address || "");
      setCompanyPhone(s.company?.phone || "");
      setDefaultCurrency(s.defaultCurrency || "USD");
      setActiveCurrencies(s.activeCurrencies || ["USD", "IQD"]);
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

  if (loading) {
    return <View style={styles.center}><ActivityIndicator size="large" color={WebColors.primary} /></View>;
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.pageTitle}>الإعدادات</Text>

      <GlassCard style={styles.card}>
        <Text style={styles.sectionTitle}>بيانات الشركة</Text>

        <View style={styles.field}>
          <Text style={styles.label}>اسم الشركة</Text>
          <TextInput
            style={styles.input}
            value={companyName}
            onChangeText={setCompanyName}
            placeholder="أدخل اسم الشركة"
            placeholderTextColor={WebColors.text.muted}
            textAlign="right"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>رقم الهاتف</Text>
          <TextInput
            style={styles.input}
            value={companyPhone}
            onChangeText={setCompanyPhone}
            placeholder="07xxxxxxxxx"
            placeholderTextColor={WebColors.text.muted}
            keyboardType="phone-pad"
            textAlign="right"
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>العنوان</Text>
          <TextInput
            style={styles.input}
            value={companyAddress}
            onChangeText={setCompanyAddress}
            placeholder="أدخل العنوان"
            placeholderTextColor={WebColors.text.muted}
            textAlign="right"
          />
        </View>
      </GlassCard>

      <GlassCard style={styles.card}>
        <Text style={styles.sectionTitle}>إعدادات العملات</Text>

        <View style={styles.field}>
          <Text style={styles.label}>العملة الافتراضية</Text>
          <View style={styles.currencyDefault}>
            {["USD", "IQD", "EUR", "SAR", "AED"].map((c) => (
              <Pressable
                key={c}
                style={[styles.currencyBtn, defaultCurrency === c && styles.currencyBtnActive]}
                onPress={() => setDefaultCurrency(c)}
              >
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
                <Pressable
                  key={c}
                  style={[styles.currencyTag, isActive && styles.currencyTagActive]}
                  onPress={() => toggleCurrency(c)}
                >
                  {isActive && <Feather name="check" size={12} color="#fff" />}
                  <Text style={[styles.currencyTagText, isActive && styles.currencyTagTextActive]}>{c}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </GlassCard>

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
  content: { padding: WebSpacing.pageHorizontalPadding, paddingTop: WebSpacing.pageVerticalPadding, maxWidth: 700 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { ...WebTypography.pageTitle, color: WebColors.text.primary, marginBottom: WebSpacing.cardGap, textAlign: "right" } as any,
  card: { padding: 24, marginBottom: WebSpacing.cardGap },
  sectionTitle: { ...WebTypography.sectionHeading, color: WebColors.text.primary, marginBottom: 20, textAlign: "right" } as any,
  field: { marginBottom: 16, gap: 8 },
  label: { ...WebTypography.caption, color: WebColors.text.secondary, fontWeight: "600", textAlign: "right" } as any,
  input: {
    height: 48,
    borderWidth: 1.5,
    borderColor: "rgba(12,122,102,0.15)",
    borderRadius: 12,
    paddingHorizontal: 16,
    ...WebTypography.body,
    color: WebColors.text.primary,
    backgroundColor: "#FAFCFB",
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
  saveBtn: {
    backgroundColor: WebColors.primary, borderRadius: 14,
    paddingVertical: 16, alignItems: "center", justifyContent: "center", marginBottom: 40,
  },
  saveBtnDisabled: { opacity: 0.7 },
  saveBtnText: { ...WebTypography.body, color: "#fff", fontWeight: "700" } as any,
  saveRow: { flexDirection: "row", alignItems: "center", gap: 8 },
});
