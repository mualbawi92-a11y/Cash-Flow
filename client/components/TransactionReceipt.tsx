import React, { useRef, useCallback, useEffect } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Modal,
  Dimensions,
  ScrollView,
  Platform,
  I18nManager,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  runOnJS,
} from "react-native-reanimated";
import { BlurView } from "expo-blur";
import Svg, { Path } from "react-native-svg";
import { Feather } from "@expo/vector-icons";
import { captureRef } from "react-native-view-shot";
import * as Sharing from "expo-sharing";
import * as MediaLibrary from "expo-media-library";
import { ThemedText } from "./ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { formatCurrency } from "@/types/transaction";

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
}

interface Props {
  visible: boolean;
  onClose: () => void;
  data: ReceiptData | null;
}

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const RECEIPT_WIDTH = Math.min(SCREEN_WIDTH - 48, 360);
const WAVE_HEIGHT = 18;
const WAVE_COUNT = Math.ceil(RECEIPT_WIDTH / 24);

function buildWavePath(width: number, height: number, flip: boolean): string {
  const step = width / WAVE_COUNT;
  const points: string[] = [];
  if (!flip) {
    points.push(`M 0 ${height}`);
    for (let i = 0; i < WAVE_COUNT; i++) {
      const x1 = i * step + step / 2;
      const x2 = (i + 1) * step;
      points.push(`Q ${x1} 0 ${x2} ${height}`);
    }
    points.push(`L ${width} ${height} L ${width} ${height * 2} L 0 ${height * 2} Z`);
  } else {
    points.push(`M 0 0`);
    for (let i = 0; i < WAVE_COUNT; i++) {
      const x1 = i * step + step / 2;
      const x2 = (i + 1) * step;
      points.push(`Q ${x1} ${height} ${x2} 0`);
    }
    points.push(`L ${width} 0 L ${width} ${-height} L 0 ${-height} Z`);
  }
  return points.join(" ");
}

