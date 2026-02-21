import React, { useState } from "react";
import { View, StyleSheet, Modal, Pressable, Linking, TextInput, Alert, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getSubscriptionDays, CONTACT_INFO, activateWithCode } from "@/lib/subscription";

interface SubscriptionModalProps {
  visible: boolean;
  onClose: () => void;
  onActivated?: () => void;
  isExpired?: boolean;
  isTrialExceeded?: boolean;
  operationCount?: number;
  trialLimit?: number;
}

export function SubscriptionModal({ visible, onClose, onActivated, isExpired, isTrialExceeded, operationCount, trialLimit }: SubscriptionModalProps) {
  const { theme } = useTheme();
  const subscriptionDays = getSubscriptionDays();
  const [activationCode, setActivationCode] = useState("");
  const [loading, setLoading] = useState(false);

  const handleActivate = async () => {
    if (!activationCode.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال كود التفعيل");
      return;
    }

    setLoading(true);
    const success = await activateWithCode(activationCode);
    setLoading(false);

    if (success) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert("تم التفعيل", `تم تفعيل الاشتراك بنجاح! الاشتراك صالح لمدة ${subscriptionDays} يوم.`);
      setActivationCode("");
      if (onActivated) onActivated();
      onClose();
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("خطأ", "كود التفعيل غير صحيح. تأكد من الكود وحاول مرة أخرى.");
    }
  };

  const handleCall = () => {
    Linking.openURL(`tel:${CONTACT_INFO.phone}`);
  };

  const handleWhatsApp = () => {
    Linking.openURL(`https://wa.me/${CONTACT_INFO.whatsapp.replace(/^0/, "964")}`);
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.container, { backgroundColor: theme.backgroundDefault }]}>
          <View style={[styles.iconContainer, { backgroundColor: theme.warning + "20" }]}>
            <Feather name={isExpired ? "clock" : "lock"} size={48} color={theme.warning} />
          </View>

          <ThemedText type="h2" style={styles.title}>
            {isExpired ? "انتهى الاشتراك" : isTrialExceeded ? "انتهت الفترة التجريبية" : "مطلوب اشتراك"}
          </ThemedText>

          <ThemedText style={[styles.message, { color: theme.textSecondary }]}>
            {isExpired
              ? "انتهت صلاحية اشتراكك. يرجى تجديد الاشتراك للاستمرار في استخدام التطبيق."
              : isTrialExceeded
              ? `لقد استخدمت ${operationCount || trialLimit} قيد من أصل ${trialLimit} قيد مجاني. للاستمرار في استخدام التطبيق، تحتاج إلى اشتراك.`
              : "للاستمرار في استخدام التطبيق، تحتاج إلى اشتراك سنوي."}
          </ThemedText>

          <ThemedText style={[styles.message, { color: theme.textSecondary }]}>
            تواصل معنا للحصول على كود التفعيل:
          </ThemedText>

          <View style={styles.contactButtons}>
            <Pressable
              onPress={handleCall}
              style={[styles.contactButton, { backgroundColor: theme.primary + "15", borderColor: theme.primary }]}
            >
              <Feather name="phone" size={20} color={theme.primary} />
              <ThemedText style={{ color: theme.primary }}>اتصال</ThemedText>
            </Pressable>

            <Pressable
              onPress={handleWhatsApp}
              style={[styles.contactButton, { backgroundColor: "#25D36620", borderColor: "#25D366" }]}
            >
              <Feather name="message-circle" size={20} color="#25D366" />
              <ThemedText style={{ color: "#25D366" }}>واتساب</ThemedText>
            </Pressable>
          </View>

          <View style={[styles.divider, { backgroundColor: theme.border }]} />

          <ThemedText type="body" style={[styles.codeLabel, { color: theme.text }]}>
            أدخل كود التفعيل:
          </ThemedText>

          <TextInput
            value={activationCode}
            onChangeText={setActivationCode}
            placeholder="MHAXXXXX"
            placeholderTextColor={theme.textSecondary}
            style={[styles.codeInput, { 
              backgroundColor: theme.backgroundSecondary, 
              borderColor: theme.border,
              color: theme.text 
            }]}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <Pressable
            onPress={handleActivate}
            disabled={loading}
            style={[styles.activateButton, { backgroundColor: theme.success }]}
          >
            <Feather name="check-circle" size={20} color="#FFFFFF" />
            <ThemedText style={styles.activateButtonText}>
              {loading ? "جاري التحقق..." : "تفعيل"}
            </ThemedText>
          </Pressable>

          <Pressable
            style={[styles.closeButton, { borderColor: theme.border }]}
            onPress={onClose}
          >
            <ThemedText style={{ color: theme.textSecondary }}>
              إغلاق
            </ThemedText>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.lg,
  },
  container: {
    width: "100%",
    maxWidth: 360,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: "center",
  },
  iconContainer: {
    width: 96,
    height: 96,
    borderRadius: 48,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  title: {
    textAlign: "center",
    marginBottom: Spacing.md,
  },
  message: {
    textAlign: "center",
    marginBottom: Spacing.sm,
    lineHeight: 24,
  },
  contactButtons: {
    flexDirection: "row",
    gap: Spacing.md,
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  contactButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  divider: {
    width: "100%",
    height: 1,
    marginVertical: Spacing.lg,
  },
  codeLabel: {
    alignSelf: "flex-start",
    marginBottom: Spacing.sm,
  },
  codeInput: {
    width: "100%",
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    fontSize: 18,
    fontWeight: "600",
    textAlign: "center",
    letterSpacing: 2,
    marginBottom: Spacing.md,
  },
  activateButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    width: "100%",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  activateButtonText: {
    color: "#FFFFFF",
    fontWeight: "600",
    fontSize: 16,
  },
  closeButton: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
});
