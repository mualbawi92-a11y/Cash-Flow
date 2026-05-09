import React, { useState, useCallback, useRef } from "react";
import {
  View, StyleSheet, FlatList, Pressable, TextInput, Modal,
  Alert, ScrollView, Clipboard, Platform, Share, ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useBottomTabBarHeight } from "@react-navigation/bottom-tabs";
import { useFocusEffect } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { CameraView, useCameraPermissions } from "expo-camera";
import QRCode from "react-native-qrcode-svg";

import { ThemedText } from "@/components/ThemedText";
import { GradientBackground } from "@/components/GradientBackground";
import { FAB } from "@/components/FAB";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import {
  Agent, CommissionTier, AgentPairRequest,
  getAgents, saveAgent, deleteAgent, getOrCreatePeerId,
  sendPairRequest, getIncomingPairRequests, respondToPairRequest,
  registerPeer, getSentPairRequests, checkAgentHasTransfers,
  cancelPartnership, getCancelledPartnerships,
} from "@/lib/network";
import { usePairRequests } from "@/contexts/PairRequestsContext";
import { formatAmountInput, parseAmountInput, Account } from "@/types/transaction";
import { getAccounts, getSettings } from "@/lib/storage";

function generateId(): string {
  return Math.floor(1000000000 + Math.random() * 9000000000).toString();
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  client: "عميل", supplier: "مورد", bank: "بنك", cash: "صندوق",
  expense: "مصروف", revenue: "إيراد", system: "نظام",
};

const PEER_ID_RE = /^PEER-[A-Z0-9]+$/;

