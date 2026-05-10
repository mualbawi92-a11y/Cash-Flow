import React, { useState, useCallback, useMemo, useRef } from "react";
import { getApiUrl } from "@/lib/query-client";
import {
  View, StyleSheet, SectionList, Pressable, RefreshControl,
  ActivityIndicator, Modal, TextInput, Alert, ScrollView, Platform,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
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
import { DatePickerField } from "@/components/DatePickerField";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import {
  PeerTransfer, PendingOutgoingRecord, PENDING_OUTGOING_KEY,
  getIncomingTransfers, getOutgoingTransfers, sendNetworkTransfer,
  confirmDelivery, cancelNetworkTransfer,
  approveNetworkTransfer, rejectNetworkTransfer,
  getOrCreatePeerId, getAgents, saveAgent,
} from "@/lib/network";
import { Transaction, JournalLine, Account, formatCurrency, SYSTEM_ACCOUNTS } from "@/types/transaction";
import {
  getTransactions, getAccounts, getSystemAccount, getAccountById,
  generateId, saveTransaction, saveAccount,
  updateAccountCurrencyBalance, recalculateAllBalances, createCommissionFromTransaction,
} from "@/lib/storage";

const RECORDED_ARRIVALS_KEY = "@recorded_incoming_arrivals";

// ─── LookupBar كمكوّن منفصل لتجنّب إغلاق الكيبورد عند كل حرف ───────────────
interface LookupBarProps {
  onSearch: (text: string) => void;
  onScanQr: () => void;
}

function LookupBar({ onSearch, onScanQr }: LookupBarProps) {
  const [text, setText] = useState("");
  const { theme } = useTheme();

  const handleChange = (val: string) => setText(val.replace(/[^0-9]/g, ""));
  const handleSubmit = () => { if (text.trim()) onSearch(text.trim()); };

  return (
    <View style={[lbStyles.box, { backgroundColor: theme.backgroundSecondary, borderColor: theme.primary + "40" }]}>
      <View style={lbStyles.header}>
        <Feather name="search" size={14} color={theme.primary} />
        <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>بحث وتسليم برقم الحوالة</ThemedText>
      </View>
      <View style={lbStyles.row}>
        <TextInput
          style={[lbStyles.input, { color: theme.text, backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}
          placeholder="أدخل رقم الحوالة (8 أرقام)..."
          placeholderTextColor={theme.textSecondary}
          value={text}
          onChangeText={handleChange}
          keyboardType="numeric"
          maxLength={10}
          textAlign="right"
          returnKeyType="search"
          onSubmitEditing={handleSubmit}
          blurOnSubmit={false}
        />
        <Pressable
          onPress={handleSubmit}
          disabled={!text.trim()}
          style={[lbStyles.btn, { backgroundColor: text.trim() ? theme.primary : theme.border }]}
        >
          <Feather name="arrow-left" size={18} color="#fff" />
        </Pressable>
        <Pressable onPress={onScanQr} style={[lbStyles.btn, { backgroundColor: theme.warning }]}>
          <Feather name="camera" size={18} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const lbStyles = StyleSheet.create({
  box: { borderRadius: BorderRadius.lg, borderWidth: 1.5, padding: Spacing.md, marginBottom: Spacing.md, gap: Spacing.sm },
  header: { flexDirection: "row", alignItems: "center", gap: 6 },
  row: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  input: { flex: 1, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: 10, fontSize: 15 },
  btn: { width: 44, height: 44, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center" },
});

// ─── الشاشة الرئيسية ─────────────────────────────────────────────────────────
export default function IncomingNetworkTransfersScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  const { theme } = useTheme();
  const navigation = useNavigation<any>();

  const [deliveredTxns, setDeliveredTxns] = useState<Transaction[]>([]);
  const [outgoingTxns, setOutgoingTxns] = useState<Transaction[]>([]);
  const [rejectedOutgoing, setRejectedOutgoing] = useState<PeerTransfer[]>([]);
  const [pendingNetwork, setPendingNetwork] = useState<PeerTransfer[]>([]);
  const [awaitingApproval, setAwaitingApproval] = useState<PeerTransfer[]>([]);
  const [allOutgoing, setAllOutgoing] = useState<PeerTransfer[]>([]);
  const [approving, setApproving] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<PeerTransfer | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // فلاتر التاريخ والبحث للسجل
  const [dateFrom, setDateFrom] = useState<Date>(() => {
    const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d;
  });
  const [dateTo, setDateTo] = useState<Date>(new Date());

  // مودال التسليم
  const [selectedTransfer, setSelectedTransfer] = useState<PeerTransfer | null>(null);
  const [showDeliveryModal, setShowDeliveryModal] = useState(false);
  const [otp, setOtp] = useState("");
  const [delivering, setDelivering] = useState(false);

  // ماسح QR
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [cameraPermission, requestCameraPermission] = useCameraPermissions();
  const qrScanned = useRef(false);
  const [webOtpModal, setWebOtpModal] = useState(false);
  const [webOtpInput, setWebOtpInput] = useState("");

  // ─── تسجيل الوصول المحاسبي للحوالات الجديدة ──────────────────────────────
  const recordArrival = useCallback(async (transfer: PeerTransfer) => {
    try {
      console.log("[NETWORK] recordArrival start:", transfer.id, transfer.amount, transfer.currency);

      const [agents, pendingAccountRaw] = await Promise.all([
        getAgents(),
        getSystemAccount("pending_incoming"),
      ]);

      // إذا لم يكن حساب الانتظار موجوداً، أنشئه تلقائياً
      let pendingAccount = pendingAccountRaw;
      if (!pendingAccount) {
        const sysTemplate = SYSTEM_ACCOUNTS.find((s) => s.systemType === "pending_incoming");
        if (sysTemplate) {
          const newAcc: any = {
            ...sysTemplate,
            balances: {},
            createdAt: new Date().toISOString(),
          };
          await saveAccount(newAcc);
          pendingAccount = newAcc;
          console.log("[NETWORK] auto-created sys_pending_incoming");
        }
      }

      if (!pendingAccount) {
        console.error("[NETWORK] pendingAccount still null after creation attempt");
        return;
      }

      // إيجاد الوكيل المرسِل عبر peerId (مقارنة غير حساسة للحالة وبدون مسافات)
      const normFromPeerId = transfer.fromPeerId.trim().toUpperCase();
      let agent = agents.find((a) => a.peerId.trim().toUpperCase() === normFromPeerId);
      let agentAccount = agent?.accountId ? await getAccountById(agent.accountId) : null;

      // إذا الوكيل موجود لكن بدون حساب مربوط — أنشئ له حساباً تلقائياً
      if (agent && !agentAccount) {
        const newAgentAcc: any = {
          id: generateId(),
          name: agent.name || transfer.fromOfficeName,
          type: "supplier",
          currency: transfer.currency,
          currencies: [transfer.currency],
          balance: 0,
          balances: {},
          phone: agent.phone || "",
          createdAt: new Date().toISOString(),
        };
        await saveAccount(newAgentAcc);
        agentAccount = newAgentAcc;
        // اربط الحساب بالوكيل
        await saveAgent({ ...agent, accountId: newAgentAcc.id });
        console.log("[NETWORK] auto-created account for agent:", agent.name);
      }

      // إذا لا يوجد وكيل مطابق — أنشئ حساباً باسم المكتب المرسِل
      if (!agentAccount) {
        const newAgentAcc: any = {
          id: generateId(),
          name: transfer.fromOfficeName || `وكيل - ${transfer.fromPeerId}`,
          type: "supplier",
          currency: transfer.currency,
          currencies: [transfer.currency],
          balance: 0,
          balances: {},
          createdAt: new Date().toISOString(),
        };
        await saveAccount(newAgentAcc);
        agentAccount = newAgentAcc;
        console.log("[NETWORK] auto-created account for unknown sender:", transfer.fromOfficeName);
      }

      if (!agentAccount) {
        console.error("[NETWORK] agentAccount still null after all attempts");
        return;
      }
      console.log("[NETWORK] agentAccount:", agentAccount.name);

      // قيد: حساب الوكيل (مدين) ← حوالات واردة لم تسلَّم (دائن)
      const journalLines: any[] = [
        {
          accountId: agentAccount.id,
          accountName: agentAccount.name,
          debit: transfer.amount,
          credit: 0,
          currency: transfer.currency,
        },
        {
          accountId: pendingAccount.id,
          accountName: pendingAccount.name,
          debit: 0,
          credit: transfer.amount,
          currency: transfer.currency,
        },
      ];

      await saveTransaction({
        id: generateId(),
        type: "journal_entry",
        amount: transfer.amount,
        currency: transfer.currency,
        senderName: transfer.senderName,
        beneficiaryName: transfer.beneficiaryName,
        notes: `حوالة شبكة واردة من ${transfer.fromOfficeName} - المستفيد: ${transfer.beneficiaryName}`,
        status: "pending",
        journalLines,
        createdAt: new Date().toISOString(),
      });

      // تحديث الأرصدة
      await updateAccountCurrencyBalance(agentAccount.id, transfer.currency, transfer.amount);
      await updateAccountCurrencyBalance(pendingAccount.id, transfer.currency, transfer.amount);
      await recalculateAllBalances();
      console.log("[NETWORK] recordArrival done:", transfer.id);
    } catch (e) {
      console.error("[NETWORK] recordArrival error:", e);
    }
  }, []);

  // تسجيل حوالة صادرة (عند موافقة الطرف الآخر)
  // القيد: حوالات صادرة لم تُسلَّم (مدين) ← حساب الوكيل (دائن)
  const recordOutgoingApproval = useCallback(async (rec: PendingOutgoingRecord) => {
    try {
      // جلب بيانات الحوالة من السيرفر دائماً للحصول على رقم الحوالة وOTP الصحيحين
      let transferNumber = rec.transferNumber;
      let transferOtp = rec.otp;
      if (rec.transferId) {
        try {
          const url = new URL(`/api/network/transfers/${rec.transferId}`, getApiUrl());
          const resp = await fetch(url.toString());
          if (resp.ok) {
            const data = await resp.json();
            transferNumber = transferNumber || data.transferNumber;
            transferOtp = transferOtp || data.otp;
          }
        } catch {}
      }

      // جلب أو إنشاء حساب "حوالات صادرة لم تُسلَّم"
      let pendingOutAccount = await getSystemAccount("pending_outgoing");
      if (!pendingOutAccount) {
        const sysTemplate = SYSTEM_ACCOUNTS.find((s) => s.systemType === "pending_outgoing");
        if (sysTemplate) {
          const newAcc: Account = {
            id: sysTemplate.id,
            name: sysTemplate.name,
            type: "system",
            systemType: "pending_outgoing",
            currency: "IQD",
            balance: 0,
            balances: {},
            createdAt: new Date().toISOString(),
          };
          await saveAccount(newAcc);
          pendingOutAccount = newAcc;
        }
      }

      const txId = generateId();
      // المعاملة الظاهرة (للعرض والسجل)
      await saveTransaction({
        id: txId,
        type: "network_outgoing",
        amount: rec.amount,
        currency: rec.currency,
        senderName: rec.senderName,
        beneficiaryName: rec.beneficiaryName,
        accountId: pendingOutAccount?.id ?? rec.debitAccountId,
        accountName: pendingOutAccount?.name ?? rec.debitAccountName,
        toAccountId: rec.agentAccountId,
        toAccountName: rec.agentAccountName,
        receivingCity: rec.receivingCity,
        notes: (rec.notes ? rec.notes + " - " : "") + `حوالة شبكة إلى ${rec.agentName} (${rec.agentPeerId})`,
        transferId: rec.transferId,
        transferNumber: transferNumber,
        transferOtp: transferOtp,
        status: "completed",
        createdAt: new Date().toISOString(),
      });

      // تحديث الأرصدة: حوالات صادرة لم تسلم ينزل، حساب الوكيل يرتفع
      if (pendingOutAccount) {
        await updateAccountCurrencyBalance(pendingOutAccount.id, rec.currency, -rec.amount);
      }
      await updateAccountCurrencyBalance(rec.agentAccountId, rec.currency, rec.amount);

      if (rec.commissionType !== "none" && rec.commissionAmount > 0) {
        await createCommissionFromTransaction(
          txId,
          rec.commissionType === "earned" ? "earned" : "paid",
          rec.commissionAmount,
          rec.commissionCurrency,
          `عمولة حوالة شبكة (${rec.commissionType === "earned" ? "محصلة" : "علينا"}) - ${rec.senderName} → ${rec.agentName}`,
          rec.debitAccountId,
          rec.debitAccountName,
          new Date().toISOString()
        );
      }
      await recalculateAllBalances();
    } catch (e) {
      console.error("[NETWORK] recordOutgoingApproval error:", e);
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const myId = await getOrCreatePeerId();
      const [allTxns, networkIncoming, networkOutgoing] = await Promise.all([
        getTransactions(),
        getIncomingTransfers(myId),
        getOutgoingTransfers(myId),
      ]);

      // ── واردة: فصل awaiting_approval عن pending/otp_generated ───────────────
      const awaitingList = networkIncoming.filter((t) => t.status === "awaiting_approval");
      const pendingList = networkIncoming.filter(
        (t) => t.status === "pending" || t.status === "otp_generated"
      );

      // تسجيل الحوالات الواردة الجديدة (pending فقط — ليس awaiting_approval)
      const recordedRaw = await AsyncStorage.getItem(RECORDED_ARRIVALS_KEY);
      const recordedSet: Set<string> = new Set(recordedRaw ? JSON.parse(recordedRaw) : []);
      const newArrivals = pendingList.filter((t) => !recordedSet.has(t.id));
      if (newArrivals.length > 0) {
        for (const transfer of newArrivals) {
          await recordArrival(transfer);
          recordedSet.add(transfer.id);
        }
        await AsyncStorage.setItem(RECORDED_ARRIVALS_KEY, JSON.stringify([...recordedSet]));
      }

      // ── صادرة: تتبع الحوالات التي وافق عليها الطرف الآخر ───────────────────
      const pendingOutRaw = await AsyncStorage.getItem(PENDING_OUTGOING_KEY);
      const pendingOutList: PendingOutgoingRecord[] = pendingOutRaw ? JSON.parse(pendingOutRaw) : [];
      const remainingPending: PendingOutgoingRecord[] = [];
      let outgoingChanged = false;

      for (const rec of pendingOutList) {
        const serverTransfer = networkOutgoing.find((t) => t.id === rec.transferId);
        if (!serverTransfer || serverTransfer.status === "awaiting_approval") {
          // لا تزال بانتظار الموافقة — احتفظ بها
          remainingPending.push(rec);
        } else if (serverTransfer.status === "pending" || serverTransfer.status === "otp_generated" || serverTransfer.status === "delivered") {
          // تمت الموافقة — سجّل القيود
          await recordOutgoingApproval(rec);
          outgoingChanged = true;
        }
        // إذا كانت مرفوضة أو ملغاة — لا تُحتفظ بها في pending لكن تظهر كإشعار
      }

      // الحوالات الصادرة المرفوضة — لإشعار المرسِل
      const rejectedList = networkOutgoing.filter((t) => t.status === "rejected" || t.status === "cancelled");

      if (pendingOutList.length !== remainingPending.length) {
        await AsyncStorage.setItem(PENDING_OUTGOING_KEY, JSON.stringify(remainingPending));
      }

      const finalTxns = (outgoingChanged || newArrivals.length > 0) ? await getTransactions() : allTxns;
      setDeliveredTxns(finalTxns.filter((t) => t.type === "network_incoming"));
      setOutgoingTxns(finalTxns.filter((t) => t.type === "network_outgoing"));
      setRejectedOutgoing(rejectedList);
      setAwaitingApproval(awaitingList);
      setPendingNetwork(pendingList);
      setAllOutgoing(networkOutgoing);
    } catch (e) {
      console.error("Error loading network transfers:", e);
    } finally {
      setLoading(false);
    }
  }, [recordArrival, recordOutgoingApproval]);

  useFocusEffect(useCallback(() => { setLoading(true); load(); }, [load]));
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };

  // فلترة السجل بالتاريخ
  const applyDateFilter = useCallback((list: Transaction[]) => {
    const from = new Date(dateFrom); from.setHours(0, 0, 0, 0);
    const to = new Date(dateTo); to.setHours(23, 59, 59, 999);
    return list.filter((t) => {
      const d = new Date(t.createdAt);
      return d >= from && d <= to;
    });
  }, [dateFrom, dateTo]);

  const filteredDelivered = useMemo(() => applyDateFilter(deliveredTxns), [deliveredTxns, applyDateFilter]);
  const filteredOutgoing = useMemo(() => applyDateFilter(outgoingTxns), [outgoingTxns, applyDateFilter]);

  // ─── بحث QR ─────────────────────────────────────────────────────────────────
  const findAndOpenTransfer = useCallback((rawValue: string) => {
    const val = rawValue.replace("TRANSFER:", "").trim();
    if (!val) return;
    const found = pendingNetwork.find((t) => {
      // بحث أولاً بـ رقم الحوالة (أرقام فقط)
      if (t.transferNumber && t.transferNumber === val) return true;
      // احتياطي: البحث بـ UUID المختصر أو الكامل
      const shortId = t.id.replace(/-/g, "").substring(0, 8).toUpperCase();
      return shortId === val.toUpperCase() || t.id.toUpperCase() === val.toUpperCase();
    });
    if (found) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setSelectedTransfer(found);
      setOtp("");
      setShowDeliveryModal(true);
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      Alert.alert("لم يُعثر على الحوالة", "تحقق من رقم الحوالة أو تأكد أن الحوالة لم تُسلَّم بعد");
    }
  }, [pendingNetwork]);

  // ─── طباعة الوصل ─────────────────────────────────────────────────────────────
  const printReceipt = useCallback((transfer: PeerTransfer) => {
    const displayNumber = transfer.transferNumber
      ? transfer.transferNumber
      : transfer.id.replace(/[^0-9]/g, "");
    const otpText = transfer.otp ? transfer.otp : "—";
    const statusLabel: Record<string, string> = {
      awaiting_approval: "بانتظار الموافقة",
      pending: "بانتظار التسليم",
      otp_generated: "بانتظار التسليم",
      delivered: "مُسلَّمة",
      cancelled: "ملغاة",
      rejected: "مرفوضة",
    };
    Alert.alert(
      "وصل الحوالة",
      `رقم الحوالة:\n${displayNumber}\n\n` +
      `رمز التسليم (OTP):\n${otpText}\n\n` +
      `المستفيد: ${transfer.beneficiaryName}\n` +
      `المرسل: ${transfer.senderName}\n` +
      `المبلغ: ${formatCurrency(transfer.amount, transfer.currency)}\n` +
      `المكتب المستلم: ${transfer.fromOfficeName}\n` +
      `الحالة: ${statusLabel[transfer.status] || transfer.status}\n` +
      `التاريخ: ${new Date(transfer.createdAt).toLocaleDateString("ar-IQ")}`,
      [{ text: "حسناً" }]
    );
  }, []);

  const handleQrScanned = useCallback(({ data }: { data: string }) => {
    if (qrScanned.current) return;
    qrScanned.current = true;
    setShowQrScanner(false);
    setTimeout(() => {
      qrScanned.current = false;
      findAndOpenTransfer(data);
    }, 400);
  }, [findAndOpenTransfer]);

  const openQrScanner = useCallback(async () => {
    if (Platform.OS === "web") {
      setWebOtpInput("");
      setWebOtpModal(true);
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
    setShowQrScanner(true);
  }, [cameraPermission, requestCameraPermission]);

  // ─── OTP / تسليم ────────────────────────────────────────────────────────────
  const openDelivery = (transfer: PeerTransfer) => {
    setSelectedTransfer(transfer); setOtp(""); setShowDeliveryModal(true);
  };

  const handleConfirmDelivery = async () => {
    if (!selectedTransfer || !otp.trim()) { Alert.alert("خطأ", "أدخل رمز التسليم"); return; }
    try {
      setDelivering(true);
      const updated = await confirmDelivery(selectedTransfer.id, otp.trim());

      // ─── إيجاد/إنشاء حساب المعلّق (نفس منطق recordArrival) ───────────────
      let pendingAccount = await getSystemAccount("pending_incoming");
      if (!pendingAccount) {
        const sysTemplate = SYSTEM_ACCOUNTS.find((s) => s.systemType === "pending_incoming");
        if (sysTemplate) {
          const newAcc: Account = {
            id: sysTemplate.id,
            name: sysTemplate.name,
            type: "system",
            systemType: "pending_incoming",
            currency: "USD",
            balance: 0,
            balances: {},
            createdAt: new Date().toISOString(),
          };
          await saveAccount(newAcc);
          pendingAccount = newAcc;
        }
      }

      // ─── إيجاد/إنشاء حساب الوكيل المرسِل (نفس منطق recordArrival) ────────
      const normFromPeerId = updated.fromPeerId.trim().toUpperCase();
      const [agents, allAccounts] = await Promise.all([getAgents(), getAccounts()]);
      const agent = agents.find((a) => a.peerId.trim().toUpperCase() === normFromPeerId);
      let agentAccount = agent?.accountId ? await getAccountById(agent.accountId) : null;

      // الوكيل موجود لكن بدون حساب مربوط
      if (agent && !agentAccount) {
        const newAcc: Account = {
          id: generateId(),
          name: agent.name || updated.fromOfficeName,
          type: "supplier",
          currency: updated.currency,
          currencies: [updated.currency],
          balance: 0,
          balances: {},
          phone: agent.phone || "",
          createdAt: new Date().toISOString(),
        };
        await saveAccount(newAcc);
        agentAccount = newAcc;
        await saveAgent({ ...agent, accountId: newAcc.id });
      }

      // لا يوجد وكيل مطابق — البحث عن الحساب الذي أنشأه recordArrival بنفس الاسم
      if (!agentAccount) {
        const senderName = updated.fromOfficeName || `وكيل - ${updated.fromPeerId}`;
        agentAccount = allAccounts.find(
          (a) => a.name === senderName && (a.type === "supplier" || a.type === "client")
        ) || null;
      }

      // إذا لم يُعثر — أنشئ حساباً جديداً (نادر: حالة التسليم قبل تسجيل الوصول)
      if (!agentAccount) {
        const newAcc: Account = {
          id: generateId(),
          name: updated.fromOfficeName || `وكيل - ${updated.fromPeerId}`,
          type: "supplier",
          currency: updated.currency,
          currencies: [updated.currency],
          balance: 0,
          balances: {},
          createdAt: new Date().toISOString(),
        };
        await saveAccount(newAcc);
        agentAccount = newAcc;
      }

      // ─── قيد إغلاق الدورة: pending_incoming (مدين) ← حساب الوكيل (دائن) ──
      // يُحفَظ كـ journal_entry لأنه النوع الوحيد الذي يُطبَّق journalLines في
      // recalculateAllBalances، مما يضمن تعديل الأرصدة بشكل صحيح ودائم.
      if (pendingAccount && agentAccount) {
        const closingJournalLines: JournalLine[] = [
          {
            accountId: pendingAccount.id,
            accountName: pendingAccount.name,
            debit: updated.amount,
            credit: 0,
          },
          {
            accountId: agentAccount.id,
            accountName: agentAccount.name,
            debit: 0,
            credit: updated.amount,
          },
        ];
        await saveTransaction({
          id: generateId(),
          type: "journal_entry",
          amount: updated.amount,
          currency: updated.currency,
          notes: `إغلاق حوالة شبكة مُسلَّمة - ${updated.beneficiaryName} من ${updated.fromOfficeName}`,
          status: "completed",
          journalLines: closingJournalLines,
          createdAt: new Date().toISOString(),
        });
      }

      // معاملة network_incoming للعرض في قائمة المُسلَّمة فقط — بدون accountId/toAccountId
      // حتى لا يكون لها تأثير مزدوج على الأرصدة في recalculateAllBalances
      await saveTransaction({
        id: generateId(), type: "network_incoming",
        amount: updated.amount, currency: updated.currency,
        senderName: updated.senderName, beneficiaryName: updated.beneficiaryName,
        notes: `حوالة شبكة مُسلَّمة من ${updated.fromOfficeName} - رمز: ${updated.otp}`,
        status: "completed", createdAt: new Date().toISOString(),
      });

      await recalculateAllBalances();
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); } catch {}
      setShowDeliveryModal(false);
      load();
      Alert.alert("تم التسليم", `تم تسليم الحوالة لـ ${updated.beneficiaryName} بنجاح`);
    } catch (e: any) {
      Alert.alert("خطأ", e.message || "فشل تأكيد التسليم - تحقق من الرمز");
    } finally { setDelivering(false); }
  };

  // ─── موافقة/رفض حوالة واردة بانتظار الموافقة ────────────────────────────────
  const handleApproveTransfer = useCallback(async (transfer: PeerTransfer) => {
    setApproving(transfer.id);
    try {
      await approveNetworkTransfer(transfer.id);
      // الحوالة الآن في pending — سيتم تسجيلها في load() القادم
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      await load();
      Alert.alert("تمت الموافقة", `تم قبول حوالة ${formatCurrency(transfer.amount, transfer.currency)} من ${transfer.fromOfficeName}\nستُسجَّل في سجل الحوالات الواردة تلقائياً.`);
    } catch (e: any) {
      Alert.alert("خطأ", e.message || "فشل الموافقة");
    } finally { setApproving(null); }
  }, [load]);

  const handleRejectTransfer = useCallback((transfer: PeerTransfer) => {
    setRejectTarget(transfer);
  }, []);

  const confirmRejectTransfer = useCallback(async () => {
    if (!rejectTarget) return;
    const t = rejectTarget;
    setRejectTarget(null);
    try {
      await rejectNetworkTransfer(t.id);
      try { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error); } catch {}
      setAwaitingApproval((prev) => prev.filter((x) => x.id !== t.id));
    } catch (e: any) {
      Alert.alert("خطأ", e.message || "فشل الرفض");
    }
  }, [rejectTarget]);

  const handleCancelNetwork = (transfer: PeerTransfer) => {
    Alert.alert("إلغاء", "هل تريد إلغاء هذه الحوالة؟", [
      { text: "لا", style: "cancel" },
      { text: "إلغاء الحوالة", style: "destructive", onPress: async () => {
        try { await cancelNetworkTransfer(transfer.id); load(); }
        catch (e: any) { Alert.alert("خطأ", e.message || "فشل الإلغاء"); }
      }},
    ]);
  };

  // ─── بطاقة منتظرة ───────────────────────────────────────────────────────────
  const renderPendingCard = (item: PeerTransfer) => (
    <View key={item.id} style={[styles.pendingCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.primary + "50" }]}>
      <View style={styles.pendingHeader}>
        <View style={[styles.pendingBadge, { backgroundColor: theme.primary + "20" }]}>
          <Feather name="wifi" size={12} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700" }}>جاهزة للتسليم</ThemedText>
        </View>
        <View style={{ alignItems: "flex-end", gap: 2 }}>
          {item.transferNumber ? (
            <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700", letterSpacing: 1 }}>
              #{item.transferNumber}
            </ThemedText>
          ) : null}
          <ThemedText type="small" style={{ color: theme.textSecondary }}>
            {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
          </ThemedText>
        </View>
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
          من: {item.fromOfficeName}{item.receivingCity ? ` · ${item.receivingCity}` : ""}
        </ThemedText>
        {/* رمز OTP — يظهر للوكيل ليرسله للمكتب المرسِل */}
        {item.otp ? (
          <View style={[styles.otpDisplayRow, { backgroundColor: theme.warning + "18", borderColor: theme.warning + "40" }]}>
            <Feather name="key" size={13} color={theme.warning} />
            <ThemedText type="small" style={{ color: theme.textSecondary, flex: 1 }}>رمز التسليم (OTP):</ThemedText>
            <ThemedText type="small" style={{ color: theme.warning, fontWeight: "700", letterSpacing: 4, fontSize: 16 }}>
              {item.otp}
            </ThemedText>
          </View>
        ) : null}
      </View>
      <View style={styles.pendingActions}>
        <Pressable onPress={() => openDelivery(item)} style={[styles.actionBtn, { backgroundColor: theme.primary, flex: 2 }]}>
          <Feather name="check-circle" size={15} color="#fff" />
          <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>تسليم الحوالة</ThemedText>
        </Pressable>
        <Pressable onPress={() => handleCancelNetwork(item)} style={[styles.actionBtn, { backgroundColor: theme.error + "15", flex: 1 }]}>
          <Feather name="x" size={15} color={theme.error} />
          <ThemedText type="small" style={{ color: theme.error }}>إلغاء</ThemedText>
        </Pressable>
      </View>
    </View>
  );

  // ─── بناء السكشنز ────────────────────────────────────────────────────────────
  const sections = useMemo(() => {
    const result: { title: string; icon: string; color: string; data: any[] }[] = [];

    // بحث وتسليم — دائماً أول سكشن (placeholder لعرض LookupBar + الانتظار)
    result.push({ title: "__lookup__", icon: "", color: "", data: [] });

    // إشعار حوالات مرفوضة — يُعرض في الـ SectionHeader (data فارغة لتجنب renderItem)
    if (rejectedOutgoing.length > 0) {
      result.push({ title: "__rejected__", icon: "x-circle", color: "#E53935", data: [] });
    }

    if (filteredDelivered.length > 0) {
      result.push({ title: "مُسلَّمة", icon: "check-circle", color: "#00A877", data: filteredDelivered });
    }
    // قسم "صادرة" محذوف — شاشة التسليم تعرض الواردة فقط
    return result;
  }, [filteredDelivered, rejectedOutgoing]);

  if (loading) {
    return (
      <GradientBackground>
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      </GradientBackground>
    );
  }

  const isEmpty = awaitingApproval.length === 0 && pendingNetwork.length === 0 && deliveredTxns.length === 0 && rejectedOutgoing.length === 0 && allOutgoing.length === 0;

  return (
    <GradientBackground>
      <SectionList
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: tabBarHeight + Spacing["3xl"],
          paddingHorizontal: Spacing.lg,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        sections={sections}
        keyExtractor={(item, index) => (item?.id || String(index))}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => {
          if (section.title === "__lookup__") {
            return (
              <View>
                {/* إحصائية */}
                <View style={{ marginBottom: Spacing.md }}>
                  <StatCard
                    icon="inbox"
                    label="إجمالي الوارد المسلَّم"
                    value={formatCurrency(
                      filteredDelivered.reduce((s, t) => s + t.amount, 0),
                      "USD"
                    )}
                    color={theme.primary}
                  />
                </View>

                {/* فلتر التاريخ */}
                <View style={[styles.dateRow, { marginBottom: Spacing.md }]}>
                  <DatePickerField value={dateFrom} onChange={setDateFrom} label="من تاريخ" containerStyle={{ flex: 1 }} />
                  <DatePickerField value={dateTo} onChange={setDateTo} label="إلى تاريخ" containerStyle={{ flex: 1 }} />
                </View>

                {/* بحث بالرقم / QR — مكوّن منفصل */}
                <LookupBar onSearch={findAndOpenTransfer} onScanQr={openQrScanner} />

                {/* ── حوالات بانتظار موافقتي (الطرف الثاني) ── */}
                {awaitingApproval.length > 0 ? (
                  <View style={{ marginBottom: Spacing.md }}>
                    <View style={[styles.sectionLabel, { backgroundColor: "#F59E0B20", marginBottom: Spacing.sm }]}>
                      <Feather name="clock" size={13} color="#F59E0B" />
                      <ThemedText type="small" style={{ color: "#F59E0B", fontWeight: "700", flex: 1 }}>
                        تحتاج موافقتي ({awaitingApproval.length})
                      </ThemedText>
                    </View>
                    {awaitingApproval.map((item) => (
                      <View key={item.id} style={[styles.pendingCard, { backgroundColor: "#FEF3C7", borderColor: "#F59E0B50" }]}>
                        <View style={styles.pendingHeader}>
                          <View style={[styles.pendingBadge, { backgroundColor: "#F59E0B20" }]}>
                            <Feather name="alert-circle" size={12} color="#F59E0B" />
                            <ThemedText type="small" style={{ color: "#F59E0B", fontWeight: "700" }}>طلب حوالة وارد</ThemedText>
                          </View>
                          <ThemedText type="small" style={{ color: "#92400E" }}>
                            {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
                          </ThemedText>
                        </View>
                        <View style={styles.pendingBody}>
                          <ThemedText type="small" style={{ color: "#92400E" }}>
                            من: {item.fromOfficeName}
                          </ThemedText>
                          <View style={styles.nameRow}>
                            <View style={styles.nameBlock}>
                              <ThemedText type="small" style={{ color: "#92400E" }}>المرسل</ThemedText>
                              <ThemedText type="h4" numberOfLines={1} style={{ color: "#78350F" }}>{item.senderName}</ThemedText>
                            </View>
                            <Feather name="arrow-left" size={16} color="#F59E0B" />
                            <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
                              <ThemedText type="small" style={{ color: "#92400E" }}>المستفيد</ThemedText>
                              <ThemedText type="h4" numberOfLines={1} style={{ color: "#78350F" }}>{item.beneficiaryName}</ThemedText>
                            </View>
                          </View>
                          <View style={[styles.amountRow, { backgroundColor: "#F59E0B20" }]}>
                            <ThemedText type="h3" style={{ color: "#92400E" }}>
                              {formatCurrency(item.amount, item.currency)}
                            </ThemedText>
                          </View>
                          {item.receivingCity ? (
                            <ThemedText type="small" style={{ color: "#92400E" }}>المدينة: {item.receivingCity}</ThemedText>
                          ) : null}
                          {/* OTP للحوالة الواردة — يظهر للوكيل حتى يرسله */}
                          {item.otp ? (
                            <View style={[styles.otpDisplayRow, { backgroundColor: "#FEF3C710", borderColor: "#F59E0B40", marginTop: Spacing.xs }]}>
                              <Feather name="key" size={12} color="#B45309" />
                              <ThemedText type="small" style={{ color: "#92400E", flex: 1 }}>رمز التسليم:</ThemedText>
                              <ThemedText style={{ color: "#B45309", fontWeight: "700", letterSpacing: 4, fontSize: 15 }}>{item.otp}</ThemedText>
                            </View>
                          ) : null}
                        </View>
                        <View style={styles.pendingActions}>
                          <Pressable
                            onPress={() => handleApproveTransfer(item)}
                            disabled={approving === item.id}
                            style={[styles.actionBtn, { backgroundColor: "#10B981", flex: 2 }]}
                          >
                            {approving === item.id ? (
                              <ActivityIndicator size="small" color="#fff" />
                            ) : (
                              <Feather name="check" size={15} color="#fff" />
                            )}
                            <ThemedText type="small" style={{ color: "#fff", fontWeight: "700" }}>
                              {approving === item.id ? "جاري القبول..." : "قبول الحوالة"}
                            </ThemedText>
                          </Pressable>
                          <Pressable
                            onPress={() => handleRejectTransfer(item)}
                            disabled={!!approving}
                            style={[styles.actionBtn, { backgroundColor: "#EF444415", flex: 1 }]}
                          >
                            <Feather name="x" size={15} color="#EF4444" />
                            <ThemedText type="small" style={{ color: "#EF4444" }}>رفض</ThemedText>
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                {/* حوالات منتظرة التسليم */}
                <View style={{ marginBottom: Spacing.sm }}>
                  <View style={[styles.sectionLabel, { backgroundColor: theme.primary + "15", marginBottom: Spacing.sm }]}>
                    <Feather name="wifi" size={13} color={theme.primary} />
                    <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700", flex: 1 }}>
                      منتظرة التسليم {pendingNetwork.length > 0 ? `(${pendingNetwork.length})` : ""}
                    </ThemedText>
                  </View>
                  {pendingNetwork.map(renderPendingCard)}
                </View>

                {/* ── حوالاتي الصادرة (مع زر طباعة الوصل) ── */}
                {allOutgoing.length > 0 ? (
                  <View style={{ marginBottom: Spacing.md }}>
                    <View style={[styles.sectionLabel, { backgroundColor: "#6366F120", marginBottom: Spacing.sm }]}>
                      <Feather name="send" size={13} color="#6366F1" />
                      <ThemedText type="small" style={{ color: "#6366F1", fontWeight: "700", flex: 1 }}>
                        حوالاتي الصادرة ({allOutgoing.length})
                      </ThemedText>
                    </View>
                    {allOutgoing.map((item) => {
                      const displayNum = item.transferNumber ? item.transferNumber : item.id.replace(/[^0-9]/g, "");
                      const statusColors: Record<string, string> = {
                        awaiting_approval: "#F59E0B",
                        pending: "#6366F1",
                        otp_generated: "#6366F1",
                        delivered: "#10B981",
                        cancelled: "#6B7280",
                        rejected: "#EF4444",
                      };
                      const statusLabels: Record<string, string> = {
                        awaiting_approval: "بانتظار الموافقة",
                        pending: "بانتظار التسليم",
                        otp_generated: "بانتظار التسليم",
                        delivered: "مُسلَّمة",
                        cancelled: "ملغاة",
                        rejected: "مرفوضة",
                      };
                      const sc = statusColors[item.status] || theme.textSecondary;
                      return (
                        <View key={item.id} style={[styles.pendingCard, { backgroundColor: theme.backgroundDefault, borderColor: sc + "40" }]}>
                          <View style={styles.pendingHeader}>
                            <View style={[styles.pendingBadge, { backgroundColor: sc + "20" }]}>
                              <Feather name="send" size={12} color={sc} />
                              <ThemedText type="small" style={{ color: sc, fontWeight: "700" }}>{statusLabels[item.status] || item.status}</ThemedText>
                            </View>
                            <View style={{ alignItems: "flex-end", gap: 2 }}>
                              <ThemedText type="small" style={{ color: sc, fontWeight: "700", letterSpacing: 1 }}>#{displayNum}</ThemedText>
                              <ThemedText type="small" style={{ color: theme.textSecondary }}>
                                {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
                              </ThemedText>
                            </View>
                          </View>
                          <View style={styles.pendingBody}>
                            <View style={styles.nameRow}>
                              <View style={styles.nameBlock}>
                                <ThemedText type="small" style={{ color: theme.textSecondary }}>المرسل</ThemedText>
                                <ThemedText type="h4" numberOfLines={1}>{item.senderName}</ThemedText>
                              </View>
                              <Feather name="arrow-left" size={16} color={sc} />
                              <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
                                <ThemedText type="small" style={{ color: theme.textSecondary }}>المستفيد</ThemedText>
                                <ThemedText type="h4" numberOfLines={1}>{item.beneficiaryName}</ThemedText>
                              </View>
                            </View>
                            <View style={[styles.amountRow, { backgroundColor: sc + "12" }]}>
                              <ThemedText type="h3" style={{ color: sc }}>{formatCurrency(item.amount, item.currency)}</ThemedText>
                            </View>
                            <ThemedText type="small" style={{ color: theme.textSecondary }}>إلى: {item.fromOfficeName}</ThemedText>
                            {/* OTP للصادرة */}
                            {item.otp ? (
                              <View style={[styles.otpDisplayRow, { backgroundColor: "#6366F115", borderColor: "#6366F140", marginTop: Spacing.xs }]}>
                                <Feather name="key" size={12} color="#6366F1" />
                                <ThemedText type="small" style={{ color: theme.textSecondary, flex: 1 }}>رمز التسليم:</ThemedText>
                                <ThemedText style={{ color: "#6366F1", fontWeight: "700", letterSpacing: 4, fontSize: 15 }}>{item.otp}</ThemedText>
                              </View>
                            ) : null}
                          </View>
                          <View style={[styles.pendingActions]}>
                            <Pressable
                              onPress={() => printReceipt(item)}
                              style={[styles.actionBtn, { backgroundColor: "#6366F115", flex: 1, borderWidth: 1, borderColor: "#6366F140" }]}
                            >
                              <Feather name="printer" size={14} color="#6366F1" />
                              <ThemedText type="small" style={{ color: "#6366F1", fontWeight: "700" }}>طباعة الوصل</ThemedText>
                            </Pressable>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {isEmpty ? (
                  <View style={styles.empty}>
                    <Feather name="inbox" size={44} color={theme.textSecondary} />
                    <ThemedText type="body" style={{ color: theme.textSecondary, marginTop: Spacing.md, textAlign: "center" }}>
                      لا توجد حوالات شبكة حتى الآن
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            );
          }
          if (section.title === "__rejected__") {
            return (
              <View style={{ marginBottom: Spacing.md }}>
                <View style={[styles.sectionLabel, { backgroundColor: "#E5393520", marginBottom: Spacing.sm }]}>
                  <Feather name="x-circle" size={13} color="#E53935" />
                  <ThemedText type="small" style={{ color: "#E53935", fontWeight: "700", flex: 1 }}>
                    حوالات مرفوضة — يرجى المراجعة ({rejectedOutgoing.length})
                  </ThemedText>
                </View>
                {rejectedOutgoing.map((item) => (
                  <View key={item.id} style={[styles.pendingCard, { backgroundColor: "#FFEBEE", borderColor: "#E5393550" }]}>
                    <View style={styles.pendingHeader}>
                      <View style={[styles.pendingBadge, { backgroundColor: "#E5393520" }]}>
                        <Feather name="x-circle" size={12} color="#E53935" />
                        <ThemedText type="small" style={{ color: "#E53935", fontWeight: "700" }}>
                          {item.status === "cancelled" ? "ملغاة" : "مرفوضة"}
                        </ThemedText>
                      </View>
                      <ThemedText type="small" style={{ color: "#B71C1C" }}>
                        {new Date(item.createdAt).toLocaleDateString("ar-IQ")}
                      </ThemedText>
                    </View>
                    <View style={styles.pendingBody}>
                      <ThemedText type="small" style={{ color: "#B71C1C" }}>معرف الوجهة: {item.toPeerId}</ThemedText>
                      <View style={styles.nameRow}>
                        <View style={styles.nameBlock}>
                          <ThemedText type="small" style={{ color: "#B71C1C" }}>المرسل</ThemedText>
                          <ThemedText type="h4" numberOfLines={1} style={{ color: "#7F0000" }}>{item.senderName}</ThemedText>
                        </View>
                        <Feather name="arrow-left" size={16} color="#E53935" />
                        <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
                          <ThemedText type="small" style={{ color: "#B71C1C" }}>المستفيد</ThemedText>
                          <ThemedText type="h4" numberOfLines={1} style={{ color: "#7F0000" }}>{item.beneficiaryName}</ThemedText>
                        </View>
                      </View>
                      <View style={[styles.amountRow, { backgroundColor: "#E5393520" }]}>
                        <ThemedText type="h3" style={{ color: "#B71C1C" }}>
                          {formatCurrency(item.amount, item.currency)}
                        </ThemedText>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            );
          }

          return (
            <View style={[styles.sectionLabel, { backgroundColor: theme.backgroundSecondary, marginBottom: Spacing.sm, marginTop: Spacing.sm }]}>
              <Feather name={section.icon as any} size={13} color={section.color} />
              <ThemedText type="small" style={{ color: section.color, fontWeight: "700" }}>
                {section.title} ({section.data.length})
              </ThemedText>
            </View>
          );
        }}
        renderItem={({ item }) => {
          const tx = item as Transaction;
          const isDelivered = tx.status === "completed";
          const cardColor = isDelivered ? "#00A877" : theme.primary;
          return (
            <Pressable
              onPress={() => navigation.navigate("TransactionDetails", { transaction: tx })}
              style={[styles.pendingCard, { backgroundColor: theme.backgroundDefault, borderColor: cardColor + "40" }]}
            >
              {/* رأس الكارد */}
              <View style={styles.pendingHeader}>
                <View style={[styles.pendingBadge, { backgroundColor: cardColor + "20" }]}>
                  <Feather name={isDelivered ? "check-circle" : "wifi"} size={12} color={cardColor} />
                  <ThemedText type="small" style={{ color: cardColor, fontWeight: "700" }}>
                    {isDelivered ? "مسلمة" : "جاهزة للتسليم"}
                  </ThemedText>
                </View>
                <View style={{ alignItems: "flex-end", gap: 2 }}>
                  {tx.transferNumber ? (
                    <ThemedText type="small" style={{ color: cardColor, fontWeight: "700", letterSpacing: 1 }}>
                      #{tx.transferNumber}
                    </ThemedText>
                  ) : null}
                  <ThemedText type="small" style={{ color: theme.textSecondary }}>
                    {new Date(tx.createdAt).toLocaleDateString("ar-IQ")}
                  </ThemedText>
                </View>
              </View>

              {/* جسم الكارد */}
              <View style={styles.pendingBody}>
                <View style={styles.nameRow}>
                  <View style={styles.nameBlock}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>المرسل</ThemedText>
                    <ThemedText type="h4" numberOfLines={1}>{tx.senderName || "—"}</ThemedText>
                  </View>
                  <Feather name="arrow-left" size={16} color={cardColor} />
                  <View style={[styles.nameBlock, { alignItems: "flex-end" }]}>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>المستفيد</ThemedText>
                    <ThemedText type="h4" numberOfLines={1}>{tx.beneficiaryName || "—"}</ThemedText>
                  </View>
                </View>
                <View style={[styles.amountRow, { backgroundColor: cardColor + "12" }]}>
                  <ThemedText type="h3" style={{ color: cardColor }}>
                    {formatCurrency(tx.amount, tx.currency)}
                  </ThemedText>
                </View>
                {tx.receivingCity ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                    <Feather name="map-pin" size={12} color={theme.textSecondary} />
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{tx.receivingCity}</ThemedText>
                  </View>
                ) : null}
              </View>
            </Pressable>
          );
        }}
      />

      {/* مودال ماسح QR */}
      <Modal visible={showQrScanner} animationType="slide" onRequestClose={() => setShowQrScanner(false)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={handleQrScanned}
          />
          <View style={styles.qrOverlayContainer}>
            <View style={[styles.qrFrame, { borderColor: theme.primary }]}>
              <View style={[styles.qrCorner, styles.qrCornerTL, { borderColor: theme.primary }]} />
              <View style={[styles.qrCorner, styles.qrCornerTR, { borderColor: theme.primary }]} />
              <View style={[styles.qrCorner, styles.qrCornerBL, { borderColor: theme.primary }]} />
              <View style={[styles.qrCorner, styles.qrCornerBR, { borderColor: theme.primary }]} />
            </View>
            <ThemedText type="body" style={{ color: "#fff", textAlign: "center", marginTop: 28, textShadowColor: "#000", textShadowRadius: 6 }}>
              وجّه الكاميرا نحو رمز QR الموجود على الإيصال
            </ThemedText>
            <Pressable
              onPress={() => setShowQrScanner(false)}
              style={[styles.qrCloseBtn, { marginTop: 28, paddingBottom: insets.bottom + 16 }]}
            >
              <Feather name="x" size={20} color="#fff" />
              <ThemedText type="body" style={{ color: "#fff" }}>إغلاق</ThemedText>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* مودال إدخال رمز الحوالة يدوياً على الويب */}
      <Modal
        visible={webOtpModal}
        animationType="fade"
        transparent
        onRequestClose={() => setWebOtpModal(false)}
      >
        <Pressable
          style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 }}
          onPress={() => setWebOtpModal(false)}
        >
          <Pressable
            style={[styles.deliveryModal, { backgroundColor: theme.backgroundRoot, borderRadius: 20, padding: 24, maxWidth: 340, width: "100%", flex: 0 }]}
            onPress={() => {}}
          >
            <View style={[styles.modalHeader, { marginBottom: 16 }]}>
              <ThemedText type="h3">أدخل رمز الحوالة</ThemedText>
              <Pressable onPress={() => setWebOtpModal(false)}>
                <Feather name="x" size={22} color={theme.text} />
              </Pressable>
            </View>
            <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 12 }}>
              أدخل رقم الحوالة أو OTP الموجود على إيصال الإرسال
            </ThemedText>
            <TextInput
              style={[styles.otpInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.border, marginBottom: 16 }]}
              placeholder="رقم الحوالة أو OTP"
              placeholderTextColor={theme.textSecondary}
              value={webOtpInput}
              onChangeText={setWebOtpInput}
              textAlign="right"
              autoFocus
            />
            <Pressable
              onPress={() => {
                const val = webOtpInput.trim();
                setWebOtpModal(false);
                if (val) findAndOpenTransfer(val);
              }}
              style={{ backgroundColor: theme.primary, borderRadius: 12, padding: 14, alignItems: "center" }}
            >
              <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>بحث عن الحوالة</ThemedText>
            </Pressable>
          </Pressable>
        </Pressable>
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
              {/* معلومات الحوالة */}
              <View style={[styles.deliveryInfo, { backgroundColor: theme.backgroundSecondary }]}>
                {selectedTransfer.transferNumber ? (
                  <View style={{ flexDirection: "row", justifyContent: "center", marginBottom: Spacing.sm }}>
                    <View style={[styles.pendingBadge, { backgroundColor: theme.primary + "20" }]}>
                      <Feather name="hash" size={12} color={theme.primary} />
                      <ThemedText type="small" style={{ color: theme.primary, fontWeight: "700", letterSpacing: 2 }}>
                        {selectedTransfer.transferNumber}
                      </ThemedText>
                    </View>
                  </View>
                ) : null}
                <ThemedText type="h4" style={{ textAlign: "center", marginBottom: 4 }}>
                  {selectedTransfer.beneficiaryName}
                </ThemedText>
                <ThemedText type="h2" style={{ color: theme.primary, textAlign: "center", marginBottom: 4 }}>
                  {formatCurrency(selectedTransfer.amount, selectedTransfer.currency)}
                </ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  من {selectedTransfer.fromOfficeName}
                </ThemedText>
                {selectedTransfer.senderName ? (
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                    المرسل: {selectedTransfer.senderName}
                  </ThemedText>
                ) : null}
                {selectedTransfer.notes ? (
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center", marginTop: 4 }}>
                    {selectedTransfer.notes}
                  </ThemedText>
                ) : null}
              </View>

              {/* عرض OTP للوكيل */}
              {selectedTransfer.otp ? (
                <View style={[styles.otpBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning + "50" }]}>
                  <Feather name="key" size={20} color={theme.warning} style={{ marginBottom: 6 }} />
                  <ThemedText type="small" style={{ color: theme.warning, fontWeight: "700", textAlign: "center", marginBottom: 6 }}>
                    رمز التسليم (OTP)
                  </ThemedText>
                  <ThemedText style={{ color: theme.warning, fontWeight: "700", fontSize: 28, letterSpacing: 8, textAlign: "center", marginBottom: 6 }}>
                    {selectedTransfer.otp}
                  </ThemedText>
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                    أرسل هذا الرمز للمكتب المرسِل ليوصله للمستفيد — المستفيد يعطيك إياه عند الاستلام
                  </ThemedText>
                </View>
              ) : (
                <View style={[styles.otpBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning + "50" }]}>
                  <Feather name="shield" size={22} color={theme.warning} style={{ marginBottom: 6 }} />
                  <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "center" }}>
                    اطلب من المستفيد رمز التسليم الذي تلقّاه من المرسل
                  </ThemedText>
                </View>
              )}

              <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 6, textAlign: "right" }}>
                أدخل الرمز الذي أحضره المستفيد (6 أرقام)
              </ThemedText>
              <TextInput
                style={[styles.otpInput, { color: theme.text, backgroundColor: theme.backgroundSecondary, borderColor: theme.primary }]}
                placeholder="• • • • • •"
                placeholderTextColor={theme.textSecondary}
                value={otp}
                onChangeText={setOtp}
                keyboardType="numeric"
                maxLength={6}
                textAlign="center"
                autoFocus
              />

              <Pressable
                onPress={handleConfirmDelivery}
                disabled={delivering || otp.trim().length < 6}
                style={[styles.confirmBtn, { backgroundColor: delivering || otp.trim().length < 6 ? theme.textSecondary : theme.success }]}
              >
                <Feather name="check-circle" size={20} color="#fff" />
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
                  {delivering ? "جاري التأكيد..." : "تأكيد التسليم"}
                </ThemedText>
              </Pressable>
            </ScrollView>
          ) : null}
        </View>
      </Modal>
      {/* مودال تأكيد رفض الحوالة */}
      <Modal visible={rejectTarget !== null} transparent animationType="fade" onRequestClose={() => setRejectTarget(null)}>
        <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.5)", alignItems: "center", justifyContent: "center", padding: 24 }}>
          <View style={{ backgroundColor: theme.backgroundRoot, borderRadius: 20, padding: 24, width: "100%", maxWidth: 340 }}>
            <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: "#EF444415", alignItems: "center", justifyContent: "center", alignSelf: "center", marginBottom: 16 }}>
              <Feather name="x-circle" size={26} color="#EF4444" />
            </View>
            <ThemedText type="h3" style={{ textAlign: "center", marginBottom: 8 }}>رفض الحوالة</ThemedText>
            <ThemedText type="body" style={{ textAlign: "center", color: theme.textSecondary, marginBottom: 24 }}>
              {rejectTarget ? `هل تريد رفض حوالة ${formatCurrency(rejectTarget.amount, rejectTarget.currency)} من ${rejectTarget.fromOfficeName}؟` : ""}
            </ThemedText>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <Pressable
                onPress={() => setRejectTarget(null)}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.border, alignItems: "center" }}
              >
                <ThemedText type="body">لا</ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmRejectTransfer}
                style={{ flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: "#EF4444", alignItems: "center" }}
              >
                <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>رفض</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  dateRow: { flexDirection: "row", gap: Spacing.sm },
  sectionLabel: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: Spacing.md, paddingVertical: 6, borderRadius: BorderRadius.md },
  empty: { alignItems: "center", justifyContent: "center", paddingVertical: Spacing["3xl"] },
  pendingCard: { borderRadius: BorderRadius.lg, borderWidth: 1.5, padding: Spacing.md, marginBottom: Spacing.md },
  pendingHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.sm },
  pendingBadge: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 3, borderRadius: BorderRadius.sm },
  pendingBody: { gap: Spacing.sm, marginBottom: Spacing.sm },
  nameRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  nameBlock: { flex: 1 },
  amountRow: { borderRadius: BorderRadius.md, padding: Spacing.sm, alignItems: "center" },
  pendingActions: { flexDirection: "row", gap: Spacing.sm },
  actionBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, padding: Spacing.md, borderRadius: BorderRadius.lg },
  // QR scanner
  qrOverlayContainer: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  qrFrame: { width: 240, height: 240, borderRadius: 4 },
  qrCorner: { position: "absolute", width: 28, height: 28 },
  qrCornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 8 },
  qrCornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 8 },
  qrCornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 8 },
  qrCornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 8 },
  qrCloseBtn: { flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: "rgba(0,0,0,0.5)", paddingVertical: 12, paddingHorizontal: 28, borderRadius: 30 },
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
  testBtn: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: BorderRadius.sm, borderWidth: 1 },
  otpDisplayRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm },
});
