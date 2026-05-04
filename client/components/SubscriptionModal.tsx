import React, { useState, useEffect } from "react";
import { View, StyleSheet, Modal, Pressable, Linking, ScrollView, ActivityIndicator, Clipboard } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getDeviceIdPublic } from "@/lib/subscription";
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

interface ContactInfo {
  whatsapp: string;
  phone: string;
}

export function SubscriptionModal({ visible, onClose, onActivated, isExpired, isTrialExceeded, operationCount, trialLimit }: SubscriptionModalProps) {
  const { theme } = useTheme();
  const [contactInfo, setContactInfo] = useState<ContactInfo>({ whatsapp: "", phone: "" });
  const [deviceId, setDeviceId] = useState("");
  const [copied, setCopied] = useState(false);
  const [checkingActivation, setCheckingActivation] = useState(false);

  useEffect(() => {
    if (visible) {
      fetchContactInfo();
      loadDeviceId();
    }
  }, [visible]);

  const fetchContactInfo = async () => {
    try {
      const res = await fetch(new URL("/api/contact-info", getApiUrl()).toString());
      const data = await res.json();
      setContactInfo({ whatsapp: data.whatsapp || "", phone: data.phone || "" });
    } catch {}
  };

  const loadDeviceId = async () => {
    const id = await getDeviceIdPublic();
    setDeviceId(id);
  };

  const handleCopyDeviceId = () => {
    if (deviceId) {
      Clipboard.setString(deviceId);
      setCopied(true);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleCheckActivation = async () => {
    setCheckingActivation(true);
    try {
      const { checkServerActivation } = await import("@/lib/subscription");
      const activated = await checkServerActivation();
      if (activated) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        if (onActivated) onActivated();
        onClose();
      } else {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      }
    } catch {}
    setCheckingActivation(false);
  };

  const handleCall = () => {
    if (contactInfo.phone) Linking.openURL(`tel:${contactInfo.phone}`);
  };

  const handleWhatsApp = () => {
    const rawNum = contactInfo.whatsapp ? contactInfo.whatsapp.replace(/\D/g, "") : "";
    const num = rawNum.startsWith("964")
      ? rawNum
      : rawNum.startsWith("0")
      ? "964" + rawNum.slice(1)
      : rawNum
      ? "964" + rawNum
      : "9647700000000";
    const shortId = deviceId ? deviceId.slice(0, 16) : "";
    const msg = encodeURIComponent(
      `مرحبا، أريد تفعيل تطبيق محاسب\nمعرف جهازي: ${shortId}`
    );
    Linking.openURL(`https://wa.me/${num}?text=${msg}`);
  };

  const TEAL = "#0d9488";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: theme.backgroundDefault }]}>
          <View style={[styles.handle, { backgroundColor: theme.border }]} />

          <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
            {/* Header */}
            <View style={styles.header}>
              <View style={[styles.iconWrap, { backgroundColor: TEAL + "18" }]}>
                <Feather name="lock" size={32} color={TEAL} />
              </View>
              <ThemedText type="h2" style={styles.title}>
                {isExpired ? "انتهى اشتراكك" : isTrialExceeded ? "انتهت الفترة التجريبية" : "تفعيل البرنامج"}
              </ThemedText>
              <ThemedText style={[styles.subtitle, { color: theme.textSecondary }]}>
                {isExpired
                  ? "اشتراكك منتهي. تواصل معنا لتجديده."
                  : isTrialExceeded
                  ? `استخدمت ${operationCount} قيد من أصل ${trialLimit} قيد مجاني. تواصل معنا للتفعيل.`
                  : "تواصل معنا لتفعيل البرنامج"}
              </ThemedText>
            </View>

            {/* Device ID */}
            <View style={[styles.deviceIdCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <ThemedText style={[styles.deviceIdLabel, { color: theme.textSecondary }]}>
                معرف جهازك (أرسله لنا للتفعيل)
              </ThemedText>
              <Pressable style={styles.deviceIdRow} onPress={handleCopyDeviceId}>
                <ThemedText style={[styles.deviceIdText, { color: TEAL }]} numberOfLines={1}>
                  {deviceId ? deviceId.slice(0, 24) + (deviceId.length > 24 ? "..." : "") : "جاري التحميل..."}
                </ThemedText>
                <View style={[styles.copyBtn, { backgroundColor: copied ? "#22c55e18" : TEAL + "18", borderColor: copied ? "#22c55e" : TEAL }]}>
                  <Feather name={copied ? "check" : "copy"} size={14} color={copied ? "#22c55e" : TEAL} />
                  <ThemedText style={[styles.copyBtnText, { color: copied ? "#22c55e" : TEAL }]}>
                    {copied ? "تم النسخ" : "نسخ"}
                  </ThemedText>
                </View>
              </Pressable>
            </View>

            {/* Steps */}
            <View style={[styles.stepsCard, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <ThemedText style={[styles.stepsTitle, { color: theme.text }]}>خطوات التفعيل:</ThemedText>
              {[
                "انسخ معرف جهازك أعلاه",
                "تواصل معنا عبر واتساب أو اتصال",
                "أرسل معرف جهازك وانتظر التفعيل",
                "اضغط على زر التحقق من التفعيل",
              ].map((step, i) => (
                <View key={i} style={styles.stepRow}>
                  <View style={[styles.stepNum, { backgroundColor: TEAL }]}>
                    <ThemedText style={styles.stepNumText}>{i + 1}</ThemedText>
                  </View>
                  <ThemedText style={[styles.stepText, { color: theme.textSecondary }]}>{step}</ThemedText>
                </View>
              ))}
            </View>

            {/* Contact Buttons */}
            <View style={styles.contactRow}>
              <Pressable onPress={handleCall} style={[styles.contactBtn, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}>
                <Feather name="phone" size={18} color={theme.primary} />
                <ThemedText style={[styles.contactBtnText, { color: theme.primary }]}>اتصال</ThemedText>
              </Pressable>
              <Pressable onPress={handleWhatsApp} style={[styles.contactBtn, { backgroundColor: "#25D36618", borderColor: "#25D366" }]}>
                <Feather name="message-circle" size={18} color="#25D366" />
                <ThemedText style={[styles.contactBtnText, { color: "#25D366" }]}>واتساب</ThemedText>
              </Pressable>
            </View>

            {/* Check Activation Button */}
            <Pressable
              onPress={handleCheckActivation}
              disabled={checkingActivation}
              style={[styles.checkBtn, { backgroundColor: TEAL, opacity: checkingActivation ? 0.7 : 1 }]}
            >
              {checkingActivation ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Feather name="refresh-cw" size={18} color="#fff" />
              )}
              <ThemedText style={styles.checkBtnText}>
                {checkingActivation ? "جاري التحقق..." : "التحقق من التفعيل"}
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
    lineHeight: 22,
  },
  deviceIdCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  deviceIdLabel: {
    fontSize: 12,
    marginBottom: Spacing.sm,
    textAlign: "right",
  },
  deviceIdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
  },
  deviceIdText: {
    fontSize: 13,
    fontWeight: "700",
    flex: 1,
    textAlign: "right",
    letterSpacing: 0.5,
  },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  copyBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  stepsCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
    gap: Spacing.sm,
  },
  stepsTitle: {
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 4,
    textAlign: "right",
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  stepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    justifyContent: "center",
    alignItems: "center",
  },
  stepNumText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "700",
  },
  stepText: {
    fontSize: 13,
    flex: 1,
    textAlign: "right",
  },
  contactRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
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
  checkBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md + 2,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  checkBtnText: {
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
