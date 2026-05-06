import React, { useState, useCallback, useMemo, useRef } from "react";
import {
  View, StyleSheet, FlatList, Pressable, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert, ScrollView, Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { CameraView, useCameraPermissions } from "expo-camera";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { TransactionCard } from "@/components/TransactionCard";
import { StatCard } from "@/components/StatCard";
import { FAB } from "@/components/FAB";
import { DatePickerField } from "@/components/DatePickerField";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import {
  PeerTransfer,
  getIncomingTransfers,
  generateOTP,
  confirmDelivery,
  cancelNetworkTransfer,
  getOrCreatePeerId,
} from "@/lib/network";
import { Transaction, formatCurrency, CURRENCIES } from "@/types/transaction";
import {
  getTransactions,
  getSystemAccount,
  generateId,
  saveTransaction,
  updateAccountCurrencyBalance,
  recalculateAllBalances,
} from "@/lib/storage";

type MainTab = "outgoing" | "incoming";

export default function IncomingNetworkTransfersScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<any>();

  const [mainTab, setMainTab] = useState<MainTab>("outgoing");

  // بيانات محلية
  const [outgoingTxns, setOutgoingTxns] = useState<Transaction[]>([]);
  const [incomingTxns, setIncomingTxns] = useState<Transaction[]>([]);
  // حوالات الشبكة المنتظرة (من السيرفر)
  const [pendingNetwork, setPendingNetwork] = useState<PeerTransfer[]>([]);

  // فلاتر
  const [searchText, setSearchText] = useState("");
  const [dateFrom, setDateFrom] = useState<Date>(() => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d;
  });
  const [dateTo, setDateTo] = useState<Date>(new Date());
  const [currencyFilter, setCurrencyFilter] = useState("all");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // مودال التسليم
  const [selectedTransfer, setSelectedTransfer] = useState<PeerTransfer | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [generatedOtp, setGeneratedOtp] = useState<{ otp: string; expiry: string } | null>(null);
  const [delivering, setDelivering] = useState(false);

  // بحث بالرقم / QR
  const [transferSearchText, setTransferSearchText] = useState("");
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const qrScanned = useRef(false);

  const load = useCallback(async () => {
    try {
      const myId = await getOrCreatePeerId();
      const [allTxns, networkIncoming] = await Promise.all([
        getTransactions(),
        getIncomingTransfers(myId),
      ]);
      setOutgoingTxns(allTxns.filter((t) => t.type === "network_outgoing"));
      setIncomingTxns(allTxns.filter((t) => t.type === "network_incoming"));
      setPendingNetwork(
        networkIncoming.filter((t) => t.status === "pending" || t.status === "otp_generated")
      );
    } catch (e) {
      console.error("Error loading network transfers:", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));

  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  // فلترة المعاملات المحلية
  const applyFilters = (list: Transaction[]) => {
    return list.filter((t) => {
      const txDate = new Date(t.createdAt);
      const from = new Date(dateFrom); from.setHours(0, 0, 0, 0);
      const to = new Date(dateTo); to.setHours(23, 59, 59, 999);
      if (txDate < from || txDate > to) return false;
      if (currencyFilter !== "all" && t.currency !== currencyFilter) return false;
      if (searchText.trim()) {
        const q = searchText.trim().toLowerCase();
        return (
          (t.senderName || "").toLowerCase().includes(q) ||
          (t.beneficiaryName || "").toLowerCase().includes(q) ||
          (t.accountName || "").toLowerCase().includes(q) ||
          (t.notes || "").toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  };

  const filteredOutgoing = useMemo(() => applyFilters(outgoingTxns), [outgoingTxns, dateFrom, dateTo, currencyFilter, searchText]);
  const filteredIncoming = useMemo(() => applyFilters(incomingTxns), [incomingTxns, dateFrom, dateTo, currencyFilter, searchText]);

  const allCurrencies = useMemo(() => {
    const txns = mainTab === "outgoing" ? outgoingTxns : incomingTxns;
    const codes = new Set(txns.map((t) => t.currency));
    return CURRENCIES.filter((c) => codes.has(c.code));
  }, [mainTab, outgoingTxns, incomingTxns]);

  const outgoingTotal = useMemo(
    () => filteredOutgoing.filter((t) => t.status === "completed").reduce((s, t) => s + t.amount, 0),
    [filteredOutgoing]
  );
  const incomingTotal = useMemo(
    () => filteredIncoming.filter((t) => t.status === "completed").reduce((s, t) => s + t.amount, 0),
    [filteredIncoming]
  );

  // ─── بحث عن حوالة بالرقم أو QR ─────────────────────────────────────────────
  const findAndOpenTransfer = useCallback((rawValue: string) => {
    const val = rawValue.replace("TRANSFER:", "").trim().toUpperCase();
    if (!val) return;
    const found = pendingNetwork.find((t) => {
      const shortId = t.id.replace(/-/g, "").substring(0, 8).toUpperCase();
      return shortId === val || t.id.toUpperCase() === val || t.id.replace(/-/g, "").toUpperCase() === val;
    });
    if (found) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTransferSearchText("");
      setSelectedTransfer(found);
      setOtp("");
      setGeneratedOtp(null);
      setShowDeliveryModal(true);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("لم يُعثر على الحوالة", "تحقق من الرقم أو تأكد أن الحوالة لم تُسلَّم بعد");
    }
  }, [pendingNetwork]);

  const handleQrScanned = useCallback(({ data }: { data: string }) => {
    if (qrScanned.current) return;
    qrScanned.current = true;
    setShowQrScanner(false);
    setTimeout(() => {
      qrScanned.current = false;
      findAndOpenTransfer(data);
    }, 400);
  }, [findAndOpenTransfer]);

  const openQrScanner = async () => {
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        Alert.alert("إذن الكاميرا", "يرجى السماح بالوصول للكاميرا لمسح رمز QR");
        return;
      }
    }
    qrScanned.current = false;
    setShowQrScanner(true);
  };

  // ─── OTP / تسليم ────────────────────────────────────────────────────────────
  const openDelivery = (transfer: PeerTransfer) => {
    setSelectedTransfer(transfer); setOtp(""); setGeneratedOtp(null); setShowDeliveryModal(true);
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
    } finally { setDelivering(false); }
  };

  const handleConfirmDelivery = async () => {
    if (!selectedTransfer || !otp.trim()) { Alert.alert("خطأ", "أدخل رمز التسليم"); return; }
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
    } finally { setDelivering(false); }
  };

  const handleCancelNetwork = (transfer: PeerTransfer) => {
    Alert.alert("إلغاء", "هل تريد إلغاء هذه الحوالة؟", [
      { text: "لا", style: "cancel" },
      { text: "إلغاء الحوالة", style: "destructive", onPress: async () => {
        try { await cancelNetworkTransfer(transfer.id); load(); }
        catch (e: any) { Alert.alert("خطأ", e.message || "فشل الإلغاء"); }
      }},
    ]);
  };

  // ─── بطاقة حوالة الشبكة المنتظرة ─────────────────────────────────────────
  const renderPendingCard = (item: PeerTransfer) => (
    <View key={item.id} style={[styles.pendingCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "50" }]}>
      <View style={styles.pendingHeader}>
        <View style={[styles.pendingBadge, { backgroundColor: theme.primary + "20" }]}>
          <Feather name="wifi" size={12} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>
            {item.status === "otp_generated" ? "رمز مُولَّد" : "بانتظار التسليم"}
          </ThemedText>
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary }}>
          {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
        </ThemedText>
      </View>
      <View style={styles.pendingBody}>
        <View style={styles.nameRow}>
          <View style={styles.nameBlock}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>المرسل</ThemedText>
            <ThemedText type="h4" numberOfLines={1}>{item.senderName}</ThemedText>
          </View>
          <Feather name="arrow-left" size={16} color={theme.primary} />
          <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>المستفيد</ThemedText>
            <ThemedText type="h4" numberOfLines={1}>{item.beneficiaryName}</ThemedText>
          </View>
        </View>
        <View style={[styles.amountRow, { backgroundColor: theme.primary + "12" }]}>
          <ThemedText type="h3" style={{ color: theme.primary }}>
            {formatCurrency(item.amount, item.currency)}
          </ThemedText>
          {item.commission > 0 ? (
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              عمولة: {formatCurrency(item.commission, item.commissionCurrency)}
            </ThemedText>
          ) : null}
        </View>
        <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right" }}>
          من: {item.fromOfficeName}
          {item.receivingCity ? ` · ${item.receivingCity}` : ""}
        </ThemedText>
      </View>
      <View style={styles.pendingActions}>
        <Pressable
          onPress={() => openDelivery(item)}
          style={[styles.actionBtn, { backgroundColor: theme.primary, flex: 2 }]}
        >
          <Feather name="check-circle" size={15} color="#fff" />
          <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>تسليم الحوالة</ThemedText>
        </Pressable>
        <Pressable
          onPress={() => handleCancelNetwork(item)}
          style={[styles.actionBtn, { backgroundColor: theme.error + "15", flex: 1 }]}
        >
          <Feather name="x" size={15} color={theme.error} />
          <ThemedText type="small" style={{ color: theme.error }}>إلغاء</ThemedText>
        </Pressable>
      </View>
    </View>
  );

  const renderHeader = () => (
    <View>
      {/* تبويبات رئيسية */}
      <View style={[styles.mainTabs, { backgroundColor: theme.backgroundSecondary }]}>
        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMainTab("outgoing"); setCurrencyFilter("all"); setSearchText(""); }}
          style={[styles.mainTab, mainTab === "outgoing" && { backgroundColor: theme.warning }]}
        >
          <Feather name="arrow-up-right" size={15} color={mainTab === "outgoing" ? "#fff" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: mainTab === "outgoing" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
            صادرة
          </ThemedText>
          {outgoingTxns.length > 0 ? (
            <View style={[styles.badge, { backgroundColor: mainTab === "outgoing" ? "#ffffff30" : theme.warning + "60" }]}>
              <ThemedText type="small" style={{ color: mainTab === "outgoing" ? "#fff" : theme.warning, fontSize: 10, fontWeight: "700" }}>
                {outgoingTxns.length}
              </ThemedText>
            </View>
          ) : null}
        </Pressable>

        <Pressable
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setMainTab("incoming"); setCurrencyFilter("all"); setSearchText(""); }}
          style={[styles.mainTab, mainTab === "incoming" && { backgroundColor: theme.primary }]}
        >
          <Feather name="arrow-down-left" size={15} color={mainTab === "incoming" ? "#fff" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: mainTab === "incoming" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
            واردة
          </ThemedText>
          {pendingNetwork.length > 0 ? (
            <View style={[styles.badge, { backgroundColor: mainTab === "incoming" ? "#ffffff30" : theme.error }]}>
              <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                {pendingNetwork.length}
              </ThemedText>
            </View>
          ) : null}
        </Pressable>
      </View>

      {/* إحصائيات */}
      <View style={styles.statsRow}>
        {mainTab === "outgoing" ? (
          <StatCard icon="send" label="إجمالي الصادر" value={formatCurrency(outgoingTotal, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.warning} />
        ) : (
          <StatCard icon="inbox" label="إجمالي الوارد" value={formatCurrency(incomingTotal, currencyFilter !== "all" ? currencyFilter : "USD")} color={theme.primary} />
        )}
      </View>

      {/* بحث */}
      <View style={[styles.searchBar, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
        <Feather name="search" size={18} color={theme.textSecondary} />
        <TextInput
          style={[styles.searchInput, { color: theme.text }]}
          placeholder="بحث بالاسم أو ملاحظة..."
          placeholderTextColor={theme.textSecondary}
          value={searchText}
          onChangeText={setSearchText}
          textAlign="right"
        />
        {searchText.length > 0 ? (
          <Pressable onPress={() => setSearchText("")}>
            <Feather name="x" size={16} color={theme.textSecondary} />
          </Pressable>
        ) : null}
      </View>

      {/* فلتر التاريخ */}
      <View style={styles.dateRow}>
        <DatePickerField value={dateFrom} onChange={setDateFrom} label="من تاريخ" containerStyle={{ flex: 1 }} />
        <DatePickerField value={dateTo} onChange={setDateTo} label="إلى تاريخ" containerStyle={{ flex: 1 }} />
      </View>

      {/* فلتر العملة */}
      {allCurrencies.length > 0 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.currencyRow} contentContainerStyle={{ gap: Spacing.sm }}>
          <Pressable
            onPress={() => setCurrencyFilter("all")}
            style={[styles.currencyBtn, { backgroundColor: currencyFilter === "all" ? theme.primary : theme.backgroundSecondary }]}
          >
            <ThemedText type="small" style={{ color: currencyFilter === "all" ? "#fff" : theme.textSecondary }}>الكل</ThemedText>
          </Pressable>
          {allCurrencies.map((c) => (
            <Pressable
              key={c.code}
              onPress={() => setCurrencyFilter(c.code)}
              style={[styles.currencyBtn, { backgroundColor: currencyFilter === c.code ? theme.primary : theme.backgroundSecondary }]}
            >
              <ThemedText type="small" style={{ color: currencyFilter === c.code ? "#fff" : theme.textSecondary }}>{c.code}</ThemedText>
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right", marginBottom: Spacing.md }}>
        {mainTab === "outgoing" ? filteredOutgoing.length : filteredIncoming.length + pendingNetwork.length} حوالة
      </ThemedText>

      {/* بحث عن حوالة بالرقم أو QR — يظهر فقط في تبويب الواردة */}
      {mainTab === "incoming" ? (
        <View style={[styles.lookupBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.primary + "40" }]}>
          <View style={styles.lookupHeader}>
            <Feather name="search" size={14} color={theme.primary} />
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>تسليم بالرقم أو QR</ThemedText>
          </View>
          <View style={styles.lookupRow}>
            <TextInput
              style={[styles.lookupInput, { color: theme.text, backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
              placeholder="أدخل رقم الحوالة (8 أحرف)..."
              placeholderTextColor={theme.textSecondary}
              value={transferSearchText}
              onChangeText={setTransferSearchText}
              autoCapitalize="characters"
              maxLength={36}
              textAlign="right"
              returnKeyType="search"
              onSubmitEditing={() => findAndOpenTransfer(transferSearchText)}
            />
            <Pressable
              onPress={() => findAndOpenTransfer(transferSearchText)}
              disabled={!transferSearchText.trim()}
              style={[styles.lookupBtn, { backgroundColor: transferSearchText.trim() ? theme.primary : theme.border }]}
            >
              <Feather name="arrow-left" size={18} color="#fff" />
            </Pressable>
            {Platform.OS !== "web" ? (
              <Pressable onPress={openQrScanner} style={[styles.lookupBtn, { backgroundColor: theme.warning }]}>
                <Feather name="camera" size={18} color="#fff" />
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}

      {/* بطاقات الحوالات المنتظرة من الشبكة (أعلى قائمة الواردة) */}
      {mainTab === "incoming" && pendingNetwork.length > 0 ? (
        <View style={{ marginBottom: Spacing.sm }}>
          <View style={[styles.sectionLabel, { backgroundColor: theme.primary + "15" }]}>
            <Feather name="wifi" size={13} color={theme.primary} />
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>
              منتظرة التسليم ({pendingNetwork.length})
            </ThemedText>
          </View>
          {pendingNetwork.map(renderPendingCard)}
          {incomingTxns.length > 0 ? (
            <View style={[styles.sectionLabel, { backgroundColor: theme.backgroundSecondary, marginTop: Spacing.sm }]}>
              <Feather name="check-circle" size={13} color={theme.success} />
              <ThemedText type="small" style={{ color: theme.success, fontWeight: "700" }}>
                مُسلَّمة ({filteredIncoming.length})
              </ThemedText>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );

  if (loading) {
    return (
      <GradientBackground>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  const listData = mainTab === "outgoing" ? filteredOutgoing : filteredIncoming;

  return (
    <GradientBackground>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + Spacing.fabSize + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={listData}
        keyExtractor={(item) => item.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Feather
              name={mainTab === "outgoing" ? "send" : "inbox"}
              size={44}
              color={theme.textSecondary}
            />
            <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md, textAlign: "center" }}>
              {mainTab === "outgoing"
                ? "لا توجد حوالات صادرة عبر الشبكة"
                : "لا توجد حوالات واردة عبر الشبكة"}
            </ThemedText>
          </View>
        }
        renderItem={({ item }) => (
          <TransactionCard
            transaction={item as Transaction}
            onPress={() => navigation.navigate("TransactionDetails", { transaction: item })}
          />
        )}
      />

      <FAB
        onPress={() => navigation.navigate("NewTransfer", { initialType: "network_outgoing" })}
        bottom={tabBarHeight + Spacing.lg}
      />

      {/* مودال ماسح QR */}
      <Modal visible={showQrScanner} animationType="slide" onRequestClose={() => setShowQrScanner(false)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView
            style={{ flex: 1 }}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleQrScanned}
          />
          <View style={[styles.qrOverlay, { paddingBottom: insets.bottom + 24 }]}>
            <View style={styles.qrFrame} />
            <ThemedText type="body" style={{ color: "#fff", textAlign: "center", marginTop: 24 }}>
              وجّه الكاميرا نحو رمز QR الموجود على الإيصال
            </ThemedText>
            <Pressable
              onPress={() => setShowQrScanner(false)}
              style={[styles.qrCloseBtn, { marginTop: 24 }]}
            >
              <Feather name="x" size={20} color="#fff" />
              <ThemedText type="body" style={{ color: "#fff" }}>إغلاق</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* مودال التسليم */}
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

              <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4 }}>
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
  badge: { minWidth: 20, height: 20, borderRadius: 10, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  statsRow: { marginBottom: Spacing.md },
  searchBar: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, marginBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 4 },
  dateRow: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  currencyRow: { marginBottom: Spacing.md, maxHeight: 36 },
  currencyBtn: { paddingVertical: Spacing.sm, paddingHorizontal: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  sectionLabel: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: Spacing.md, paddingVertical: 6, borderRadius: BorderRadius.md, marginBottom: Spacing.sm },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: Spacing["3xl"] },
  // بطاقة منتظرة
  pendingCard: { borderRadius: BorderRadius.lg, borderWidth: 1.5, padding: Spacing.md, marginBottom: Spacing.md },
  pendingHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.sm },
  pendingBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 3, borderRadius: BorderRadius.sm },
  pendingBody: { gap: Spacing.sm, marginBottom: Spacing.sm },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nameBlock: { flex: 1 },
  amountRow: { borderRadius: BorderRadius.md, padding: Spacing.sm, alignItems: "center" },
  pendingActions: { flexDirection: "row", gap: Spacing.sm },
  actionBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: Spacing.md, borderRadius: BorderRadius.lg },
  // مودال
  deliveryModal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.lg },
  deliveryInfo: { borderRadius: BorderRadius.lg, padding: Spacing.lg, marginBottom: Spacing.lg },
  otpBox: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.lg, alignItems: "center" },
  generateBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, marginBottom: Spacing.lg },
  divider: { flexDirection: "row", alignItems: "center", marginVertical: Spacing.md },
  dividerLine: { flex: 1, height: 1 },
  otpInput: { borderRadius: BorderRadius.lg, borderWidth: 2, padding: Spacing.lg, fontSize: 28, fontWeight: "700", letterSpacing: 8, marginBottom: Spacing.lg, textAlign: "center" },
  confirmBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  // بحث / QR
  lookupBox: { borderRadius: BorderRadius.lg, borderWidth: 1.5, padding: Spacing.md, marginBottom: Spacing.md, gap: Spacing.sm },
  lookupHeader: { flexDirection: "row", alignItems: "center", gap: 6 },
  lookupRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  lookupInput: { flex: 1, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: 10, fontSize: 15 },
  lookupBtn: { width: 44, height: 44, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center" },
  // ماسح QR
  qrOverlay: { position: "absolute", bottom: 0, left: 0, right: 0, alignItems: "center", paddingHorizontal: Spacing.xl },
  qrFrame: { width: 220, height: 220, borderRadius: 16, borderWidth: 3, borderColor: "#00A877", backgroundColor: "transparent" },
  qrCloseBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(255,255,255,0.15)", paddingVertical: 12, paddingHorizontal: 24, borderRadius: 30 },
});
