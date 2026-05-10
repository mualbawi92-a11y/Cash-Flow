import React, { useCallback, useRef, useEffect } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Modal,
  Dimensions,
  ScrollView,
  Alert,
  Platform,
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
import QRCode from "react-native-qrcode-svg";
import { Feather } from "@expo/vector-icons";
import { ThemedText } from "./ThemedText";
import { formatCurrency, CURRENCIES } from "@/types/transaction";

export interface NetworkReceiptData {
  transferId: string;
  transferNumber: string;
  otp?: string;
  senderName: string;
  beneficiaryName: string;
  beneficiaryPhone?: string;
  amount: number;
  currency: string;
  agentName: string;
  agentCity?: string;
  receivingCity?: string;
  fromOfficeName: string;
  debitAccountName: string;
  createdAt: string;
}

interface Props {
  visible: boolean;
  data: NetworkReceiptData | null;
  onClose: () => void;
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

export default function NetworkTransferReceipt({ visible, data, onClose }: Props) {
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

  const handleShareImage = useCallback(async () => {
    if (!data || !viewShotRef.current) return;
    try {
      const uri = await viewShotRef.current.capture!();
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(uri, {
          mimeType: "image/png",
          dialogTitle: "مشاركة إيصال الحوالة",
          UTI: "public.png",
        });
      }
    } catch {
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

  const dateStr = new Date(data.createdAt).toLocaleDateString("ar-IQ", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

  const qrValue = `TRANSFER:${data.transferId}`;

  const rows = [
    { label: "رقم الحوالة", value: data.transferNumber, highlight: true },
    ...(data.otp ? [{ label: "رمز التسليم (OTP)", value: data.otp, otp: true }] : []),
    { label: "المرسل", value: data.senderName },
    { label: "المستفيد", value: data.beneficiaryName },
    ...(data.beneficiaryPhone ? [{ label: "هاتف المستفيد", value: data.beneficiaryPhone }] : []),
    { label: "العملة", value: currencyLabel },
    { label: "الوكيل المستلم", value: data.agentName },
    ...(data.receivingCity ? [{ label: "مدينة الاستلام", value: data.receivingCity }] : []),
    { label: "المكتب المرسل", value: data.fromOfficeName },
    { label: "حساب الصرف", value: data.debitAccountName },
    { label: "التاريخ", value: dateStr },
  ];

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

            <ViewShot ref={viewShotRef} options={{ format: "png", quality: 1.0 }} style={styles.viewShot}>
              <View style={styles.card}>

                {/* الرأس التيل */}
                <View style={styles.header}>
                  <View style={styles.headerActions}>
                    {Platform.OS !== "web" && (
                      <Pressable onPress={handleShareImage} style={styles.headerActionBtn}>
                        <Feather name="image" size={15} color="rgba(255,255,255,0.85)" />
                      </Pressable>
                    )}
                  </View>

                  <View style={styles.iconRing}>
                    <View style={styles.iconCircle}>
                      <Feather name="wifi" size={28} color="#fff" />
                    </View>
                  </View>

                  <Text style={styles.headerTitle}>حوالة عبر الشبكة</Text>
                  <Text style={styles.headerSubtitle}>تم الإرسال بنجاح</Text>
                </View>

                {/* الحافة المسننة */}
                <View style={styles.zigzagWrap}>
                  <Svg width={RECEIPT_WIDTH} height={TOOTH_SIZE * 3}>
                    <Path d={zigzagPath} fill="#fff" />
                  </Svg>
                </View>

                {/* الجسم الأبيض */}
                <View style={styles.body}>

                  {/* المبلغ */}
                  <View style={styles.amountBlock}>
                    <Text style={styles.currencyLabel}>{currencyLabel}</Text>
                    <Text style={[styles.amountText, { fontSize: amountFontSize }]} numberOfLines={1} adjustsFontSizeToFit>
                      {amountStr}
                    </Text>
                  </View>

                  {/* QR Code */}
                  <View style={styles.qrContainer}>
                    <QRCode
                      value={qrValue}
                      size={140}
                      color="#111111"
                      backgroundColor="#FFFFFF"
                      logo={undefined}
                    />
                    <Text style={styles.qrLabel}>امسح لتأكيد التسليم</Text>
                  </View>

                  {/* الفاصل المنقط */}
                  <View style={styles.dotLine} />

                  {/* التفاصيل */}
                  <View style={styles.details}>
                    {rows.map((row, i) => (
                      <View key={i} style={[(row as any).otp ? styles.otpDetailRow : styles.detailRow]}>
                        {(row as any).otp ? (
                          <View style={styles.otpValueBox}>
                            <Text style={styles.otpValueText}>{row.value}</Text>
                          </View>
                        ) : (
                          <ThemedText
                            style={[
                              styles.detailValue,
                              row.highlight && styles.detailValueHighlight,
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                          >
                            {row.value}
                          </ThemedText>
                        )}
                        <ThemedText style={styles.detailLabel}>{row.label}</ThemedText>
                      </View>
                    ))}
                  </View>
                </View>

                {/* أسفل الكرت */}
                <View style={styles.cardBottom} />
              </View>
            </ViewShot>

            {/* زر الإغلاق */}
            <Pressable style={styles.doneBtn} onPress={onClose} testID="button-network-receipt-done">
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
  card: {
    width: RECEIPT_WIDTH,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 12,
  },
  header: {
    backgroundColor: ACCENT,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingBottom: 24,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  headerActions: {
    flexDirection: "row",
    alignSelf: "flex-end",
    gap: 8,
    marginBottom: 10,
  },
  headerActionBtn: {
    padding: 7,
    borderRadius: 8,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "rgba(255,255,255,0.22)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 10,
  },
  iconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: ACCENT,
    borderWidth: 2.5,
    borderColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
  },
  headerTitle: {
    fontFamily: "Tajawal_700Bold",
    fontSize: 18,
    color: "#fff",
    marginBottom: 2,
  },
  headerSubtitle: {
    fontFamily: "Tajawal_400Regular",
    fontSize: 13,
    color: "rgba(255,255,255,0.8)",
  },
  zigzagWrap: {
    backgroundColor: ACCENT,
    marginBottom: -1,
  },
  body: {
    backgroundColor: "#fff",
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  amountBlock: {
    alignItems: "center",
    marginBottom: 16,
  },
  currencyLabel: {
    fontFamily: "Tajawal_400Regular",
    fontSize: 12,
    color: "#777",
    marginBottom: 2,
    textAlign: "center",
  },
  amountText: {
    fontFamily: "Tajawal_700Bold",
    color: "#111",
    textAlign: "center",
  },
  qrContainer: {
    alignItems: "center",
    marginBottom: 16,
    paddingVertical: 12,
    backgroundColor: "#F8FAFA",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E8F0EE",
  },
  qrLabel: {
    fontFamily: "Tajawal_400Regular",
    fontSize: 11,
    color: ACCENT,
    marginTop: 8,
    textAlign: "center",
  },
  dotLine: {
    borderBottomWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "#D0D0D0",
    marginBottom: 14,
  },
  details: {
    gap: 11,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  detailLabel: {
    fontSize: 12,
    fontFamily: "Tajawal_400Regular",
    color: "#888",
    flexShrink: 0,
  },
  detailValue: {
    fontSize: 12,
    fontFamily: "Tajawal_400Regular",
    color: "#111",
    flex: 1,
    textAlign: "left",
  },
  detailValueHighlight: {
    fontFamily: "Tajawal_700Bold",
    fontSize: 13,
    color: ACCENT,
  },
  otpDetailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    backgroundColor: "#FFF8E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: "#F59E0B40",
  },
  otpValueBox: {
    flex: 1,
    alignItems: "flex-start",
  },
  otpValueText: {
    fontFamily: "Tajawal_700Bold",
    fontSize: 20,
    color: "#B45309",
    letterSpacing: 6,
  },
  cardBottom: {
    backgroundColor: "#fff",
    height: 14,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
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
});
