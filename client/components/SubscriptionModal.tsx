import React, { useState, useEffect } from "react";
import { View, StyleSheet, Modal, Pressable, Linking, TextInput, ScrollView, ActivityIndicator } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { activateWithCode } from "@/lib/subscription";
import { getApiUrl } from "@/lib/query-client";

interface SubscriptionModalProps {
  visible: boolean;
  onClose: () => void;
  onActivated?: () => void;
  isExpired?: boolean;
  isTrialExceeded?: boolean;
  operationCount?: number;
  trialLimit?: number;
}

interface Pricing {
  annual_price: string;
  lifetime_price: string;
  whatsapp: string;
  phone: string;
}

export function SubscriptionModal({ visible, onClose, onActivated, isExpired, isTrialExceeded, operationCount, trialLimit }: SubscriptionModalProps) {
  const { theme } = useTheme();
  const [activationCode, setActivationCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<"annual" | "lifetime">("annual");
  const [pricing, setPricing] = useState<Pricing>({ annual_price: "", lifetime_price: "", whatsapp: "", phone: "" });
  const [pricingLoaded, setPricingLoaded] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (visible) {
      setErrorMsg("");
      setSuccessMsg("");
      fetchPricing();
    }
  }, [visible]);

  const fetchPricing = async () => {
    try {
      const res = await fetch(new URL("/api/contact-info", getApiUrl()).toString());
      const data = await res.json();
      setPricing(data);
    } catch {
    } finally {
      setPricingLoaded(true);
    }
  };

  const handleActivate = async () => {
    if (!activationCode.trim()) {
      setErrorMsg("الرجاء إدخال كود التفعيل");
      return;
    }
    setErrorMsg("");
    setLoading(true);
    const success = await activateWithCode(activationCode);
    setLoading(false);

    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSuccessMsg("تم تفعيل الاشتراك بنجاح!");
      setActivationCode("");
      setTimeout(() => {
        if (onActivated) onActivated();
        onClose();
      }, 1200);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setErrorMsg("كود التفعيل غير صحيح أو مستخدم على جهاز آخر.");
    }
  };

  const handleCall = () => {
    if (pricing.phone) Linking.openURL(`tel:${pricing.phone}`);
  };

  const handleWhatsApp = () => {
    if (pricing.whatsapp) {
      const num = pricing.whatsapp.replace(/^0/, "964");
      const plan = selectedPlan === "annual" ? "السنوي" : "مدى الحياة";
      const msg = encodeURIComponent(`مرحبا، أريد الاشتراك ${plan} في تطبيق محاسب`);
      Linking.openURL(`https://wa.me/${num}?text=${msg}`);
    }
  };

  const TEAL = "#0d9488";
  const GOLD = "#d97706";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: theme.backgroundDefault }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            <View style={styles.header}>
              <View style={[styles.iconWrap, { backgroundColor: TEAL + "18" }]}>
                <Feather name="star" size={32} color={TEAL} />
              </View>
              <ThemedText type="h2" style={styles.title}>
                {isExpired ? "انتهى اشتراكك" : isTrialExceeded ? "انتهت الفترة التجريبية" : "اشترك في التطبيق"}
              </ThemedText>
              <ThemedText style={[styles.subtitle, { color: theme.textSecondary }]}>
                {isExpired
                  ? "اشتراكك منتهي. جدد للاستمرار."
                  : isTrialExceeded
                  ? `استخدمت ${operationCount} قيد من أصل ${trialLimit} قيد مجاني.`
                  : "اختر الخطة المناسبة لك"}
              </ThemedText>
            </View>

            {/* خيارات الخطط */}
            <View style={styles.plansRow}>
              {/* سنوي */}
              <Pressable
                style={[
                  styles.planCard,
                  { borderColor: selectedPlan === "annual" ? TEAL : theme.border, backgroundColor: selectedPlan === "annual" ? TEAL + "0f" : theme.backgroundSecondary }
                ]}
                onPress={() => setSelectedPlan("annual")}
              >
                <View style={[styles.planIconWrap, { backgroundColor: TEAL + "20" }]}>
                  <Feather name="calendar" size={22} color={TEAL} />
                </View>
                <ThemedText style={[styles.planName, { color: selectedPlan === "annual" ? TEAL : theme.text }]}>
                  سنوي
                </ThemedText>
                <ThemedText style={[styles.planDuration, { color: theme.textSecondary }]}>
                  360 يوم
                </ThemedText>
                {pricingLoaded ? (
                  <ThemedText style={[styles.planPrice, { color: selectedPlan === "annual" ? TEAL : theme.text }]}>
                    {pricing.annual_price || "تواصل معنا"}
                  </ThemedText>
                ) : (
                  <ActivityIndicator size="small" color={TEAL} />
                )}
                {selectedPlan === "annual" ? (
                  <View style={[styles.selectedDot, { backgroundColor: TEAL }]}>
                    <Feather name="check" size={10} color="#fff" />
                  </View>
                ) : null}
              </Pressable>

              {/* مدى الحياة */}
              <Pressable
                style={[
                  styles.planCard,
                  { borderColor: selectedPlan === "lifetime" ? GOLD : theme.border, backgroundColor: selectedPlan === "lifetime" ? GOLD + "0f" : theme.backgroundSecondary }
                ]}
                onPress={() => setSelectedPlan("lifetime")}
              >
                <View style={[styles.planIconWrap, { backgroundColor: GOLD + "20" }]}>
                  <Feather name="zap" size={22} color={GOLD} />
                </View>
                <ThemedText style={[styles.planName, { color: selectedPlan === "lifetime" ? GOLD : theme.text }]}>
                  مدى الحياة
                </ThemedText>
                <ThemedText style={[styles.planDuration, { color: theme.textSecondary }]}>
                  بدون انتهاء
                </ThemedText>
                {pricingLoaded ? (
                  <ThemedText style={[styles.planPrice, { color: selectedPlan === "lifetime" ? GOLD : theme.text }]}>
                    {pricing.lifetime_price || "تواصل معنا"}
                  </ThemedText>
                ) : (
                  <ActivityIndicator size="small" color={GOLD} />
                )}
                {selectedPlan === "lifetime" ? (
                  <View style={[styles.selectedDot, { backgroundColor: GOLD }]}>
                    <Feather name="check" size={10} color="#fff" />
                  </View>
                ) : null}
              </Pressable>
            </View>

            {/* أزرار التواصل */}
            <ThemedText style={[styles.contactLabel, { color: theme.textSecondary }]}>
              تواصل معنا للحصول على الكود:
            </ThemedText>
            <View style={styles.contactRow}>
              <Pressable
                onPress={handleCall}
                style={[styles.contactBtn, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
              >
                <Feather name="phone" size={18} color={theme.primary} />
                <ThemedText style={[styles.contactBtnText, { color: theme.primary }]}>اتصال</ThemedText>
              </Pressable>
              <Pressable
                onPress={handleWhatsApp}
                style={[styles.contactBtn, { backgroundColor: "#25D36618", borderColor: "#25D366" }]}
              >
                <Feather name="message-circle" size={18} color="#25D366" />
                <ThemedText style={[styles.contactBtnText, { color: "#25D366" }]}>واتساب</ThemedText>
              </Pressable>
            </View>

            {/* إدخال الكود */}
            <View style={[styles.divider, { backgroundColor: theme.border }]} />
            <ThemedText style={[styles.codeLabel, { color: theme.text }]}>
              عندك كود؟ أدخله هنا:
            </ThemedText>
            <TextInput
              value={activationCode}
              onChangeText={(t) => { setActivationCode(t); setErrorMsg(""); }}
              placeholder="MHAXXXXX"
              placeholderTextColor={theme.textSecondary}
              style={[styles.codeInput, {
                backgroundColor: theme.backgroundSecondary,
                borderColor: errorMsg ? "#ef4444" : successMsg ? "#22c55e" : theme.border,
                color: theme.text
              }]}
              autoCapitalize="characters"
              autoCorrect={false}
            />

            {errorMsg.length > 0 ? (
              <ThemedText style={styles.errorText}>{errorMsg}</ThemedText>
            ) : null}
            {successMsg.length > 0 ? (
              <ThemedText style={styles.successText}>{successMsg}</ThemedText>
            ) : null}

            <Pressable
              onPress={handleActivate}
              disabled={loading}
              style={[styles.activateBtn, { backgroundColor: selectedPlan === "lifetime" ? GOLD : TEAL, opacity: loading ? 0.7 : 1 }]}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Feather name="check-circle" size={18} color="#fff" />
              )}
              <ThemedText style={styles.activateBtnText}>
                {loading ? "جاري التحقق..." : "تفعيل الاشتراك"}
              </ThemedText>
            </Pressable>

            <Pressable style={[styles.closeBtn, { borderColor: theme.border }]} onPress={onClose}>
              <ThemedText style={{ color: theme.textSecondary, fontSize: 14 }}>إغلاق</ThemedText>
            </Pressable>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: Spacing.lg,
    paddingBottom: 32,
    paddingTop: 12,
    maxHeight: "92%",
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: "center",
    marginBottom: Spacing.lg,
  },
  header: {
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  iconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.md,
  },
  title: {
    textAlign: "center",
    marginBottom: 6,
  },
  subtitle: {
    textAlign: "center",
    fontSize: 14,
    lineHeight: 20,
  },
  plansRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  planCard: {
    flex: 1,
    borderWidth: 2,
    borderRadius: BorderRadius.xl,
    padding: Spacing.md,
    alignItems: "center",
    position: "relative",
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.lg,
  },
  planIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.sm,
  },
  planName: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  planDuration: {
    fontSize: 12,
    marginBottom: Spacing.sm,
  },
  planPrice: {
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  selectedDot: {
    position: "absolute",
    top: 10,
    left: 10,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
  },
  contactLabel: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  contactRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  contactBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  contactBtnText: {
    fontWeight: "600",
    fontSize: 14,
  },
  divider: {
    height: 1,
    marginBottom: Spacing.lg,
  },
  codeLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: Spacing.sm,
    textAlign: "right",
  },
  codeInput: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    padding: Spacing.md,
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
    letterSpacing: 3,
    marginBottom: Spacing.sm,
  },
  errorText: {
    color: "#ef4444",
    fontSize: 13,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  successText: {
    color: "#22c55e",
    fontSize: 13,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  activateBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md + 2,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  activateBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 16,
  },
  closeBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignSelf: "center",
  },
});