export default function TransactionReceipt({ visible, onClose, data }: Props) {
  const { theme } = useTheme();
  const receiptRef = useRef<View>(null);
  const translateY = useSharedValue(-400);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      opacity.value = withTiming(1, { duration: 220 });
      translateY.value = withSpring(0, { damping: 18, stiffness: 180 });
    } else {
      opacity.value = withTiming(0, { duration: 180 });
      translateY.value = withTiming(-400, { duration: 200 });
    }
  }, [visible]);

  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const receiptStyle = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));

  const handleShare = useCallback(async () => {
    if (!receiptRef.current) return;
    try {
      const uri = await captureRef(receiptRef, { format: "png", quality: 1 });
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, { mimeType: "image/png" });
      }
    } catch {}
  }, []);

  const handleSave = useCallback(async () => {
    if (!receiptRef.current) return;
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== "granted") return;
      const uri = await captureRef(receiptRef, { format: "png", quality: 1 });
      await MediaLibrary.saveToLibraryAsync(uri);
    } catch {}
  }, []);

  if (!data) return null;

  const receiptBg = theme.backgroundDefault;
  const accentColor = "#00A68A";
  const waveColor = receiptBg;
  const topWave = buildWavePath(RECEIPT_WIDTH, WAVE_HEIGHT, false);
  const bottomWave = buildWavePath(RECEIPT_WIDTH, WAVE_HEIGHT, true);

  const formattedDate = (() => {
    try {
      return new Date(data.date).toLocaleDateString("ar-IQ", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return data.date;
    }
  })();

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <Animated.View style={[styles.backdrop, backdropStyle]}>
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Animated.View style={receiptStyle}>
            <View ref={receiptRef} collapsable={false} style={[styles.receiptOuter, { width: RECEIPT_WIDTH }]}>
              {/* الموجة العلوية */}
              <View style={[styles.waveTop, { backgroundColor: theme.backgroundSecondary }]}>
                <Svg width={RECEIPT_WIDTH} height={WAVE_HEIGHT * 2} style={{ display: "flex" }}>
                  <Path d={topWave} fill={waveColor} />
                </Svg>
              </View>

              {/* جسم الإيصال */}
              <View style={[styles.receiptBody, { backgroundColor: receiptBg }]}>
                {/* قسم النجاح */}
                <View style={styles.successSection}>
                  <View style={[styles.successCircle, { backgroundColor: accentColor + "20", borderColor: accentColor }]}>
                    <View style={[styles.successCircleInner, { backgroundColor: accentColor }]}>
                      <Feather name="check" size={28} color="#fff" />
                    </View>
                  </View>
                  <ThemedText style={[styles.successText, { color: accentColor }]}>تمت العملية بنجاح</ThemedText>
                  <ThemedText style={[styles.titleText, { color: theme.text }]}>{data.title}</ThemedText>
                </View>

                {/* المبلغ الرئيسي */}
                <View style={[styles.amountBox, { backgroundColor: accentColor + "12", borderColor: accentColor + "30" }]}>
                  <ThemedText style={[styles.amountLabel, { color: theme.textSecondary }]}>المبلغ</ThemedText>
                  <ThemedText style={[styles.amountValue, { color: accentColor }]}>
                    {formatCurrency(data.amount, data.currency)}
                  </ThemedText>
                </View>

                {/* الخط المنقط */}
                <View style={[styles.dottedLine, { borderColor: theme.textSecondary + "30" }]} />

                {/* تفاصيل العملية */}
                <View style={styles.detailsSection}>
                  {data.rows.map((row, i) => (
                    <View key={i} style={[styles.detailRow, row.highlight && styles.detailRowHighlight]}>
                      <ThemedText style={[styles.detailLabel, { color: theme.textSecondary }]}>{row.label}</ThemedText>
                      <ThemedText
                        style={[
                          styles.detailValue,
                          { color: row.highlight ? accentColor : theme.text },
                          row.highlight && styles.detailValueHighlight,
                        ]}
                        numberOfLines={2}
                      >
                        {row.value}
                      </ThemedText>
                    </View>
                  ))}
                </View>

                {/* الخط المنقط */}
                <View style={[styles.dottedLine, { borderColor: theme.textSecondary + "30" }]} />

                {/* التاريخ ورقم العملية */}
                <View style={styles.footerSection}>
                  <View style={styles.footerRow}>
                    <Feather name="calendar" size={13} color={theme.textSecondary} />
                    <ThemedText style={[styles.footerText, { color: theme.textSecondary }]}>{formattedDate}</ThemedText>
                  </View>
                  <View style={styles.footerRow}>
                    <Feather name="hash" size={13} color={theme.textSecondary} />
                    <ThemedText style={[styles.footerText, { color: theme.textSecondary }]} numberOfLines={1}>
                      {data.transactionId.slice(0, 16).toUpperCase()}
                    </ThemedText>
                  </View>
                </View>
              </View>

              {/* الموجة السفلية */}
              <View style={[styles.waveBottom, { backgroundColor: theme.backgroundSecondary }]}>
                <Svg width={RECEIPT_WIDTH} height={WAVE_HEIGHT * 2} style={{ display: "flex" }}>
                  <Path d={bottomWave} fill={waveColor} />
                </Svg>
              </View>
            </View>

            {/* أزرار الإجراءات */}
            <View style={[styles.actionsRow, { width: RECEIPT_WIDTH }]}>
              {Platform.OS !== "web" && (
                <>
                  <Pressable style={[styles.actionBtn, { backgroundColor: "rgba(255,255,255,0.15)" }]} onPress={handleSave}>
                    <Feather name="download" size={18} color="#fff" />
                    <ThemedText style={styles.actionBtnText}>حفظ</ThemedText>
                  </Pressable>
                  <Pressable style={[styles.actionBtn, { backgroundColor: "rgba(255,255,255,0.15)" }]} onPress={handleShare}>
                    <Feather name="share-2" size={18} color="#fff" />
                    <ThemedText style={styles.actionBtnText}>مشاركة</ThemedText>
                  </Pressable>
                </>
              )}
            </View>

            {/* زر تم */}
            <Pressable style={[styles.doneBtn, { backgroundColor: accentColor }]} onPress={onClose}>
              <ThemedText style={styles.doneBtnText}>تم</ThemedText>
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
    backgroundColor: "rgba(0,0,0,0.6)",
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingVertical: 40,
  },
  receiptOuter: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 12,
  },
  waveTop: {
    overflow: "hidden",
  },
  waveBottom: {
    overflow: "hidden",
  },
  receiptBody: {
    paddingHorizontal: 24,
    paddingVertical: 8,
  },
  successSection: {
    alignItems: "center",
    paddingVertical: 20,
    gap: 8,
  },
  successCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 4,
  },
  successCircleInner: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
  },
  successText: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "Tajawal_700Bold",
    letterSpacing: 0.3,
  },
  titleText: {
    fontSize: 20,
    fontWeight: "800",
    fontFamily: "Tajawal_700Bold",
    textAlign: "center",
  },
  amountBox: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 14,
    paddingHorizontal: 20,
    alignItems: "center",
    marginVertical: 12,
  },
  amountLabel: {
    fontSize: 12,
    fontFamily: "Tajawal_400Regular",
    marginBottom: 2,
  },
  amountValue: {
    fontSize: 30,
    fontWeight: "800",
    fontFamily: "Tajawal_700Bold",
    letterSpacing: 0.5,
  },
  dottedLine: {
    borderBottomWidth: 1.5,
    borderStyle: "dashed",
    marginVertical: 10,
  },
  detailsSection: {
    gap: 10,
    paddingVertical: 4,
  },
  detailRow: {
    flexDirection: "row-reverse",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  detailRowHighlight: {
    backgroundColor: "transparent",
  },
  detailLabel: {
    fontSize: 13,
    fontFamily: "Tajawal_400Regular",
    flex: 1,
    textAlign: "left",
  },
  detailValue: {
    fontSize: 13,
    fontWeight: "600",
    fontFamily: "Tajawal_700Bold",
    flex: 1,
    textAlign: "right",
  },
  detailValueHighlight: {
    fontSize: 14,
  },
  footerSection: {
    paddingVertical: 12,
    gap: 6,
    alignItems: "center",
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  footerText: {
    fontSize: 11,
    fontFamily: "Tajawal_400Regular",
  },
  actionsRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    marginTop: 16,
    paddingHorizontal: 4,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.25)",
  },
  actionBtnText: {
    color: "#fff",
    fontSize: 14,
    fontFamily: "Tajawal_700Bold",
    fontWeight: "700",
  },
  doneBtn: {
    marginTop: 12,
    paddingVertical: 14,
    paddingHorizontal: 48,
    borderRadius: 14,
    alignItems: "center",
    alignSelf: "center",
  },
  doneBtnText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "700",
    fontFamily: "Tajawal_700Bold",
  },
});