export default function AgentsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const { refreshPairRequests } = usePairRequests();

  // ── بيانات الشبكة ──────────────────────────────────────────────────────────
  const [agents, setAgents] = useState<Agent[]>([]);
  const [myPeerId, setMyPeerId] = useState("");
  const [myOfficeName, setMyOfficeName] = useState("");
  const [copied, setCopied] = useState(false);
  const [pairRequests, setPairRequests] = useState<AgentPairRequest[]>([]);
  const [sentRequests, setSentRequests] = useState<AgentPairRequest[]>([]);

  // ── modal الوكيل (إضافة/تعديل) ────────────────────────────────────────────
  const [showModal, setShowModal] = useState(false);
  const [editingAgent, setEditingAgent] = useState<Agent | null>(null);
  const [name, setName] = useState("");
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [peerId, setPeerId] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("");
  const [address, setAddress] = useState("");
  const [notes, setNotes] = useState("");
  const [tiers, setTiers] = useState<CommissionTier[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cities, setCities] = useState<string[]>([]);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [showCityDropdown, setShowCityDropdown] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  // ── modal شرائح العمولة ────────────────────────────────────────────────────
  const [showTiersModal, setShowTiersModal] = useState(false);
  const [tierMin, setTierMin] = useState("");
  const [tierMax, setTierMax] = useState("");
  const [tierComm, setTierComm] = useState("");
  const [tierCurrency, setTierCurrency] = useState("USD");
  const [editTierIdx, setEditTierIdx] = useState<number | null>(null);

  // ── وضع النموذج: إرسال طلب + حفظ وكيل بخطوة واحدة ─────────────────────────
  const [sendPairOnSave, setSendPairOnSave] = useState(false);
  const [isSendingRequest, setIsSendingRequest] = useState(false);

  // ── التبويب النشط ─────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<"requests" | "agents">("agents");

  // ── modal QR الوكيل ───────────────────────────────────────────────────────
  const [agentQrModal, setAgentQrModal] = useState<Agent | null>(null);

  // ── تأكيد الحذف ──────────────────────────────────────────────────────────
  const [deleteTarget, setDeleteTarget] = useState<Agent | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Agent | null>(null);

  // ── طلب ربط معلق (قيد القبول) ────────────────────────────────────────────
  const [pendingAcceptReq, setPendingAcceptReq] = useState<AgentPairRequest | null>(null);

  // ── بديل الكاميرا على الويب ──────────────────────────────────────────────
  const [webScanModal, setWebScanModal] = useState<"request" | "agent" | null>(null);
  const [webScanInput, setWebScanInput] = useState("");

  // ── ماسح QR مشترك ─────────────────────────────────────────────────────────
  const [showScannerModal, setShowScannerModal] = useState(false);
  const [scannerContext, setScannerContext] = useState<"request" | "agent">("request");
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const qrScanned = useRef(false);

  // ── تحميل البيانات ────────────────────────────────────────────────────────
  const load = useCallback(async () => {
    const [agentList, pid, allAccounts, settings] = await Promise.all([
      getAgents(),
      getOrCreatePeerId(),
      getAccounts(),
      getSettings(),
    ]);
    setAgents(agentList);
    setMyPeerId(pid);
    setMyOfficeName(settings.company?.name || "مكتبي");
    setAccounts(allAccounts.filter((a) => a.type !== "system" && !a.isLocked));
    setCities(settings.cities || []);

    if (pid) {
      const officeName = settings.company?.name || "مكتبي";
      const [requests, sent, cancelledList] = await Promise.all([
        getIncomingPairRequests(pid),
        getSentPairRequests(pid),
        getCancelledPartnerships(pid),
      ]);
      setPairRequests(requests);
      setSentRequests(sent);
      registerPeer(pid, officeName);

      // تحديث تلقائي: إذا الطرف الثاني ألغى الشراكة، نعلّم الوكيل محلياً كـ"ملغي"
      if (cancelledList.length > 0) {
        const currentAgents = await getAgents();
        let changed = false;
        for (const cancelled of cancelledList) {
          const otherPeerId = cancelled.fromPeerId === pid ? cancelled.toPeerId : cancelled.fromPeerId;
          const agent = currentAgents.find((a) => a.peerId.toUpperCase() === otherPeerId.toUpperCase());
          if (agent && agent.status !== "cancelled") {
            agent.status = "cancelled";
            await saveAgent(agent);
            changed = true;
          }
        }
        if (changed) {
          const updatedAgents = await getAgents();
          setAgents(updatedAgents);
          Alert.alert(
            "إشعار إلغاء شراكة",
            "قام أحد الوكلاء بإلغاء التعامل معك. تم تحديث قائمة الوكلاء.",
            [{ text: "حسناً" }]
          );
        }
      }
    }
  }, []);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  // ── نسخ ومشاركة ID ────────────────────────────────────────────────────────
  const handleCopyPeerId = (id: string) => {
    Clipboard.setString(id);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShareMyId = async () => {
    try {
      await Share.share({
        message: `معرفي في شبكة الحوالات:\n${myPeerId}\n(${myOfficeName})\n\nرمز الربط: PEER_AGENT:${myPeerId}:${myOfficeName}`,
        title: "Peer ID",
      });
    } catch (_) {}
  };

  // ── قبول / رفض طلب الربط ──────────────────────────────────────────────────
  const handleAcceptRequest = (req: AgentPairRequest) => {
    // احفظ الطلب مؤقتاً واعرض نموذج إكمال بيانات الوكيل
    setPendingAcceptReq(req);
    openNew({ peerId: req.fromPeerId });
  };

  const handleRejectRequest = (req: AgentPairRequest) => {
    Alert.alert("رفض الطلب", `هل تريد رفض طلب الربط من "${req.fromOfficeName || req.fromPeerId}"؟`, [
      { text: "إلغاء", style: "cancel" },
      {
        text: "رفض",
        style: "destructive",
        onPress: async () => {
          try {
            await respondToPairRequest(req.id, "rejected");
            setPairRequests((prev) => prev.filter((r) => r.id !== req.id));
            refreshPairRequests();
          } catch (_) {}
        },
      },
    ]);
  };

  // ── modal إضافة / تعديل الوكيل ────────────────────────────────────────────
  const openNew = (prefill?: { peerId?: string; name?: string; sendPair?: boolean }) => {
    setEditingAgent(null);
    setName(prefill?.name || "");
    setSelectedAccountId(null);
    setPeerId(prefill?.peerId || "");
    setPhone("");
    setCity("");
    setAddress("");
    setNotes("");
    setTiers([]);
    setAccountSearch("");
    setShowAccountDropdown(false);
    setShowCityDropdown(false);
    setSendPairOnSave(prefill?.sendPair ?? false);
    setShowModal(true);
  };

  const openEdit = (agent: Agent) => {
    setEditingAgent(agent);
    const linkedAccount = accounts.find((a) => a.id === agent.accountId);
    setName(linkedAccount?.name || agent.name);
    setSelectedAccountId(agent.accountId || null);
    setPeerId(agent.peerId);
    setPhone(agent.phone || "");
    setCity(agent.city || "");
    setAddress(agent.address || "");
    setNotes(agent.notes || "");
    setTiers([...agent.commissionTiers]);
    setAccountSearch("");
    setShowAccountDropdown(false);
    setShowCityDropdown(false);
    setShowModal(true);
  };

  const handleSelectAccount = (account: Account) => {
    setSelectedAccountId(account.id);
    setName(account.name);
    setShowAccountDropdown(false);
    setAccountSearch("");
  };

  const handleSelectCity = (c: string) => {
    setCity(c);
    setShowCityDropdown(false);
  };

  const handleSave = async () => {
    const targetPeerId = peerId.trim().toUpperCase();
    if (!targetPeerId) { Alert.alert("خطأ", "أدخل كود الوكيل (Peer ID)"); return; }
    if (!PEER_ID_RE.test(targetPeerId)) { Alert.alert("خطأ", "صيغة الكود غير صحيحة (مثال: PEER-ABCD1234)"); return; }
    if (sendPairOnSave && targetPeerId === myPeerId) { Alert.alert("خطأ", "لا يمكن إرسال طلب ربط لنفسك"); return; }
    if (!name.trim()) { Alert.alert("خطأ", "اختر اسم الوكيل / المكتب"); return; }
    if (!selectedAccountId) { Alert.alert("خطأ", "يجب اختيار الحساب المرتبط بهذا الوكيل"); return; }
    if (!phone.trim()) { Alert.alert("خطأ", "يجب إدخال رقم الموبايل"); return; }
    if (!city.trim()) { Alert.alert("خطأ", "يجب اختيار المدينة"); return; }

    setIsSendingRequest(true);
    try {
      const agent: Agent = {
        id: editingAgent?.id || generateId(),
        name: name.trim(),
        accountId: selectedAccountId || undefined,
        peerId: targetPeerId,
        phone: phone.trim() || undefined,
        city: city.trim() || undefined,
        address: address.trim() || undefined,
        notes: notes.trim() || undefined,
        commissionTiers: tiers,
        createdAt: editingAgent?.createdAt || new Date().toISOString(),
      };
      await saveAgent(agent);

      // إرسال طلب الربط إذا كان المستخدم فتح النموذج من زر الإضافة الرئيسي
      if (sendPairOnSave && myPeerId) {
        try {
          await sendPairRequest(myPeerId, myOfficeName, targetPeerId);
        } catch (err: any) {
          Alert.alert("تنبيه", err.message || "حُفظ الوكيل لكن فشل إرسال طلب الربط — يمكنك إعادة المحاولة لاحقاً");
        }
      }

      // إذا كان هذا قبولاً لطلب ربط — أرسل التأكيد للخادم الآن
      if (pendingAcceptReq) {
        try {
          await respondToPairRequest(pendingAcceptReq.id, "accepted");
          setPairRequests((prev) => prev.filter((r) => r.id !== pendingAcceptReq.id));
          refreshPairRequests();
        } catch (err: any) {
          Alert.alert("خطأ", err.message || "فشل تأكيد قبول الطلب");
          return;
        }
        setPendingAcceptReq(null);
      }

      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      setShowModal(false);
      load();
    } finally {
      setIsSendingRequest(false);
    }
  };

  const handleDelete = async (agent: Agent) => {
    const hasTransfers = await checkAgentHasTransfers(agent.peerId, myPeerId);
    if (hasTransfers) {
      Alert.alert(
        "لا يمكن حذف الوكيل",
        `الوكيل "${agent.name}" لديه حوالات مسجّلة. استخدم زر الإلغاء (⊘) لإيقاف التعامل مع الاحتفاظ بالسجلات.`,
        [{ text: "حسناً", style: "cancel" }]
      );
    } else {
      setDeleteTarget(agent);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteAgent(deleteTarget.id);
    setDeleteTarget(null);
    load();
  };

  const confirmCancelAgent = async () => {
    if (!cancelTarget) return;
    const updated: Agent = { ...cancelTarget, status: "cancelled" };
    await saveAgent(updated);
    // إشعار الطرف الثاني بإلغاء الشراكة عبر السيرفر
    if (myPeerId && cancelTarget.peerId) {
      await cancelPartnership(myPeerId, cancelTarget.peerId);
    }
    setCancelTarget(null);
    load();
  };

  const reactivateAgent = async (agent: Agent) => {
    const updated: Agent = { ...agent, status: "active" };
    await saveAgent(updated);
    load();
  };

  // ── شرائح العمولة ─────────────────────────────────────────────────────────
  const openAddTier = () => {
    setEditTierIdx(null); setTierMin(""); setTierMax(""); setTierComm(""); setTierCurrency("USD");
    setShowTiersModal(true);
  };

  const openEditTier = (idx: number) => {
    const t = tiers[idx];
    setEditTierIdx(idx);
    setTierMin(t.minAmount.toString());
    setTierMax(t.maxAmount > 0 ? t.maxAmount.toString() : "");
    setTierComm(t.commission.toString());
    setTierCurrency(t.commissionCurrency);
    setShowTiersModal(true);
  };

  const handleSaveTier = () => {
    const min = parseFloat(parseAmountInput(tierMin)) || 0;
    const max = parseFloat(parseAmountInput(tierMax)) || 0;
    const comm = parseFloat(parseAmountInput(tierComm)) || 0;
    if (comm <= 0) { Alert.alert("خطأ", "أدخل مبلغ العمولة"); return; }
    const tier: CommissionTier = { minAmount: min, maxAmount: max, commission: comm, commissionCurrency: tierCurrency };
    const newTiers = [...tiers];
    if (editTierIdx !== null) { newTiers[editTierIdx] = tier; } else { newTiers.push(tier); }
    setTiers(newTiers.sort((a, b) => a.minAmount - b.minAmount));
    setShowTiersModal(false);
  };

  const deleteTier = (idx: number) => setTiers(tiers.filter((_, i) => i !== idx));

  const filteredAccounts = accounts.filter((a) =>
    a.name.toLowerCase().includes(accountSearch.toLowerCase())
  );

  // ── ماسح QR مشترك ─────────────────────────────────────────────────────────
  const openScanner = async (context: "request" | "agent") => {
    if (Platform.OS === "web") {
      setWebScanInput("");
      setWebScanModal(context);
      return;
    }
    if (!cameraPermission?.granted) {
      const result = await requestCameraPermission();
      if (!result.granted) {
        Alert.alert("إذن الكاميرا", "يرجى السماح بالوصول للكاميرا لمسح رمز QR");
        return;
      }
    }
    qrScanned.current = false;
    setScannerContext(context);
    setShowScannerModal(true);
  };

  const handleQrScanned = useCallback(({ data }: { data: string }) => {
    if (qrScanned.current) return;
    qrScanned.current = true;
    setShowScannerModal(false);
    setTimeout(() => {
      qrScanned.current = false;
      if (!data.startsWith("PEER_AGENT:")) {
        Alert.alert("خطأ", "رمز QR غير صالح — تأكد أنك تمسح رمز مكتب شبكة الحوالات");
        return;
      }
      const parts = data.split(":");
      const scannedPeerId = (parts[1] || "").trim().toUpperCase();
      const scannedName = parts.slice(2).join(":").trim();

      if (!scannedPeerId || !PEER_ID_RE.test(scannedPeerId)) {
        Alert.alert("خطأ", "رمز QR غير صالح — صيغة Peer ID غير مطابقة");
        return;
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      setPeerId(scannedPeerId);
      if (!name.trim() && scannedName) setName(scannedName);
    }, 400);
  }, [scannerContext, name]);

  const handleWebScanConfirm = () => {
    const raw = webScanInput.trim().toUpperCase();
    setWebScanModal(null);
    if (!raw) return;

    let peerId = "";
    let officeName = "";

    if (raw.startsWith("PEER_AGENT:")) {
      const parts = raw.split(":");
      peerId = (parts[1] || "").trim();
      officeName = parts.slice(2).join(":").trim();
    } else {
      peerId = raw;
    }

    if (!peerId || !PEER_ID_RE.test(peerId)) {
      Alert.alert("خطأ", "معرّف Peer ID غير صالح — تأكد من الصيغة: PEER-XXXXXXXX");
      return;
    }

    setPeerId(peerId);
    if (!name.trim() && officeName) setName(officeName);
  };

  const myQrValue = myPeerId ? `PEER_AGENT:${myPeerId}:${myOfficeName}` : "";

  // ── renderAgent ────────────────────────────────────────────────────────────
  const renderAgent = ({ item }: { item: Agent }) => {
    // تحديد حالة العلاقة مع هذا الوكيل
    const sentReq = sentRequests.find((r) => r.toPeerId.trim().toUpperCase() === item.peerId.trim().toUpperCase());
    const incomingReq = pairRequests.find((r) => r.fromPeerId.trim().toUpperCase() === item.peerId.trim().toUpperCase());
    let statusLabel = "";
    let statusColor = "";
    let statusIcon: string = "";
    if (incomingReq) {
      statusLabel = "طلب وارد"; statusColor = "#F59E0B"; statusIcon = "user-plus";
    } else if (sentReq) {
      if (sentReq.status === "accepted") { statusLabel = "مرتبط"; statusColor = "#10B981"; statusIcon = "check-circle"; }
      else if (sentReq.status === "pending") { statusLabel = "تم الإرسال"; statusColor = "#F59E0B"; statusIcon = "clock"; }
      else { statusLabel = "مرفوض"; statusColor = "#EF4444"; statusIcon = "x-circle"; }
    }

    return (
    <Pressable
      onPress={() => openEdit(item)}
      style={[styles.agentCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
    >
      <View style={styles.agentHeader}>
        <View style={[styles.agentIcon, { backgroundColor: theme.primary + "20" }]}>
          <Feather name="users" size={22} color={theme.primary} />
        </View>
        <View style={{ flex: 1, marginRight: Spacing.sm }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            <ThemedText type="h4" style={item.status === "cancelled" ? { color: theme.textSecondary, textDecorationLine: "line-through" } : undefined}>
              {item.accountId ? (accounts.find((a) => a.id === item.accountId)?.name || item.name) : item.name}
            </ThemedText>
            {item.status === "cancelled" ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: "#EF444420", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Feather name="slash" size={11} color="#EF4444" />
                <ThemedText type="small" style={{ color: "#EF4444", fontWeight: "700", fontSize: 11 }}>ملغي</ThemedText>
              </View>
            ) : statusLabel ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: statusColor + "20", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 }}>
                <Feather name={statusIcon as any} size={11} color={statusColor} />
                <ThemedText type="small" style={{ color: statusColor, fontWeight: "700", fontSize: 11 }}>{statusLabel}</ThemedText>
              </View>
            ) : null}
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary, fontFamily: "monospace" }}>{item.peerId}</ThemedText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 }}>
            {item.phone ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Feather name="phone" size={11} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.phone}</ThemedText>
              </View>
            ) : null}
            {item.city ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Feather name="map-pin" size={11} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.city}</ThemedText>
              </View>
            ) : null}
            {item.address ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Feather name="home" size={11} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.address}</ThemedText>
              </View>
            ) : null}
          </View>
        </View>
        <Pressable
          onPress={(e) => { e.stopPropagation(); setAgentQrModal(item); }}
          style={[styles.agentQrBtn, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "30" }]}
          testID={`button-agent-qr-${item.id}`}
        >
          <Feather name="grid" size={18} color={theme.primary} />
        </Pressable>
        {item.status === "cancelled" ? (
          <Pressable
            onPress={(e) => { e.stopPropagation(); reactivateAgent(item); }}
            style={[styles.agentActionBtn, { backgroundColor: "#10B98120" }]}
            testID={`button-agent-reactivate-${item.id}`}
          >
            <Feather name="refresh-cw" size={15} color="#10B981" />
          </Pressable>
        ) : (
          <>
            <Pressable
              onPress={(e) => { e.stopPropagation(); setCancelTarget(item); }}
              style={[styles.agentActionBtn, { backgroundColor: "#F59E0B20" }]}
              testID={`button-agent-cancel-${item.id}`}
            >
              <Feather name="slash" size={15} color="#F59E0B" />
            </Pressable>
            <Pressable
              onPress={(e) => { e.stopPropagation(); handleDelete(item); }}
              style={[styles.agentActionBtn, { backgroundColor: theme.error + "15" }]}
              testID={`button-agent-delete-${item.id}`}
            >
              <Feather name="trash-2" size={15} color={theme.error} />
            </Pressable>
          </>
        )}
      </View>
      {(item.commissionTiers || []).length > 0 ? (
        <View style={[styles.tiersPreview, { backgroundColor: theme.backgroundSecondary }]}>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4 }}>
            جدول العمولات ({item.commissionTiers.length} شريحة)
          </ThemedText>
          {item.commissionTiers.slice(0, 2).map((t, i) => (
            <ThemedText key={i} type="small" style={{ color: theme.text }}>
              {t.minAmount.toLocaleString()} - {t.maxAmount > 0 ? t.maxAmount.toLocaleString() : "فأكثر"} : {t.commission} {t.commissionCurrency}
            </ThemedText>
          ))}
          {item.commissionTiers.length > 2 ? (
            <ThemedText type="small" style={{ color: theme.primary }}>+{item.commissionTiers.length - 2} شرائح أخرى</ThemedText>
          ) : null}
        </View>
      ) : null}
    </Pressable>
  );
  };

  // عدد الطلبات الواردة + الصادرة المعلقة
  const pendingRequestsCount = pairRequests.length + sentRequests.filter((r) => r.status === "pending").length;

  return (
    <GradientBackground>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + 80 + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── بطاقة معرّفي في الشبكة ── */}
        <View style={[styles.myIdCard, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "40", marginBottom: Spacing.lg }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.md }}>
            <Feather name="wifi" size={20} color={theme.primary} />
            <View style={{ flex: 1 }}>
              <ThemedText type="small" style={{ color: theme.primary }}>معرّفك في الشبكة — أرسله للمكتب الآخر</ThemedText>
              <ThemedText type="h4" style={{ color: theme.primary, letterSpacing: 2 }}>{myPeerId}</ThemedText>
              {myOfficeName ? (
                <ThemedText type="small" style={{ color: theme.primary + "AA" }}>{myOfficeName}</ThemedText>
              ) : null}
            </View>
          </View>
          {myQrValue ? (
            <View style={[styles.qrInlineBox, { backgroundColor: "#fff" }]}>
              <QRCode value={myQrValue} size={160} color="#000" backgroundColor="#fff" />
            </View>
          ) : null}
          <View style={styles.qrActions}>
            <Pressable
              onPress={() => handleCopyPeerId(myPeerId)}
              style={[styles.qrActionBtn, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "40" }]}
            >
              <Feather name={copied ? "check" : "copy"} size={15} color={copied ? "#22c55e" : theme.primary} />
              <ThemedText type="small" style={{ color: copied ? "#22c55e" : theme.primary }}>
                {copied ? "تم النسخ" : "نسخ ID"}
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={handleShareMyId}
              style={[styles.qrActionBtn, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "40" }]}
            >
              <Feather name="share-2" size={15} color={theme.primary} />
              <ThemedText type="small" style={{ color: theme.primary }}>مشاركة</ThemedText>
            </Pressable>
          </View>
        </View>

        {/* ── شريط التبويبين ── */}
        <View style={[styles.tabBar, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
          <Pressable
            onPress={() => setActiveTab("requests")}
            style={[styles.tabItem, activeTab === "requests" && { backgroundColor: theme.primary }]}
            testID="tab-requests"
          >
            <ThemedText type="small" style={{ color: activeTab === "requests" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
              طلبات الربط
            </ThemedText>
            {pendingRequestsCount > 0 ? (
              <View style={[styles.tabBadge, { backgroundColor: activeTab === "requests" ? "#ffffff50" : "#F59E0B" }]}>
                <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                  {pendingRequestsCount}
                </ThemedText>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            onPress={() => setActiveTab("agents")}
            style={[styles.tabItem, activeTab === "agents" && { backgroundColor: theme.primary }]}
            testID="tab-agents"
          >
            <ThemedText type="small" style={{ color: activeTab === "agents" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
              الوكلاء المقبولون
            </ThemedText>
            {agents.length > 0 ? (
              <View style={[styles.tabBadge, { backgroundColor: activeTab === "agents" ? "#ffffff50" : theme.primary + "80" }]}>
                <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>
                  {agents.length}
                </ThemedText>
              </View>
            ) : null}
          </Pressable>
        </View>

        {/* ══════════════ محتوى تبويب طلبات الربط ══════════════ */}
        {activeTab === "requests" ? (
          <View style={{ marginTop: Spacing.lg }}>

            {/* الطلبات الواردة */}
            <View style={[styles.sectionTitleRow, { marginBottom: Spacing.sm }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Feather name="download" size={16} color="#F59E0B" />
                <ThemedText type="h4" style={{ color: theme.text }}>واردة</ThemedText>
                {pairRequests.length > 0 ? (
                  <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: "#F59E0B", alignItems: "center", justifyContent: "center" }}>
                    <ThemedText type="small" style={{ color: "#fff", fontSize: 10, fontWeight: "700" }}>{pairRequests.length}</ThemedText>
                  </View>
                ) : null}
              </View>
            </View>

            {pairRequests.length === 0 ? (
              <View style={[styles.emptySection, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="inbox" size={28} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 6, textAlign: "center" }}>
                  لا توجد طلبات ربط واردة
                </ThemedText>
              </View>
            ) : (
              pairRequests.map((req) => (
                <View
                  key={req.id}
                  style={[styles.requestCard, { backgroundColor: "#FEF3C710", borderColor: "#F59E0B40" }]}
                >
                  <View style={[styles.requestIcon, { backgroundColor: "#F59E0B20" }]}>
                    <Feather name="user-plus" size={18} color="#F59E0B" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="body" style={{ fontWeight: "700", color: theme.text }}>
                      {req.fromOfficeName || "مكتب غير معروف"}
                    </ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary, fontFamily: "monospace", fontSize: 11 }}>
                      {req.fromPeerId}
                    </ThemedText>
                  </View>
                  <View style={{ flexDirection: "row", gap: Spacing.xs }}>
                    <Pressable
                      onPress={() => handleAcceptRequest(req)}
                      style={[styles.reqActionBtn, { backgroundColor: "#10B981" }]}
                      testID={`button-accept-request-${req.id}`}
                    >
                      <Feather name="check" size={15} color="#fff" />
                      <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>قبول</ThemedText>
                    </Pressable>
                    <Pressable
                      onPress={() => handleRejectRequest(req)}
                      style={[styles.reqActionBtn, { backgroundColor: "#EF444420", borderWidth: 1, borderColor: "#EF444450" }]}
                      testID={`button-reject-request-${req.id}`}
                    >
                      <Feather name="x" size={15} color="#EF4444" />
                    </Pressable>
                  </View>
                </View>
              ))
            )}

            {/* الطلبات الصادرة */}
            <View style={[styles.sectionTitleRow, { marginTop: Spacing.xl, marginBottom: Spacing.sm }]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <Feather name="upload" size={16} color={theme.primary} />
                <ThemedText type="h4" style={{ color: theme.text }}>صادرة</ThemedText>
              </View>
              <Pressable
                onPress={() => openNew({ sendPair: true })}
                style={[styles.addManualBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
                testID="button-new-request"
              >
                <Feather name="plus" size={14} color="#fff" />
                <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>طلب جديد</ThemedText>
              </Pressable>
            </View>

            {sentRequests.length === 0 ? (
              <View style={[styles.emptySection, { backgroundColor: theme.backgroundSecondary }]}>
                <Feather name="send" size={28} color={theme.textSecondary} />
                <ThemedText type="small" style={{ color: theme.textSecondary, marginTop: 6, textAlign: "center" }}>
                  لم ترسل أي طلبات ربط بعد
                </ThemedText>
              </View>
            ) : (
              sentRequests.map((req) => {
                const statusColor = req.status === "accepted" ? "#10B981" : req.status === "rejected" ? "#EF4444" : "#F59E0B";
                const statusLabel = req.status === "accepted" ? "مقبول" : req.status === "rejected" ? "مرفوض" : "قيد الانتظار";
                const statusIcon = req.status === "accepted" ? "check-circle" : req.status === "rejected" ? "x-circle" : "clock";
                // ابحث عن الوكيل المرتبط بهذا الطلب في القائمة المحلية
                const linkedAgent = agents.find(
                  (a) => a.peerId.toUpperCase() === req.toPeerId.toUpperCase()
                );
                const agentDisplayName = linkedAgent
                  ? (linkedAgent.accountId
                      ? (accounts.find((ac) => ac.id === linkedAgent.accountId)?.name || linkedAgent.name)
                      : linkedAgent.name)
                  : null;
                return (
                  <View
                    key={req.id}
                    style={[styles.requestCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
                  >
                    <View style={[styles.requestIcon, { backgroundColor: statusColor + "20" }]}>
                      <Feather name={statusIcon as any} size={18} color={statusColor} />
                    </View>
                    <View style={{ flex: 1 }}>
                      {agentDisplayName ? (
                        <ThemedText type="body" style={{ fontWeight: "700", color: theme.text }}>
                          {agentDisplayName}
                        </ThemedText>
                      ) : null}
                      <ThemedText
                        type="small"
                        style={{ color: theme.textSecondary, fontFamily: "monospace", fontSize: 12, letterSpacing: 1 }}
                      >
                        {req.toPeerId}
                      </ThemedText>
                      <View style={{ flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4 }}>
                        <View style={{ paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: statusColor + "20" }}>
                          <ThemedText type="small" style={{ color: statusColor, fontWeight: "700", fontSize: 11 }}>
                            {statusLabel}
                          </ThemedText>
                        </View>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        ) : null}

        {/* ══════════════ محتوى تبويب الوكلاء ══════════════ */}
        {activeTab === "agents" ? (
          <View style={{ marginTop: Spacing.lg }}>
            <View style={[styles.sectionTitleRow, { marginBottom: Spacing.md }]}>
              <ThemedText type="h4" style={{ color: theme.text }}>وكلاء الشبكة ({agents.length})</ThemedText>
              <Pressable
                onPress={() => openNew()}
                style={[styles.addManualBtn, { backgroundColor: theme.primary + "20", borderColor: theme.primary + "40" }]}
                testID="button-add-agent-manual"
              >
                <Feather name="plus" size={14} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary }}>يدوي</ThemedText>
              </Pressable>
            </View>

            {agents.length === 0 ? (
              <View style={styles.emptyState}>
                <Feather name="users" size={48} color={theme.textSecondary} />
                <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md, textAlign: "center" }}>
                  لا يوجد وكلاء بعد{"\n"}أرسل طلب ربط للمكتب الآخر وانتظر قبوله
                </ThemedText>
              </View>
            ) : (
              agents.map((item) => (
                <View key={item.id}>
                  {renderAgent({ item } as any)}
                </View>
              ))
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* FAB: إضافة وكيل وإرسال طلب ربط */}
      <FAB
        onPress={() => openNew({ sendPair: true })}
        bottom={tabBarHeight + Spacing.lg}
        testID="button-fab-send-request"
      />

      {/* ── modal ماسح QR مشترك ────────────────────────────────────────────── */}
      <Modal visible={showScannerModal} animationType="slide" onRequestClose={() => setShowScannerModal(false)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          {cameraPermission?.granted ? (
            <CameraView
              style={{ flex: 1 }}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={handleQrScanned}
            />
          ) : null}
          <View style={styles.scanOverlay} pointerEvents="none">
            <View style={styles.scanFrame}>
              <View style={[styles.scanCorner, styles.scanCornerTL]} />
              <View style={[styles.scanCorner, styles.scanCornerTR]} />
              <View style={[styles.scanCorner, styles.scanCornerBL]} />
              <View style={[styles.scanCorner, styles.scanCornerBR]} />
            </View>
            <ThemedText type="body" style={{ color: "#fff", marginTop: 24, textAlign: "center" }}>
              {scannerContext === "request" ? "امسح رمز QR المكتب الوجهة" : "امسح رمز QR الوكيل"}
            </ThemedText>
          </View>
          <Pressable
            onPress={() => setShowScannerModal(false)}
            style={[styles.scanCloseBtn, { bottom: insets.bottom + 32 }]}
          >
            <Feather name="x" size={24} color="#fff" />
            <ThemedText type="body" style={{ color: "#fff" }}>إغلاق</ThemedText>
          </Pressable>
        </View>
      </Modal>

      {/* ── modal إضافة/تعديل الوكيل (موحّد مع إرسال طلب الربط) ─────────────── */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setShowModal(false); setPendingAcceptReq(null); }}>
        <ScrollView
          style={[styles.formModal, { backgroundColor: theme.backgroundRoot }]}
          contentContainerStyle={{ padding: Spacing.lg, paddingBottom: insets.bottom + Spacing["3xl"] }}
          keyboardShouldPersistTaps="handled"
          nestedScrollEnabled
        >
          <View style={styles.modalHeader}>
            <ThemedText type="h3">
              {pendingAcceptReq
                ? `قبول طلب: ${pendingAcceptReq.fromOfficeName || pendingAcceptReq.fromPeerId}`
                : editingAgent ? "تعديل الوكيل" : sendPairOnSave ? "إضافة وكيل" : "إضافة وكيل يدوي"}
            </ThemedText>
            <Pressable onPress={() => { setShowModal(false); setPendingAcceptReq(null); }}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {/* شرح سياقي */}
          {sendPairOnSave && !pendingAcceptReq && !editingAgent ? (
            <View style={[styles.infoBox, { backgroundColor: theme.primary + "12", borderColor: theme.primary + "30" }]}>
              <Feather name="info" size={16} color={theme.primary} />
              <ThemedText type="small" style={{ color: theme.primary, flex: 1, lineHeight: 20 }}>
                أدخل كود الوكيل (Peer ID) أو امسح رمز QR. سيصله طلب الربط ويختار قبوله أو رفضه.
              </ThemedText>
            </View>
          ) : pendingAcceptReq ? (
            <View style={[styles.noTiers, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "40", borderWidth: 1, marginBottom: Spacing.md }]}>
              <ThemedText type="small" style={{ color: theme.primary, textAlign: "center" }}>
                أكمل بيانات الوكيل (الحساب والموبايل والمدينة) ثم اضغط تأكيد
              </ThemedText>
            </View>
          ) : null}

          {/* ① كود الوكيل (Peer ID) — أول */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>كود الوكيل (Peer ID) *</ThemedText>
          <View style={styles.peerIdRow}>
            <TextInput
              style={[styles.peerIdInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: peerId.trim() ? theme.primary + "80" : theme.border, fontFamily: "monospace" }]}
              placeholder="PEER-XXXXXXXX"
              placeholderTextColor={theme.textSecondary}
              value={peerId}
              onChangeText={(t) => setPeerId(t.toUpperCase())}
              textAlign="right"
              autoCapitalize="characters"
              onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
              testID="input-agent-peer-id"
              editable={!pendingAcceptReq}
            />
            <Pressable
              onPress={() => openScanner("agent")}
              style={[styles.scanQrBtn, { backgroundColor: theme.primary }]}
              testID="button-scan-agent-qr"
            >
              <Feather name="camera" size={20} color="#fff" />
            </Pressable>
          </View>
          <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm, fontSize: 11 }}>
            {pendingAcceptReq ? "تم ملؤه تلقائياً من طلب الربط" : `معرّفي: ${myPeerId}`}
          </ThemedText>

          {/* ② اسم الحساب */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>اسم الحساب *</ThemedText>
          <Pressable
            onPress={() => { setShowAccountDropdown(!showAccountDropdown); setShowCityDropdown(false); }}
            style={[styles.selectorBtn, { backgroundColor: theme.backgroundSecondary, borderColor: showAccountDropdown ? theme.primary : (name ? theme.primary + "80" : theme.error + "80") }]}
          >
            <View style={{ flex: 1 }}>
              {name ? (
                <ThemedText type="body" style={{ color: theme.text }}>{name}</ThemedText>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر الحساب المرتبط بهذا الوكيل...</ThemedText>
              )}
            </View>
            <Feather name={showAccountDropdown ? "chevron-up" : "chevron-down"} size={18} color={theme.textSecondary} />
          </Pressable>

          {showAccountDropdown ? (
            <View style={[styles.dropdown, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
              <TextInput
                style={[styles.searchInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
                placeholder="بحث عن حساب..."
                placeholderTextColor={theme.textSecondary}
                value={accountSearch}
                onChangeText={setAccountSearch}
                textAlign="right"
                autoFocus
              />
              <ScrollView style={{ maxHeight: 220 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                {filteredAccounts.length === 0 ? (
                  <View style={styles.dropdownEmpty}>
                    <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>لا توجد حسابات مطابقة</ThemedText>
                  </View>
                ) : filteredAccounts.map((acc) => (
                  <Pressable
                    key={acc.id}
                    onPress={() => handleSelectAccount(acc)}
                    style={[styles.dropdownItem, { borderBottomColor: theme.border, backgroundColor: selectedAccountId === acc.id ? theme.primary + "15" : "transparent" }]}
                  >
                    <View style={{ flex: 1 }}>
                      <ThemedText type="body" style={{ color: theme.text, fontWeight: selectedAccountId === acc.id ? "700" : "400" }}>
                        {acc.name}
                      </ThemedText>
                      <ThemedText type="small" style={{ color: theme.textSecondary }}>
                        {ACCOUNT_TYPE_LABELS[acc.type] || acc.type} · {acc.currency}
                      </ThemedText>
                    </View>
                    {selectedAccountId === acc.id ? <Feather name="check" size={16} color={theme.primary} /> : null}
                  </Pressable>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* ③ رقم الموبايل */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>رقم موبايل الوكيل *</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: phone.trim() ? theme.primary + "80" : theme.error + "60" }]}
            placeholder="رقم الموبايل"
            placeholderTextColor={theme.textSecondary}
            value={phone}
            onChangeText={setPhone}
            textAlign="right"
            keyboardType="phone-pad"
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          {/* ④ مدينة الوكيل */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>مدينة الوكيل *</ThemedText>
          <Pressable
            onPress={() => { setShowCityDropdown(!showCityDropdown); setShowAccountDropdown(false); }}
            style={[styles.selectorBtn, { backgroundColor: theme.backgroundSecondary, borderColor: showCityDropdown ? theme.primary : (city ? theme.primary + "80" : theme.border) }]}
          >
            <View style={{ flex: 1 }}>
              {city ? (
                <ThemedText type="body" style={{ color: theme.text }}>{city}</ThemedText>
              ) : (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>اختر المدينة...</ThemedText>
              )}
            </View>
            <Feather name={showCityDropdown ? "chevron-up" : "chevron-down"} size={18} color={city ? theme.primary : theme.textSecondary} />
          </Pressable>

          {showCityDropdown ? (
            <View style={[styles.dropdown, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
              {cities.length === 0 ? (
                <View style={styles.dropdownEmpty}>
                  <Feather name="map-pin" size={20} color={theme.textSecondary} />
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: 4 }}>أضف المدن من الإعدادات</ThemedText>
                </View>
              ) : (
                <ScrollView style={{ maxHeight: 200 }} nestedScrollEnabled keyboardShouldPersistTaps="handled">
                  {cities.map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => handleSelectCity(c)}
                      style={[styles.dropdownItem, { borderBottomColor: theme.border, backgroundColor: city === c ? theme.primary + "15" : "transparent" }]}
                    >
                      <ThemedText type="body" style={{ color: theme.text, fontWeight: city === c ? "700" : "400", flex: 1 }}>{c}</ThemedText>
                      {city === c ? <Feather name="check" size={16} color={theme.primary} /> : null}
                    </Pressable>
                  ))}
                </ScrollView>
              )}
            </View>
          ) : null}

          {/* ⑤ عنوان الوكيل */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>عنوان الوكيل</ThemedText>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            placeholder="عنوان المكتب أو الوكيل"
            placeholderTextColor={theme.textSecondary}
            value={address}
            onChangeText={setAddress}
            textAlign="right"
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          {/* ملاحظات */}
          <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>ملاحظات</ThemedText>
          <TextInput
            style={[styles.input, styles.notesInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            placeholder="ملاحظات إضافية"
            placeholderTextColor={theme.textSecondary}
            value={notes}
            onChangeText={setNotes}
            textAlign="right"
            multiline
            numberOfLines={3}
            onFocus={() => { setShowAccountDropdown(false); setShowCityDropdown(false); }}
          />

          {/* جدول العمولات */}
          <View style={styles.tiersSection}>
            <View style={styles.tiersHeader}>
              <ThemedText type="h4">جدول العمولات المتدرج</ThemedText>
              <Pressable onPress={openAddTier} style={[styles.addTierBtn, { backgroundColor: theme.primary }]}>
                <Feather name="plus" size={16} color="#fff" />
                <ThemedText type="small" style={{ color: "#fff" }}>إضافة شريحة</ThemedText>
              </Pressable>
            </View>
            {tiers.length === 0 ? (
              <View style={[styles.noTiers, { backgroundColor: theme.backgroundSecondary }]}>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  لا توجد شرائح عمولة بعد
                </ThemedText>
              </View>
            ) : (
              <View style={[styles.tiersTable, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
                <View style={[styles.tiersTableHeader, { borderBottomColor: theme.border }]}>
                  <ThemedText type="small" style={[styles.tierCell, { color: theme.textSecondary, flex: 1.5 }]}>من - إلى</ThemedText>
                  <ThemedText type="small" style={[styles.tierCell, { color: theme.textSecondary, flex: 1 }]}>العمولة</ThemedText>
                  <View style={{ width: 32 }} />
                </View>
                {tiers.map((t, i) => (
                  <Pressable key={i} onPress={() => openEditTier(i)} style={[styles.tierRow, { borderBottomColor: theme.border }]}>
                    <ThemedText type="small" style={[styles.tierCell, { flex: 1.5 }]}>
                      {t.minAmount.toLocaleString()} - {t.maxAmount > 0 ? t.maxAmount.toLocaleString() : "فأكثر"}
                    </ThemedText>
                    <ThemedText type="small" style={[styles.tierCell, { flex: 1, color: theme.primary, fontWeight: "600" }]}>
                      {t.commission} {t.commissionCurrency}
                    </ThemedText>
                    <Pressable onPress={() => deleteTier(i)}>
                      <Feather name="trash-2" size={16} color={theme.error} />
                    </Pressable>
                  </Pressable>
                ))}
              </View>
            )}
          </View>

          <Pressable
            onPress={handleSave}
            style={[styles.saveBtn, { backgroundColor: isSendingRequest ? theme.primary + "80" : theme.primary }]}
            disabled={isSendingRequest}
            testID="button-confirm-send-request"
          >
            {isSendingRequest ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                {sendPairOnSave && !pendingAcceptReq ? <Feather name="send" size={16} color="#fff" /> : null}
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
                  {pendingAcceptReq ? "تأكيد القبول وحفظ الوكيل"
                    : editingAgent ? "حفظ التعديلات"
                    : sendPairOnSave ? "إرسال طلب الربط وحفظ"
                    : "إضافة الوكيل"}
                </ThemedText>
              </View>
            )}
          </Pressable>
        </ScrollView>
      </Modal>

      {/* ── modal إدخال Peer ID يدوياً (بديل الكاميرا على الويب) ──────────── */}
      <Modal
        visible={webScanModal !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setWebScanModal(null)}
      >
        <Pressable style={styles.agentQrOverlay} onPress={() => setWebScanModal(null)}>
          <Pressable
            style={[styles.agentQrBox, { backgroundColor: theme.backgroundRoot, borderColor: theme.border }]}
            onPress={() => {}}
          >
            <View style={[styles.modalHeader, { marginBottom: Spacing.lg }]}>
              <ThemedText type="h3">أدخل معرّف الوكيل</ThemedText>
              <Pressable onPress={() => setWebScanModal(null)}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: Spacing.sm }}>
              الصق رمز QR أو Peer ID للمكتب الآخر
            </ThemedText>
            <TextInput
              style={[styles.peerIdInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border, fontFamily: "monospace", marginBottom: Spacing.lg, width: "100%" }]}
              placeholder="PEER-XXXXXXXX أو PEER_AGENT:PEER-XXXXXXXX:اسم المكتب"
              placeholderTextColor={theme.textSecondary}
              value={webScanInput}
              onChangeText={(t) => setWebScanInput(t.toUpperCase())}
              textAlign="right"
              autoCapitalize="characters"
              autoFocus
            />
            <Pressable
              onPress={handleWebScanConfirm}
              style={[styles.saveBtn, { backgroundColor: theme.primary }]}
            >
              <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>تأكيد</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── modal QR الوكيل ────────────────────────────────────────────────── */}
      <Modal
        visible={agentQrModal !== null}
        animationType="fade"
        transparent
        onRequestClose={() => setAgentQrModal(null)}
      >
        <Pressable
          style={styles.agentQrOverlay}
          onPress={() => setAgentQrModal(null)}
        >
          <Pressable
            style={[styles.agentQrBox, { backgroundColor: theme.backgroundRoot, borderColor: theme.border }]}
            onPress={() => {}}
          >
            {/* رأس */}
            <View style={[styles.modalHeader, { marginBottom: Spacing.lg }]}>
              <ThemedText type="h3">{agentQrModal?.name}</ThemedText>
              <Pressable onPress={() => setAgentQrModal(null)}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>

            {/* رمز QR */}
            {agentQrModal ? (
              <View style={[styles.qrInlineBox, { backgroundColor: "#fff", marginBottom: Spacing.lg }]}>
                <QRCode
                  value={`PEER_AGENT:${agentQrModal.peerId}:${agentQrModal.name}`}
                  size={200}
                  color="#000"
                  backgroundColor="#fff"
                />
              </View>
            ) : null}

            {/* Peer ID */}
            <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginBottom: 4 }}>
              Peer ID
            </ThemedText>
            <ThemedText
              type="body"
              style={{ color: theme.primary, fontFamily: "monospace", textAlign: "center", letterSpacing: 2, marginBottom: Spacing.lg, fontWeight: "700" }}
            >
              {agentQrModal?.peerId}
            </ThemedText>

            {/* أزرار نسخ ومشاركة */}
            <View style={styles.qrActions}>
              <Pressable
                onPress={() => { if (agentQrModal) handleCopyPeerId(agentQrModal.peerId); }}
                style={[styles.qrActionBtn, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "40", flex: 1 }]}
              >
                <Feather name={copied ? "check" : "copy"} size={15} color={copied ? "#22c55e" : theme.primary} />
                <ThemedText type="small" style={{ color: copied ? "#22c55e" : theme.primary }}>
                  {copied ? "تم النسخ" : "نسخ ID"}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={async () => {
                  if (!agentQrModal) return;
                  try {
                    await Share.share({
                      message: `معرف الوكيل ${agentQrModal.name} في شبكة الحوالات:\n${agentQrModal.peerId}\n\nرمز الربط: PEER_AGENT:${agentQrModal.peerId}:${agentQrModal.name}`,
                    });
                  } catch (_) {}
                }}
                style={[styles.qrActionBtn, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "40", flex: 1 }]}
              >
                <Feather name="share-2" size={15} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary }}>مشاركة</ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── modal شرائح العمولة ────────────────────────────────────────────── */}
      <Modal visible={showTiersModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowTiersModal(false)}>
        <View style={[styles.tierFormModal, { backgroundColor: theme.backgroundRoot }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg, paddingTop: insets.top + Spacing.md }]}>
            <ThemedText type="h3">{editTierIdx !== null ? "تعديل شريحة" : "إضافة شريحة عمولة"}</ThemedText>
            <Pressable onPress={() => setShowTiersModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: Spacing.lg }} keyboardShouldPersistTaps="handled">
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>الحد الأدنى للمبلغ</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="0" placeholderTextColor={theme.textSecondary}
              value={tierMin} onChangeText={(t) => setTierMin(formatAmountInput(t))}
              textAlign="right" keyboardType="decimal-pad"
            />
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>الحد الأقصى (0 = بلا حد)</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="0 = بلا حد أقصى" placeholderTextColor={theme.textSecondary}
              value={tierMax} onChangeText={(t) => setTierMax(formatAmountInput(t))}
              textAlign="right" keyboardType="decimal-pad"
            />
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>مبلغ العمولة *</ThemedText>
            <TextInput
              style={[styles.input, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              placeholder="مبلغ العمولة" placeholderTextColor={theme.textSecondary}
              value={tierComm} onChangeText={(t) => setTierComm(formatAmountInput(t))}
              textAlign="right" keyboardType="decimal-pad"
            />
            <ThemedText type="small" style={[styles.label, { color: theme.textSecondary }]}>عملة العمولة</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: Spacing.md }}>
              {["IQD", "USD", "EUR", "SAR", "AED", "TRY"].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setTierCurrency(c)}
                  style={[styles.currencyBtn, { backgroundColor: tierCurrency === c ? theme.primary : theme.backgroundSecondary, borderColor: tierCurrency === c ? theme.primary : theme.border }]}
                >
                  <ThemedText type="small" style={{ color: tierCurrency === c ? "#fff" : theme.text }}>{c}</ThemedText>
                </Pressable>
              ))}
            </ScrollView>
            <Pressable onPress={handleSaveTier} style={[styles.saveBtn, { backgroundColor: theme.primary }]}>
              <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>حفظ الشريحة</ThemedText>
            </Pressable>
          </ScrollView>
        </View>
      </Modal>

      {/* مودال تأكيد إلغاء الوكيل */}
      <Modal visible={cancelTarget !== null} transparent animationType="fade" onRequestClose={() => setCancelTarget(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: Spacing.xl }}>
          <View style={{ backgroundColor: theme.backgroundRoot, borderRadius: BorderRadius.xl, padding: Spacing.xl, width: "100%", maxWidth: 340 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#EF444415", alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: Spacing.md }}>
              <Feather name="slash" size={24} color="#EF4444" />
            </View>
            <ThemedText type="h3" style={{ textAlign: "center", marginBottom: Spacing.sm }}>إلغاء الوكيل</ThemedText>
            <ThemedText type="body" style={{ textAlign: "center", color: theme.textSecondary, marginBottom: Spacing.xl }}>
              سيُعلَّم الوكيل "{cancelTarget?.name}" كـ"ملغي" وستبقى جميع حوالاته السابقة. يمكنك إعادة تفعيله لاحقاً.
            </ThemedText>
            <View style={{ flexDirection: "row", gap: Spacing.md }}>
              <Pressable
                onPress={() => setCancelTarget(null)}
                style={{ flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: theme.border, alignItems: "center" }}
              >
                <ThemedText type="body">تراجع</ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmCancelAgent}
                style={{ flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, backgroundColor: "#EF4444", alignItems: "center" }}
              >
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>إلغاء الوكيل</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* مودال تأكيد الحذف */}
      <Modal visible={deleteTarget !== null} transparent animationType="fade" onRequestClose={() => setDeleteTarget(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: Spacing.xl }}>
          <View style={{ backgroundColor: theme.backgroundRoot, borderRadius: BorderRadius.xl, padding: Spacing.xl, width: "100%", maxWidth: 340 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: theme.error + "15", alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: Spacing.md }}>
              <Feather name="trash-2" size={24} color={theme.error} />
            </View>
            <ThemedText type="h3" style={{ textAlign: "center", marginBottom: Spacing.sm }}>حذف الوكيل</ThemedText>
            <ThemedText type="body" style={{ textAlign: "center", color: theme.textSecondary, marginBottom: Spacing.xl }}>
              هل تريد حذف "{deleteTarget?.name}"؟ لا يمكن التراجع عن هذه العملية.
            </ThemedText>
            <View style={{ flexDirection: "row", gap: Spacing.md }}>
              <Pressable
                onPress={() => setDeleteTarget(null)}
                style={{ flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: theme.border, alignItems: "center" }}
              >
                <ThemedText type="body">إلغاء</ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmDelete}
                style={{ flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, backgroundColor: theme.error, alignItems: "center" }}
              >
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>حذف</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  agentCard: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.lg, marginBottom: Spacing.md },
  agentHeader: { flexDirection: "row", alignItems: "center" },
  agentIcon: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", marginLeft: Spacing.md },
  agentQrBtn: { width: 36, height: 36, borderRadius: BorderRadius.md, borderWidth: 1, alignItems: "center", justifyContent: "center", marginLeft: Spacing.xs },
  agentActionBtn: { width: 34, height: 34, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center", marginLeft: Spacing.xs },
  deleteBtn: { padding: Spacing.sm },
  agentQrOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: Spacing.xl },
  agentQrBox: { width: "100%", maxWidth: 340, borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl },
  tiersPreview: { borderRadius: BorderRadius.md, padding: Spacing.sm, marginTop: Spacing.sm },
  emptyState: { flex: 1, alignItems: "center", justifyContent: "center", paddingVertical: Spacing["3xl"] },
  // بطاقة معرفي
  myIdCard: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center" },
  qrInlineBox: { borderRadius: BorderRadius.lg, padding: Spacing.md, alignItems: "center", justifyContent: "center", marginBottom: Spacing.md },
  qrActions: { flexDirection: "row", gap: Spacing.md, marginTop: Spacing.xs },
  qrActionBtn: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1 },
  // طلبات الربط
  sectionTitleRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.sm },
  // تبويبات
  tabBar: { flexDirection: "row", borderRadius: BorderRadius.lg, borderWidth: 1, padding: 3, gap: 3 },
  tabItem: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md },
  tabBadge: { minWidth: 18, height: 18, borderRadius: 9, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  // بطاقة طلب الربط
  requestCard: { flexDirection: "row", alignItems: "center", borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.sm, gap: Spacing.sm },
  requestIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  reqActionBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md },
  // قسم فارغ
  emptySection: { padding: Spacing.xl, borderRadius: BorderRadius.lg, alignItems: "center", marginBottom: Spacing.md },
  // أزرار
  addManualBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1 },
  // modal
  formModal: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.lg },
  infoBox: { flexDirection: "row", alignItems: "flex-start", gap: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.lg },
  label: { marginBottom: 4, marginTop: Spacing.sm },
  input: { borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, marginBottom: Spacing.xs, height: 44 },
  peerIdRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginBottom: Spacing.xs },
  peerIdInput: { flex: 1, borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 44 },
  scanQrBtn: { width: 44, height: 44, borderRadius: BorderRadius.lg, alignItems: "center", justifyContent: "center" },
  selectorBtn: { flexDirection: "row", alignItems: "center", borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, height: 44, marginBottom: 2 },
  dropdown: { borderWidth: 1, borderRadius: BorderRadius.lg, marginBottom: Spacing.sm, overflow: "hidden" },
  searchInput: { margin: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, height: 40, fontSize: 14 },
  dropdownItem: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  dropdownEmpty: { padding: Spacing.lg, alignItems: "center", gap: 4 },
  notesInput: { minHeight: 80, height: undefined },
  tiersSection: { marginTop: Spacing.lg },
  tiersHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.md },
  addTierBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md },
  noTiers: { padding: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center" },
  tiersTable: { borderRadius: BorderRadius.lg, borderWidth: 1, overflow: "hidden" },
  tiersTableHeader: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderBottomWidth: 1 },
  tierRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: Spacing.md, paddingVertical: Spacing.md, borderBottomWidth: 1 },
  tierCell: { textAlign: "right" },
  saveBtn: { padding: Spacing.lg, borderRadius: BorderRadius.lg, alignItems: "center", marginTop: Spacing.xl },
  tierFormModal: { flex: 1 },
  currencyBtn: { paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, marginRight: Spacing.sm },
  // QR Scanner
  scanOverlay: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  scanFrame: { width: 220, height: 220, position: "relative" },
  scanCorner: { position: "absolute", width: 32, height: 32, borderColor: "#00A877", borderWidth: 3 },
  scanCornerTL: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: 4 },
  scanCornerTR: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: 4 },
  scanCornerBL: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: 4 },
  scanCornerBR: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: 4 },
  scanCloseBtn: { position: "absolute", alignSelf: "center", flexDirection: "row", alignItems: "center", gap: Spacing.sm, backgroundColor: "rgba(0,0,0,0.6)", paddingHorizontal: Spacing.xl, paddingVertical: Spacing.md, borderRadius: BorderRadius.xl },
});
