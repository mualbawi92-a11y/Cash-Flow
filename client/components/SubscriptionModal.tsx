import React from "react";
import { View, StyleSheet, Modal, Pressable, Linking, Platform } from "react-native";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { getFreeLimit } from "@/lib/subscription";

interface SubscriptionModalProps {
  visible: boolean;
  onClose: () => void;
  onSubscribe?: () => void;
}

export function SubscriptionModal({ visible, onClose, onSubscribe }: SubscriptionModalProps) {
  const { theme } = useTheme();
  const freeLimit = getFreeLimit();

  const handleSubscribe = () => {
    if (onSubscribe) {
      onSubscribe();
    }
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
            <Feather name="lock" size={48} color={theme.warning} />
          </View>

          <ThemedText type="h2" style={styles.title}>
            انتهت الفترة التجريبية
          </ThemedText>

          <ThemedText style={[styles.message, { color: theme.textSecondary }]}>
            لقد وصلت إلى الحد الأقصى للعمليات المجانية ({freeLimit} عملية).
          </ThemedText>

          <ThemedText style={[styles.message, { color: theme.textSecondary }]}>
            للاستمرار في استخدام التطبيق، يرجى الاشتراك للحصول على وصول غير محدود.
          </ThemedText>

          <View style={styles.featuresContainer}>
            <View style={styles.featureRow}>
              <Feather name="check-circle" size={20} color={theme.success} />
              <ThemedText style={[styles.featureText, { color: theme.text }]}>
                عمليات غير محدودة
              </ThemedText>
            </View>
            <View style={styles.featureRow}>
              <Feather name="check-circle" size={20} color={theme.success} />
              <ThemedText style={[styles.featureText, { color: theme.text }]}>
                جميع الميزات متاحة
              </ThemedText>
            </View>
            <View style={styles.featureRow}>
              <Feather name="check-circle" size={20} color={theme.success} />
              <ThemedText style={[styles.featureText, { color: theme.text }]}>
                دعم فني
              </ThemedText>
            </View>
          </View>

          <Pressable
            style={[styles.subscribeButton, { backgroundColor: theme.primary }]}
            onPress={handleSubscribe}
          >
            <Feather name="star" size={20} color="#FFFFFF" />
            <ThemedText style={styles.subscribeButtonText}>
              اشترك الآن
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
  featuresContainer: {
    width: "100%",
    marginTop: Spacing.lg,
    marginBottom: Spacing.xl,
  },
  featureRow: {
    flexDirection: "row-reverse",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  featureText: {
    flex: 1,
    textAlign: "right",
  },
  subscribeButton: {
    flexDirection: "row-reverse",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    width: "100%",
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    marginBottom: Spacing.md,
  },
  subscribeButtonText: {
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
