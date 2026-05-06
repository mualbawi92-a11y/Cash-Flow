import React, { useState, useCallback } from "react";
import { View, StyleSheet, FlatList, Pressable, RefreshControl, ActivityIndicator, Modal, TextInput, Alert, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import {
  PeerTransfer,
  getIncomingTransfers,
  getOutgoingTransfers,
  generateOTP,
  confirmDelivery,
  cancelNetworkTransfer,
  getOrCreatePeerId,
} from "@/lib/network";
import { formatCurrency } from "@/types/transaction";
import { getTransactions, getSystemAccount, generateId, saveTransaction, updateAccountCurrencyBalance, recalculateAllBalances } from "@/lib/storage";

type MainTab = "incoming" | "outgoing";
type StatusFilter = "pending" | "delivered" | "all";

export default function IncomingNetworkTransfersScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<any>();

  const [mainTab, setMainTab] = useState<MainTab>("incoming");
  const [incomingTransfers, setIncomingTransfers] = useState<PeerTransfer[]>([]);
  const [outgoingTransfers, setOutgoingTransfers] = useState<PeerTransfer[]>([]);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("pending");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // مودال التسليم (للواردة فقط)
  const [selectedTransfer, setSelectedTransfer] = useState<PeerTransfer | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState<{ otp: string; expiry: string } | null>(null);
  const [delivering, setDelivering] = useState(false);

  const load = useCallback(async () => {
    try {
      const myId = await getOrCreatePeerId();
      const [incoming, outgoing] = await Promise.all([
        getIncomingTransfers(myId),
        getOutgoingTransfers(myId),
      ]);
      setIncomingTransfers(incoming);
      setOutgoingTransfers(outgoing);
    } catch (e) {
      console.error("Error loading network transfers:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => {
    setLoading(true);
    load();
  }, [load]));

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const openDelivery = (transfer: PeerTransfer) => {
    setSelectedTransfer(transfer);
    setOtp("");
    setGeneratedOtp(null);
    setShowDeliveryModal(true);
  };

  const handleGenerateOTP = async () => {
    if (!selectedTransfer) return;
    try {
      setDelivering(true);
      const result = await generateOTP(selectedTransfer.id);
      setGeneratedOtp(result);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e: any) {
      Alert.alert("خطأ", e.message || "فشل توليد الرمز");
    } finally {
      setDelivering(false);
    }
  };

  const handleConfirmDelivery = async () => {
    if (!selectedTransfer || !otp.trim()) {
      Alert.alert("خطأ", "أدخل رمز التسليم");
      return;
    }
    try {
      setDelivering(true);
      const updated = await confirmDelivery(selectedTransfer.id, otp.trim());

      const pendingAccount = await getSystemAccount("pending_incoming");
      if (pendingAccount) {
        await updateAccountCurrencyBalance(pendingAccount.id, updated.currency, -updated.amount);
      }

      await saveTransaction({
        id: generateId(),
        type: "network_incoming",
        amount: updated.amount,
        currency: updated.currency,
        senderName: updated.senderName,
        beneficiaryName: updated.beneficiaryName,
        toAccountId: pendingAccount?.id,
        toAccountName: pendingAccount?.name,
        notes: `حوالة شبكة مُسلَّمة من ${updated.fromOfficeName} - رمز: ${updated.otp}`,
        status: "completed",
        createdAt: new Date().toISOString(),
      });

      await recalculateAllBalances();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setShowDeliveryModal(false);
      load();
      Alert.alert("تم التسليم", `تم تسليم الحوالة لـ ${updated.beneficiaryName} بنجاح`);
    } catch (e: any) {
      Alert.alert("خطأ", e.message || "فشل تأكيد التسليم - تحقق من الرمز");
    } finally {
      setDelivering(false);
    }
  };

  const handleCancel = (transfer: PeerTransfer) => {
    Alert.alert("إلغاء الحوالة", "هل تريد إلغاء هذه الحوالة؟", [
      { text: "لا", style: "cancel" },
      {
        text: "إلغاء الحوالة",
        style: "destructive",
        onPress: async () => {
          try {
            await cancelNetworkTransfer(transfer.id);
            load();
          } catch (e: any) {
            Alert.alert("خطأ", e.message || "فشل الإلغاء");
          }
        },
      },
    ]);
  };

  const statusColor = (status: string) => {
    switch (status) {
      case "pending": return theme.warning;
      case "otp_generated": return theme.primary;
      case "delivered": return theme.success;
      case "cancelled": return theme.error;
      default: return theme.textSecondary;
    }
  };

  const statusLabel = (status: string) => {
    switch (status) {
      case "pending": return "بانتظار التسليم";
      case "otp_generated": return "رمز مُولَّد";
      case "delivered": return "مُسلَّمة";
      case "cancelled": return "ملغية";
      default: return status;
    }
  };

  const filterTransfers = (list: PeerTransfer[]) => {
    let filtered = [...list];
    if (statusFilter === "pending") filtered = filtered.filter((t) => t.status === "pending" || t.status === "otp_generated");
    else if (statusFilter === "delivered") filtered = filtered.filter((t) => t.status === "delivered");
    if (searchText.trim()) {
      const q = searchText.trim().toLowerCase();
      filtered = filtered.filter(
        (t) =>
          t.senderName?.toLowerCase().includes(q) ||
          t.beneficiaryName?.toLowerCase().includes(q) ||
          t.id?.toLowerCase().includes(q)
      );
    }
    return filtered;
  };

  const pendingIncomingCount = incomingTransfers.filter(
    (t) => t.status === "pending" || t.status === "otp_generated"
  ).length;

  const listData = mainTab === "incoming" ? filterTransfers(incomingTransfers) : filterTransfers(outgoingTransfers);

  const renderCard = (item: PeerTransfer) => {
    const isIncoming = mainTab === "incoming";
    const accentColor = isIncoming ? theme.primary : theme.warning;
    const isPending = item.status === "pending" || item.status === "otp_generated";

    return (
      <View key={item.id} style={[styles.card, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
        <View style={styles.cardHeader}>
          <View style={[styles.statusBadge, { backgroundColor: statusColor(item.status) + "20" }]}>
            <ThemedText type="small" style={{ color: statusColor(item.status), fontWeight: "700" }}>
              {statusLabel(item.status)}
            </ThemedText>
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
          </ThemedText>
        </View>

        <View style={styles.cardBody}>
          <View style={styles.nameRow}>
            <View style={styles.nameBlock}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>المرسل</ThemedText>
              <ThemedText type="h4" numberOfLines={1}>{item.senderName}</ThemedText>
            </View>
            <Feather name="arrow-left" size={18} color={accentColor} />
            <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
              <ThemedText type="small" style={{ color: theme.textSecondary }}>المستفيد</ThemedText>
              <ThemedText type="h4" numberOfLines={1}>{item.beneficiaryName}</ThemedText>
            </View>
          </View>

          <View style={[styles.amountBox, { backgroundColor: accentColor + "15" }]}>
            <ThemedText type="h2" style={{ color: accentColor }}>
              {formatCurrency(item.amount, item.currency)}
            </ThemedText>
            {item.commission > 0 ? (
              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                عمولة: {formatCurrency(item.commission, item.commissionCurrency)}
              </ThemedText>
            ) : null}
          </View>

          {isIncoming ? (
            <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right" }}>
              من: {item.fromOfficeName}
            </ThemedText>
          ) : null}
          {item.receivingCity ? (
            <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right" }}>
              مدينة الاستلام: {item.receivingCity}
            </ThemedText>
          ) : null}
        </View>

        {/* أزرار الإجراءات */}
        {isPending ? (
          <View style={styles.actions}>
            {isIncoming ? (
              <Pressable
                onPress={() => openDelivery(item)}
                style={[styles.actionBtn, { backgroundColor: theme.primary }]}
              >
                <Feather name="check-circle" size={16} color="#fff" />
                <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>تسليم</ThemedText>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => handleCancel(item)}
              style={[styles.actionBtn, { backgroundColor: theme.error + "20", flex: isIncoming ? 0.5 : 1 }]}
            >
              <Feather name="x" size={16} color={theme.error} />
              <ThemedText type="small" style={{ color: theme.error }}>إلغاء</ThemedText>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  if (loading) {
    return (
      <GradientBackground>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  return (
    <GradientBackground>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        data={listData}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListHeaderComponent={
          <View>
            {/* تبويبات رئيسية: صادرة / واردة */}
            <View style={[styles.mainTabs, { backgroundColor: theme.backgroundSecondary }]}>
              <Pressable
                onPress={() => { setMainTab("incoming"); setSearchText(""); setStatusFilter("pending"); }}
                style={[styles.mainTab, mainTab === "incoming" && { backgroundColor: theme.primary }]}
              >
                <Feather name="arrow-down-left" size={15} color={mainTab === "incoming" ? "#fff" : theme.textSecondary} />
                <ThemedText type="body" style={{ color: mainTab === "incoming" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
                  واردة
                </ThemedText>
                {pendingIncomingCount > 0 ? (
                  <View style={[styles.badge, { backgroundColor: mainTab === "incoming" ? "#ffffff40" : theme.error }]}>
                    <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                      {pendingIncomingCount}
                    </ThemedText>
                  </View>
                ) : null}
              </Pressable>

              <Pressable
                onPress={() => { setMainTab("outgoing"); setSearchText(""); setStatusFilter("all"); }}
                style={[styles.mainTab, mainTab === "outgoing" && { backgroundColor: theme.warning }]}
              >
                <Feather name="arrow-up-right" size={15} color={mainTab === "outgoing" ? "#fff" : theme.textSecondary} />
                <ThemedText type="body" style={{ color: mainTab === "outgoing" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
                  صادرة
                </ThemedText>
                {outgoingTransfers.length > 0 ? (
                  <View style={[styles.badge, { backgroundColor: mainTab === "outgoing" ? "#ffffff40" : theme.textSecondary + "80" }]}>
                    <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                      {outgoingTransfers.length}
                    </ThemedText>
                  </View>
                ) : null}
              </Pressable>
            </View>

            {/* شريط البحث */}
            <View style={[styles.searchBar, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <Feather name="search" size={16} color={theme.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: theme.text }]}
                placeholder="بحث بالاسم أو رقم الحوالة..."
                placeholderTextColor={theme.textSecondary}
                value={searchText}
                onChangeText={setSearchText}
                textAlign="right"
                returnKeyType="search"
              />
              {searchText.length > 0 ? (
                <Pressable onPress={() => setSearchText("")}>
                  <Feather name="x" size={16} color={theme.textSecondary} />
                </Pressable>
              ) : null}
            </View>

            {/* فلتر الحالة */}
            <View style={styles.filterRow}>
              {[
                { key: "pending" as StatusFilter, label: "منتظرة" },
                { key: "delivered" as StatusFilter, label: "مُسلَّمة" },
                { key: "all" as StatusFilter, label: "الكل" },
              ].map((f) => (
                <Pressable
                  key={f.key}
                  onPress={() => setStatusFilter(f.key)}
                  style={[
                    styles.filterBtn,
                    { backgroundColor: statusFilter === f.key ? (mainTab === "incoming" ? theme.primary : theme.warning) : theme.backgroundSecondary },
                  ]}
                >
                  <ThemedText type="small" style={{ color: statusFilter === f.key ? "#fff" : theme.textSecondary }}>
                    {f.label}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right", marginBottom: Spacing.md }}>
              {listData.length} حوالة
            </ThemedText>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather
              name={mainTab === "incoming" ? "inbox" : "send"}
              size={48}
              color={theme.textSecondary}
            />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md, textAlign: "center" }}>
              {mainTab === "incoming" ? "لا توجد حوالات واردة من الشبكة" : "لا توجد حوالات صادرة عبر الشبكة"}
            </ThemedText>
          </View>
        }
        renderItem={({ item }) => renderCard(item)}
      />

      {/* مودال تسليم الحوالات الواردة */}
      <Modal
        visible={showDeliveryModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowDeliveryModal(false)}
      >
        <View style={[styles.deliveryModal, { backgroundColor: theme.backgroundRoot, paddingTop: insets.top + Spacing.lg }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg }]}>
            <ThemedText type="h3">تسليم الحوالة</ThemedText>
            <Pressable onPress={() => setShowDeliveryModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {selectedTransfer ? (
            <ScrollView contentContainerStyle={{ padding: Spacing.lg }} keyboardShouldPersistTaps="handled">
              <View style={[styles.deliveryInfo, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText type="h4" style={{ textAlign: "center", marginBottom: Spacing.sm }}>
                  {selectedTransfer.beneficiaryName}
                </ThemedText>
                <ThemedText type="h2" style={{ color: theme.primary, textAlign: "center" }}>
                  {formatCurrency(selectedTransfer.amount, selectedTransfer.currency)}
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  من {selectedTransfer.fromOfficeName}
                </ThemedText>
              </View>

              {generatedOtp ? (
                <View style={[styles.otpBox, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "40" }]}>
                  <ThemedText type="small" style={{ color: theme.primary, marginBottom: 4 }}>رمز التسليم (OTP)</ThemedText>
                  <ThemedText type="h1" style={{ color: theme.primary, letterSpacing: 8, textAlign: "center" }}>
                    {generatedOtp.otp}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                    صالح حتى: {new Date(generatedOtp.expiry).toLocaleTimeString("ar-IQ")}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: Spacing.sm }}>
                    أعطِ هذا الرمز للمستفيد ليقدمه للمرسل للتأكيد
                  </ThemedText>
                </View>
              ) : (
                <Pressable
                  onPress={handleGenerateOTP}
                  disabled={delivering}
                  style={[styles.generateBtn, { backgroundColor: theme.warning }]}
                >
                  <Feather name="key" size={20} color="#fff" />
                  <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
                    {delivering ? "جاري التوليد..." : "توليد رمز التسليم"}
                  </ThemedText>
                </Pressable>
              )}

              <View style={styles.divider}>
                <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
                <ThemedText type="small" style={{ color: theme.textSecondary, marginHorizontal: Spacing.md }}>أو</ThemedText>
                <View style={[styles.dividerLine, { backgroundColor: theme.border }]} />
              </View>

              <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>
                أدخل الرمز المُستلَم من المرسل
              </ThemedText>
              <TextInput
                style={[styles.otpInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.primary }]}
                placeholder="الرمز المكوّن من 6 أرقام"
                placeholderTextColor={theme.textSecondary}
                value={otp}
                onChangeText={setOtp}
                keyboardType="numeric"
                maxLength={6}
                textAlign="center"
              />

              <Pressable
                onPress={handleConfirmDelivery}
                disabled={delivering || !otp.trim()}
                style={[styles.confirmBtn, { backgroundColor: delivering || !otp.trim() ? theme.textSecondary : theme.success }]}
              >
                <Feather name="check" size={20} color="#fff" />
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
                  {delivering ? "جاري التأكيد..." : "تأكيد التسليم"}
                </ThemedText>
              </Pressable>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  mainTabs: { flexDirection: "row", borderRadius: BorderRadius.xl, padding: 4, marginBottom: Spacing.md },
  mainTab: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg },
  badge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  searchBar: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, marginBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 14, paddingVertical: 4 },
  filterRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  filterBtn: { flex: 1, padding: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center" },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: Spacing["3xl"] },
  card: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.md },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.md },
  statusBadge: { paddingHorizontal: Spacing.md, paddingVertical: 4, borderRadius: BorderRadius.md },
  cardBody: { gap: Spacing.sm },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nameBlock: { flex: 1 },
  amountBox: { borderRadius: BorderRadius.md, padding: Spacing.md, alignItems: "center" },
  actions: { flexDirection: "row", gap: Spacing.sm, marginTop: Spacing.md },
  actionBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg },
  deliveryModal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.lg },
  deliveryInfo: { borderRadius: BorderRadius.lg, padding: Spacing.lg, marginBottom: Spacing.lg },
  otpBox: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.lg, alignItems: "center" },
  generateBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, marginBottom: Spacing.lg },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: Spacing.md },
  dividerLine: { flex: 1, height: 1 },
  label: { marginBottom: 4 },
  otpInput: { borderRadius: BorderRadius.lg, borderWidth: 2, padding: Spacing.lg, fontSize: 28, fontWeight: "700", letterSpacing: 8, marginBottom: Spacing.lg, textAlign: "center" },
  confirmBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
});
