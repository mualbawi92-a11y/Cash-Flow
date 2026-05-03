import React, { useCallback, useEffect, useRef } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Modal,
  Dimensions,
  ScrollView,
  Share,
  Platform,
  Alert,
  Text,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { BlurView } from "expo-blur";
import ViewShot from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import Svg, { Path } from "react-native-svg";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { formatCurrency, Transaction, CURRENCIES } from "@/types/transaction";

export interface ReceiptRow {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface ReceiptData {
  title: string;
  transactionId: string;
  amount: number;
  currency: string;
  date: string;
  rows: ReceiptRow[];
  transaction?: Transaction;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onDetails?: () => void;
  data: ReceiptData | null;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const RECEIPT_WIDTH = Math.min(SCREEN_WIDTH - 48, 360);
const ACCENT = "#00A877";
const TOOTH_SIZE = 9;

function buildZigzag(width: number, toothSize: number): string {
  const count = Math.round(width / (toothSize * 2));
  const step = width / count;
  let d = `M 0 ${toothSize}`;
  for (let i = 0; i < count; i++) {
    const xMid = i * step + step / 2;
    const xEnd = (i + 1) * step;
    d += ` L ${xMid} 0 L ${xEnd} ${toothSize}`;
  }
  d += ` L ${width} ${toothSize} L ${width} ${toothSize * 3} L 0 ${toothSize * 3} Z`;
  return d;
}

export default function TransactionReceipt({ visible, onClose, onDetails, data }: Props) {
  const { theme } = useTheme();
  const viewShotRef = useRef<ViewShot>(null);
  const translateY = useSharedValue(60);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 220 });
      translateY.value = withSpring(0, { damping: 17, stiffness: 155 });
    } else {
      opacity.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(60, { duration: 200 });
    }
  }, [visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const cardStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const handleShareText = useCallback(async () => {
    if (!data) return;
    try {
      const lines = [
        `${data.title} — ${formatCurrency(data.amount, data.currency)}`,
        `رقم العملية: ${data.transactionId}`,
        `التاريخ: ${new Date(data.date).toLocaleDateString("ar-IQ")}`,
        "---",
        ...data.rows.map((r) => `${r.label}: ${r.value}`),
      ];
      await Share.share({ message: lines.join("\n") });
    } catch {}
  }, [data]);

  const handleShareImage = useCallback(async () => {
    if (!data || !viewShotRef.current) return;
    try {
      const uri = await viewShotRef.current.capture!();
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/png",
          dialogTitle: "مشاركة الإيصال",
          UTI: "public.png",
        });
      }
    } catch (e) {
      Alert.alert("خطأ", "تعذّر التقاط الإيصال");
    }
  }, [data]);

  if (!data) return null;

  const zigzagPath = buildZigzag(RECEIPT_WIDTH, TOOTH_SIZE);
  const currencyLabel = CURRENCIES.find((c) => c.code === data.currency)?.name || data.currency;
  const amountStr = (() => {
    const hasDecimals = data.amount % 1 !== 0;
    const num = hasDecimals ? data.amount.toFixed(2) : String(Math.round(data.amount));
    const parts = num.split(".");
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return parts.join(".");
  })();
  const amountFontSize = amountStr.length > 14 ? 26 : amountStr.length > 10 ? 30 : 34;

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <BlurView intensity={35} tint="dark" style={StyleSheet.absoluteFill} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={[styles.wrapper, cardStyle]}>

            {/* ─── كرت الإيصال ─── */}
            <ViewShot ref={viewShotRef} options={{ format: "png", quality: 1.0 }} style={styles.viewShot}>
            <View style={styles.card}>

              {/* الرأس الأخضر */}
              <View style={styles.header}>
                {/* أزرار المشاركة */}
                <View style={styles.headerActions}>
                  {Platform.OS !== "web" && (
                    <Pressable onPress={handleShareImage} style={styles.headerActionBtn} testID="button-share-image">
                      <Feather name="image" size={15} color="rgba(255,255,255,0.85)" />
                    </Pressable>
                  )}
                  <Pressable onPress={handleShareText} style={styles.headerActionBtn} testID="button-share-text">
                    <Feather name="share-2" size={15} color="rgba(255,255,255,0.85)" />
                  </Pressable>
                </View>

                {/* دائرة الصح */}
                <View style={styles.checkRing}>
                  <View style={styles.checkCircle}>
                    <Feather name="check" size={32} color="#fff" />
                  </View>
                </View>
              </View>

              {/* الحافة المسننة */}
              <View style={styles.zigzagWrap}>
                <Svg width={RECEIPT_WIDTH} height={TOOTH_SIZE * 3}>
                  <Path d={zigzagPath} fill="#fff" />
                </Svg>
              </View>

              {/* الجسم الأبيض */}
              <View style={styles.body}>
                {/* تم بنجاح */}
                <Text style={[styles.successText, { color: ACCENT }]}>
                  تم بنجاح
                </Text>

                {/* نوع العملية */}
                {data.title ? (
                  <Text style={styles.titleText}>
                    {data.title}
                  </Text>
                ) : null}

                {/* المبلغ — اسم العملة فوق، الرقم تحته */}
                <View style={styles.amountBlock}>
                  <Text style={styles.currencyNameLabel}>{currencyLabel}</Text>
                  <Text
                    style={[styles.amountText, { fontSize: amountFontSize }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {amountStr}
                  </Text>
                </View>

                {/* فاصل منقط */}
                <View style={styles.dotLine} />

                {/* صفوف التفاصيل */}
                <View style={styles.details}>
                  {data.rows.map((row, i) => (
                    <View key={i} style={styles.detailRow}>
                      <ThemedText
                        style={[
                          styles.detailValue,
                          { color: row.highlight ? ACCENT : "#111" },
                          row.highlight && styles.detailValueBold,
                        ]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {row.value}
                      </ThemedText>
                      <ThemedText style={styles.detailLabel}>{row.label}</ThemedText>
                    </View>
                  ))}
                </View>
              </View>

              {/* أسفل الكرت */}
              <View style={styles.cardBottom} />
            </View>
            </ViewShot>

            {/* ─── الأزرار ─── */}
            <Pressable
              style={styles.doneBtn}
              onPress={onClose}
              testID="button-receipt-done"
            >
              <ThemedText style={styles.doneBtnText}>تم</ThemedText>
            </Pressable>

            <Pressable
              style={[styles.detailsBtn, { borderColor: ACCENT }]}
              onPress={onDetails ?? onClose}
              testID="button-receipt-details"
            >
              <ThemedText style={[styles.detailsBtnText, { color: ACCENT }]}>
                تفاصيل الحركة
              </ThemedText>
            </Pressable>

          </Animated.View>
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  wrapper: {
    alignItems: "center",
    width: RECEIPT_WIDTH,
  },

  viewShot: {
    width: RECEIPT_WIDTH,
    borderRadius: 20,
    overflow: "hidden",
  },

  /* ─── الكرت ─── */
  card: {
    width: RECEIPT_WIDTH,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 12,
  },

  /* الرأس */
  header: {
    backgroundColor: ACCENT,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingBottom: 30,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  headerActions: {
    flexDirection: "row",
    alignSelf: "flex-end",
    gap: 8,
    marginBottom: 12,
  },
  headerActionBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.18)",
  },

  /* دائرة الصح */
  checkRing: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "rgba(255,255,255,0.25)",
    justifyContent: "center",
    alignItems: "center",
  },
  checkCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: ACCENT,
    borderWidth: 3,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },

  /* الحافة المسننة */
  zigzagWrap: {
    backgroundColor: ACCENT,
    marginBottom: -1,
  },

  /* الجسم الأبيض */
  body: {
    backgroundColor: "#fff",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 22,
  },
  successText: {
    fontSize: 13,
    fontFamily: "Tajawal_700Bold",
    textAlign: "center",
    marginBottom: 10,
  },
  titleText: {
    fontSize: 22,
    fontFamily: "Tajawal_700Bold",
    textAlign: "center",
    color: "#111",
    marginBottom: 8,
  },
  amountBlock: {
    alignItems: "center",
    marginBottom: 14,
  },
  currencyNameLabel: {
    fontFamily: "Tajawal_400Regular",
    fontSize: 13,
    color: "#555",
    marginBottom: 2,
    textAlign: "center",
  },
  amountText: {
    fontFamily: "Tajawal_700Bold",
    color: "#111",
    textAlign: "center",
  },
  dotLine: {
    borderBottomWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#D0D0D0",
    marginBottom: 14,
  },
  details: {
    gap: 13,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  detailLabel: {
    fontSize: 13,
    fontFamily: "Tajawal_400Regular",
    color: "#888",
    flexShrink: 0,
  },
  detailValue: {
    fontSize: 13,
    fontFamily: "Tajawal_400Regular",
    color: "#111",
    flex: 1,
    textAlign: "left",
  },
  detailValueBold: {
    fontFamily: "Tajawal_700Bold",
    fontSize: 14,
  },
  cardBottom: {
    backgroundColor: "#fff",
    height: 14,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },

  /* ─── أزرار ─── */
  doneBtn: {
    marginTop: 20,
    width: RECEIPT_WIDTH,
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: "center",
    backgroundColor: "#F5C518",
  },
  doneBtnText: {
    color: "#1A1A1A",
    fontSize: 17,
    fontWeight: "700",
    fontFamily: "Tajawal_700Bold",
  },
  detailsBtn: {
    marginTop: 10,
    width: RECEIPT_WIDTH,
    paddingVertical: 14,
    borderRadius: 30,
    borderWidth: 1.5,
    alignItems: "center",
    backgroundColor: "transparent",
  },
  detailsBtnText: {
    fontSize: 16,
    fontFamily: "Tajawal_700Bold",
  },
});
