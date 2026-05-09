import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, FlatList, Modal, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { ThemedText } from "@/components/ThemedText";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Agent, AgentPairRequest, getAgents, getOrCreatePeerId, calculateAgentCommission, sendNetworkTransfer, saveAgent, PENDING_OUTGOING_KEY, PendingOutgoingRecord, getSentPairRequests } from "@/lib/network";
import { Account, CommissionType, COMMISSION_TYPES, formatCurrency, formatAmountInput, parseAmountInput } from "@/types/transaction";
import {
  getSettings, getAccounts, generateId, saveAccount,
  getSystemAccount, saveTransaction, recalculateAllBalances,
} from "@/lib/storage";
import { SYSTEM_ACCOUNTS } from "@/types/transaction";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useSubscription } from "@/hooks/useSubscription";

type PaymentMode = "cash" | "deferred";

export default function NewNetworkTransferScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation();

  const [agents, setAgents] = useState<Agent[]>([]);
  const [allAccounts, setAllAccounts] = useState<Account[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState("USD");
  const [senderName, setSenderName] = useState("");
  const [beneficiaryName, setBeneficiaryName] = useState("");
  const [beneficiaryPhone, setBeneficiaryPhone] = useState("");
  const [receivingCity, setReceivingCity] = useState("");
  const [notes, setNotes] = useState("");
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  // وضع الدفع: نقدي أو آجل
  const [paymentMode, setPaymentMode] = useState<PaymentMode>("cash");
  // نوع العمولة: محصلة / علينا / بدون
  const [commissionType, setCommissionType] = useState<CommissionType>("none");
  // مبلغ العمولة (يدوي)
  const [commissionAmount, setCommissionAmount] = useState("");
  // الحساب المدين (صندوق في حالة نقدي، أو حساب في حالة آجل)
  const [debitAccount, setDebitAccount] = useState<Account | null>(null);

  // مودالات
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showCityModal, setShowCityModal] = useState(false);
  const [showAccountModal, setShowAccountModal] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");

  const [myPeerId, setMyPeerId] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [sentRequests, setSentRequests] = useState<AgentPairRequest[]>([]);

  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();

  const amountNum = parseFloat(parseAmountInput(amount)) || 0;
  const commInfo = selectedAgent
    ? calculateAgentCommission(selectedAgent, amountNum, currency)
    : { commission: 0, commissionCurrency: currency };

  // حساب الوكيل (الدائن — المبلغ يطلع على الشبكة)
  const agentAccount = selectedAgent?.accountId
    ? allAccounts.find((a) => a.id === selectedAgent.accountId) || null
    : null;

  useEffect(() => {
    const load = async () => {
      const [agentList, pid, settings, accounts] = await Promise.all([
        getAgents(),
        getOrCreatePeerId(),
        getSettings(),
        getAccounts(),
      ]);
      setAgents(agentList);
      setMyPeerId(pid);
      setOfficeName(settings.company.name || "مكتبي");
      setCities(settings.cities || []);
      setAllAccounts(accounts);

      // اختيار أول صندوق/نقدية كحساب افتراضي
      const cashAcc = accounts.find((a) => a.type === "cash" || a.systemType === "cash_box");
      if (cashAcc) setDebitAccount(cashAcc);

      // جلب طلبات الربط المرسلة لإظهار حالة كل وكيل
      try {
        const sent = await getSentPairRequests(pid);
        setSentRequests(sent);
      } catch {}
    };
    load();
  }, []);

  // عند تغيير الوكيل: إذا كان للوكيل حساب، اعرض ذلك
  useEffect(() => {
    if (selectedAgent?.accountId) {
      const acc = allAccounts.find((a) => a.id === selectedAgent.accountId);
      // لا نغيّر debitAccount تلقائياً — فقط نعرض معلومة حساب الوكيل
    }
  }, [selectedAgent, allAccounts]);

  const filteredAccounts = allAccounts.filter((a) => {
    if (a.systemType === "pending_incoming") return false;
    const q = accountSearch.toLowerCase();
    return (
      !q ||
      a.name.toLowerCase().includes(q) ||
      (a.accountNumber?.toLowerCase().includes(q) ?? false)
    );
  });

  const handleSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    if (!selectedAgent) { Alert.alert("خطأ", "اختر الوكيل المستلم"); return; }
    if (amountNum <= 0) { Alert.alert("خطأ", "أدخل مبلغاً صحيحاً"); return; }
    if (!senderName.trim()) { Alert.alert("خطأ", "أدخل اسم المرسل"); return; }
    if (!beneficiaryName.trim()) { Alert.alert("خطأ", "أدخل اسم المستفيد"); return; }
    if (!debitAccount) { Alert.alert("خطأ", "اختر الحساب المدين (صندوق أو حساب المرسل)"); return; }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    try {
      // حساب الوكيل الدائن — إنشاء تلقائي إن لم يكن موجوداً
      let resolvedAgentAccount = agentAccount;
      if (!resolvedAgentAccount) {
        const newAcc: Account = {
          id: generateId(),
          name: selectedAgent.name,
          type: "supplier",
          currency,
          currencies: [currency],
          balance: 0,
          balances: {},
          phone: selectedAgent.phone || "",
          createdAt: new Date().toISOString(),
        };
        await saveAccount(newAcc);
        resolvedAgentAccount = newAcc;
        await saveAgent({ ...selectedAgent, accountId: newAcc.id });
        setAllAccounts((prev) => [...prev, newAcc]);
      }

      // إرسال الحوالة عبر الشبكة (ستكون بحالة awaiting_approval)
      const networkTransfer = await sendNetworkTransfer({
        fromPeerId: myPeerId,
        toPeerId: selectedAgent.peerId,
        fromOfficeName: officeName,
        senderName: senderName.trim(),
        beneficiaryName: beneficiaryName.trim(),
        beneficiaryPhone: beneficiaryPhone.trim() || undefined,
        amount: amountNum,
        currency,
        receivingCity: receivingCity.trim() || undefined,
        notes: notes.trim() || undefined,
        commission: commInfo.commission,
        commissionCurrency: commInfo.commissionCurrency,
      });

      // حفظ بيانات الحوالة مؤقتاً — ستُسجَّل القيود عند موافقة الطرف الآخر
      const commAmountNum = parseFloat(parseAmountInput(commissionAmount)) || 0;
      const pendingRecord: PendingOutgoingRecord = {
        transferId: networkTransfer.id,
        transferNumber: networkTransfer.transferNumber,
        otp: networkTransfer.otp,
        amount: amountNum,
        currency,
        senderName: senderName.trim(),
        beneficiaryName: beneficiaryName.trim(),
        receivingCity: receivingCity.trim() || undefined,
        notes: notes.trim() || undefined,
        debitAccountId: debitAccount.id,
        debitAccountName: debitAccount.name,
        agentAccountId: resolvedAgentAccount.id,
        agentAccountName: resolvedAgentAccount.name,
        commissionType,
        commissionAmount: commAmountNum,
        commissionCurrency: currency,
        agentName: selectedAgent.name,
        agentPeerId: selectedAgent.peerId,
      };

      const existingRaw = await AsyncStorage.getItem(PENDING_OUTGOING_KEY);
      const existing: PendingOutgoingRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
      existing.push(pendingRecord);
      await AsyncStorage.setItem(PENDING_OUTGOING_KEY, JSON.stringify(existing));

      // ── القيد الفوري: الصندوق/المرسل مدين ← حوالات صادرة لم تُسلَّم دائن ──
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
      if (pendingOutAccount) {
        await saveTransaction({
          id: generateId(),
          type: "journal_entry",
          amount: amountNum,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          notes: `حوالة شبكة صادرة إلى ${selectedAgent.name} - ${beneficiaryName.trim()} - بانتظار التسليم`,
          status: "pending",
          journalLines: [
            {
              accountId: debitAccount.id,
              accountName: debitAccount.name,
              debit: amountNum,
              credit: 0,
              currency,
            },
            {
              accountId: pendingOutAccount.id,
              accountName: pendingOutAccount.name,
              debit: 0,
              credit: amountNum,
              currency,
            },
          ],
          createdAt: new Date().toISOString(),
        });
        await recalculateAllBalances();
      }

      // رقم الحوالة: digits only — fallback: أخذ الجزء الرقمي من الـ ID
      const displayNumber = networkTransfer.transferNumber
        || networkTransfer.id.replace(/[^0-9]/g, "");

      Alert.alert(
        "تم إرسال الحوالة",
        `المكتب المستلم: ${selectedAgent.name}\n` +
        `المبلغ: ${formatCurrency(amountNum, currency)}\n` +
        `المستفيد: ${beneficiaryName.trim()}\n\n` +
        `رقم الحوالة (أرقام فقط):\n${displayNumber}\n\n` +
        `رمز التسليم (OTP):\n${networkTransfer.otp || "—"}\n\n` +
        `أرسل رمز OTP للمكتب المستلم — سيُوصله للمستفيد الذي سيقدمه عند الاستلام.`,
        [{ text: "حسناً", onPress: () => navigation.goBack() }]
      );
    } catch (e: any) {
      Alert.alert("خطأ في الإرسال", e.message || "فشل إرسال الحوالة - تحقق من الاتصال بالإنترنت");
    } finally {
      setLoading(false);
    }
  };

  return (
    <GradientBackground>
      <KeyboardAwareScrollViewCompat
        style={styles.container}
        contentContainerStyle={{
          paddingTop: Spacing.lg,
          paddingBottom: insets.bottom + Spacing.xl,
          paddingHorizontal: Spacing.lg,
        }}
      >
        {/* بانر الشبكة */}
        <View style={[styles.networkBanner, { backgroundColor: theme.primary + "15", borderColor: theme.primary + "30" }]}>
          <Feather name="wifi" size={20} color={theme.primary} />
          <ThemedText type="small" style={{ color: theme.primary, flex: 1 }}>
            حوالة عبر شبكة الوكلاء - ستصل فوراً إلى المكتب المستلم
          </ThemedText>
        </View>

        {/* وضع الدفع — في أعلى الصفحة */}
        <View style={[styles.modeRow, { backgroundColor: theme.backgroundSecondary }]}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setPaymentMode("cash");
              const cashAcc = allAccounts.find((a) => a.type === "cash" || a.systemType === "cash_box");
              if (cashAcc) setDebitAccount(cashAcc);
              else setDebitAccount(null);
            }}
            style={[styles.modeBtn, paymentMode === "cash" && { backgroundColor: theme.success }]}
          >
            <Feather name="dollar-sign" size={15} color={paymentMode === "cash" ? "#fff" : theme.textSecondary} />
            <ThemedText type="small" style={{ color: paymentMode === "cash" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
              نقدي
            </ThemedText>
          </Pressable>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setPaymentMode("deferred");
              setDebitAccount(null);
            }}
            style={[styles.modeBtn, paymentMode === "deferred" && { backgroundColor: theme.warning }]}
          >
            <Feather name="user" size={15} color={paymentMode === "deferred" ? "#fff" : theme.textSecondary} />
            <ThemedText type="small" style={{ color: paymentMode === "deferred" ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
              آجل / حساب
            </ThemedText>
          </Pressable>
        </View>

        {/* اختيار الوكيل */}
        <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>الوكيل المستلم *</ThemedText>
        <Pressable
          onPress={() => setShowAgentModal(true)}
          style={[styles.selector, { backgroundColor: "#F8FAFA", borderColor: selectedAgent ? theme.primary : "#DDE5E3" }]}
        >
          <View style={styles.selectorContent}>
            <Feather name="users" size={20} color={selectedAgent ? theme.primary : theme.textSecondary} />
            {selectedAgent ? (
              <View style={{ flex: 1 }}>
                <ThemedText type="body" style={{ color: "#1A1A1A" }}>{selectedAgent.name}</ThemedText>
                <ThemedText type="small" style={{ color: theme.textSecondary }}>{selectedAgent.peerId}</ThemedText>
              </View>
            ) : (
              <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الوكيل المستلم...</ThemedText>
            )}
          </View>
          <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
        </Pressable>

        {/* حساب الوكيل (الجانب الدائن — يطلع على الشبكة) */}
        {selectedAgent ? (
          <View style={[styles.accountInfoBox, {
            backgroundColor: agentAccount ? theme.primary + "10" : theme.warning + "10",
            borderColor: agentAccount ? theme.primary + "30" : theme.warning + "30",
          }]}>
            <Feather name="trending-up" size={14} color={agentAccount ? theme.primary : theme.warning} />
            <ThemedText type="small" style={{ color: agentAccount ? theme.primary : theme.warning, flex: 1 }}>
              {agentAccount
                ? `يطلع على: ${agentAccount.name}`
                : "الوكيل بدون حساب مرتبط — سيُنشأ حساب تلقائياً عند الإرسال"}
            </ThemedText>
          </View>
        ) : null}

        {/* المبلغ */}
        <View style={styles.amountSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>المبلغ</ThemedText>
          <View style={[styles.amountInput, { backgroundColor: "#F8FAFA" }]}>
            <TextInput
              style={styles.amountText}
              placeholder="0.00"
              placeholderTextColor="rgba(0,0,0,0.35)"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={(t) => setAmount(formatAmountInput(t))}
              textAlign="right"
            />
          </View>
        </View>

        <CurrencyPicker value={currency} onChange={setCurrency} label="العملة" />

        {/* عمولتي من الزبون المرسل — تظهر دائماً */}
        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>عمولتي من المرسل</ThemedText>
          <View style={[styles.modeRow, { backgroundColor: theme.backgroundSecondary }]}>
            {COMMISSION_TYPES.map((ct) => (
              <Pressable
                key={ct.code}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setCommissionType(ct.code as CommissionType);
                  if (ct.code === "none") setCommissionAmount("");
                }}
                style={[
                  styles.modeBtn,
                  {
                    backgroundColor: commissionType === ct.code
                      ? (ct.code === "earned" ? theme.success : ct.code === "paid" ? theme.error : theme.primary)
                      : "transparent",
                  },
                ]}
              >
                <ThemedText type="small" style={{ color: commissionType === ct.code ? "#fff" : theme.textSecondary, fontWeight: "700" }}>
                  {ct.name}
                </ThemedText>
              </Pressable>
            ))}
          </View>
          {commissionType !== "none" ? (
            <TextInput
              style={[styles.textInput, { marginTop: 8 }]}
              placeholder="مبلغ العمولة"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={commissionAmount}
              onChangeText={(t) => setCommissionAmount(formatAmountInput(t))}
              keyboardType="decimal-pad"
              textAlign="right"
            />
          ) : null}
        </View>

        {/* عمولة الوكيل — من الشرائح (معلومة فقط) */}
        {selectedAgent && amountNum > 0 ? (
          <View style={[styles.agentCommBox, {
            backgroundColor: theme.backgroundSecondary,
            borderColor: theme.border,
          }]}>
            <Feather name="info" size={14} color={theme.textSecondary} />
            <ThemedText type="small" style={{ color: theme.textSecondary, flex: 1 }}>
              {commInfo.commission > 0
                ? `عمولة الوكيل (من الشرائح): ${formatCurrency(commInfo.commission, commInfo.commissionCurrency)}`
                : "لا توجد شريحة عمولة للوكيل على هذا المبلغ"}
            </ThemedText>
          </View>
        ) : null}

        {/* الحساب المدين — فقط في وضع آجل */}
        {paymentMode === "cash" ? null : (
          <>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>حساب المرسل (مدين) *</ThemedText>
            <Pressable
              onPress={() => { setAccountSearch(""); setShowAccountModal(true); }}
              style={[styles.selector, {
                backgroundColor: "#F8FAFA",
                borderColor: debitAccount ? theme.warning : "#DDE5E3",
              }]}
            >
              <View style={styles.selectorContent}>
                <Feather name="user" size={20} color={debitAccount ? theme.warning : theme.textSecondary} />
                {debitAccount ? (
                  <View style={{ flex: 1 }}>
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{debitAccount.name}</ThemedText>
                    {debitAccount.accountNumber ? (
                      <ThemedText type="small" style={{ color: theme.textSecondary }}>{debitAccount.accountNumber}</ThemedText>
                    ) : null}
                  </View>
                ) : (
                  <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر حساب المرسل...</ThemedText>
                )}
              </View>
              <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
            </Pressable>
          </>
        )}

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>اسم المرسل *</ThemedText>
          <TextInput
            style={styles.textInput}
            placeholder="أدخل اسم المرسل"
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={senderName}
            onChangeText={setSenderName}
            textAlign="right"
          />
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>اسم المستفيد *</ThemedText>
          <TextInput
            style={styles.textInput}
            placeholder="أدخل اسم المستفيد"
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={beneficiaryName}
            onChangeText={setBeneficiaryName}
            textAlign="right"
          />
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>هاتف المستفيد (اختياري)</ThemedText>
          <TextInput
            style={styles.textInput}
            placeholder="رقم هاتف المستفيد"
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={beneficiaryPhone}
            onChangeText={setBeneficiaryPhone}
            textAlign="right"
            keyboardType="phone-pad"
          />
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مدينة الاستلام</ThemedText>
          {cities.length > 0 ? (
            <Pressable
              onPress={() => setShowCityModal(true)}
              style={[styles.selector, { backgroundColor: "#F8FAFA", borderColor: "#DDE5E3" }]}
            >
              <View style={styles.selectorContent}>
                <Feather name="map-pin" size={20} color={theme.primary} />
                <ThemedText type="body" style={{ color: receivingCity ? "#1A1A1A" : "rgba(0,0,0,0.35)" }}>
                  {receivingCity || "اختر المدينة..."}
                </ThemedText>
              </View>
              <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
            </Pressable>
          ) : (
            <TextInput
              style={styles.textInput}
              placeholder="مدينة الاستلام"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={receivingCity}
              onChangeText={setReceivingCity}
              textAlign="right"
            />
          )}
        </View>

        <View style={styles.inputSection}>
          <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>ملاحظات (اختياري)</ThemedText>
          <TextInput
            style={[styles.textInput, styles.notesInput]}
            placeholder="أضف ملاحظة..."
            placeholderTextColor="rgba(0,0,0,0.35)"
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
            textAlign="right"
            textAlignVertical="top"
          />
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={loading}
          style={[styles.submitBtn, { backgroundColor: loading ? theme.textSecondary : theme.primary }]}
        >
          <Feather name="send" size={20} color="#fff" />
          <ThemedText type="body" style={{ color: "#fff", fontWeight: "700" }}>
            {loading ? "جاري الإرسال..." : "إرسال الحوالة عبر الشبكة"}
          </ThemedText>
        </Pressable>

        {agents.length === 0 ? (
          <View style={[styles.noAgentsBanner, { backgroundColor: theme.warning + "15", borderColor: theme.warning + "30" }]}>
            <Feather name="alert-circle" size={16} color={theme.warning} />
            <ThemedText type="small" style={{ color: theme.warning, flex: 1 }}>
              لم تضف وكلاء بعد. اذهب إلى الإعدادات لإضافة وكلاء الشبكة
            </ThemedText>
          </View>
        ) : null}
      </KeyboardAwareScrollViewCompat>

      {/* مودال اختيار الوكيل */}
      <Modal visible={showAgentModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAgentModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: insets.top + Spacing.lg }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg }]}>
            <ThemedText type="h3">اختر الوكيل المستلم</ThemedText>
            <Pressable onPress={() => setShowAgentModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={agents}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={
              <View style={styles.emptyModal}>
                <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  لا يوجد وكلاء - أضف وكلاء من الإعدادات
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => {
              const req = sentRequests.find((r) => r.toPeerId === item.peerId);
              const reqColor = req?.status === "accepted" ? "#10B981" : req?.status === "rejected" ? "#EF4444" : req ? "#F59E0B" : null;
              const reqLabel = req?.status === "accepted" ? "تمت الموافقة" : req?.status === "rejected" ? "مرفوض" : req ? "تم الإرسال" : null;
              return (
                <Pressable
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedAgent(item);
                    setShowAgentModal(false);
                  }}
                  style={[styles.agentItem, {
                    backgroundColor: selectedAgent?.id === item.id ? theme.primary + "15" : theme.backgroundDefault,
                    borderColor: selectedAgent?.id === item.id ? theme.primary : theme.border,
                  }]}
                >
                  <View style={[styles.agentIconSmall, { backgroundColor: theme.primary + "20" }]}>
                    <Feather name="users" size={18} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.peerId}</ThemedText>
                      {reqColor && reqLabel ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 3, backgroundColor: reqColor + "20", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8 }}>
                          <Feather name={req?.status === "accepted" ? "check-circle" : req?.status === "rejected" ? "x-circle" : "clock"} size={10} color={reqColor} />
                          <ThemedText type="small" style={{ color: reqColor, fontSize: 10 }}>{reqLabel}</ThemedText>
                        </View>
                      ) : null}
                    </View>
                    {item.city ? <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.city}</ThemedText> : null}
                    {item.accountId ? (
                      <ThemedText type="small" style={{ color: theme.primary }}>
                        حساب: {allAccounts.find((a) => a.id === item.accountId)?.name || item.accountId}
                      </ThemedText>
                    ) : null}
                  </View>
                  {selectedAgent?.id === item.id ? <Feather name="check" size={20} color={theme.primary} /> : null}
                </Pressable>
              );
            }}
          />
        </View>
      </Modal>

      {/* مودال اختيار الحساب المدين */}
      <Modal visible={showAccountModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAccountModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: insets.top + Spacing.lg }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg }]}>
            <ThemedText type="h3">{paymentMode === "cash" ? "اختر الصندوق" : "اختر حساب المرسل"}</ThemedText>
            <Pressable onPress={() => setShowAccountModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <View style={[styles.searchContainer, { borderColor: theme.border, backgroundColor: theme.backgroundSecondary }]}>
            <Feather name="search" size={16} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث..."
              placeholderTextColor={theme.textSecondary}
              value={accountSearch}
              onChangeText={setAccountSearch}
              textAlign="right"
            />
          </View>
          <FlatList
            data={paymentMode === "cash"
              ? filteredAccounts.filter((a) => a.type === "cash" || a.systemType === "cash_box" || a.type === "system")
              : filteredAccounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={
              <View style={styles.emptyModal}>
                <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>لا توجد حسابات</ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setDebitAccount(item);
                  setShowAccountModal(false);
                }}
                style={[styles.agentItem, {
                  backgroundColor: debitAccount?.id === item.id ? theme.success + "15" : theme.backgroundDefault,
                  borderColor: debitAccount?.id === item.id ? theme.success : theme.border,
                }]}
              >
                <View style={{ flex: 1 }}>
                  <ThemedText type="h4">{item.name}</ThemedText>
                  {item.accountNumber ? (
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.accountNumber}</ThemedText>
                  ) : null}
                </View>
                {debitAccount?.id === item.id ? <Feather name="check" size={20} color={theme.success} /> : null}
              </Pressable>
            )}
          />
        </View>
      </Modal>

      {/* مودال اختيار المدينة */}
      <Modal visible={showCityModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowCityModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: insets.top + Spacing.lg }]}>
          <View style={[styles.modalHeader, { paddingHorizontal: Spacing.lg }]}>
            <ThemedText type="h3">اختر المدينة</ThemedText>
            <Pressable onPress={() => setShowCityModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={cities}
            keyExtractor={(item) => item}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => { setReceivingCity(item); setShowCityModal(false); }}
                style={[styles.agentItem, {
                  backgroundColor: receivingCity === item ? theme.primary + "15" : theme.backgroundDefault,
                  borderColor: receivingCity === item ? theme.primary : theme.border,
                }]}
              >
                <Feather name="map-pin" size={18} color={receivingCity === item ? theme.primary : theme.textSecondary} />
                <ThemedText type="body">{item}</ThemedText>
              </Pressable>
            )}
          />
        </View>
      </Modal>

      <SubscriptionModal
        visible={showModal}
        onClose={closeModal}
        onActivated={refresh}
        isTrialExceeded={status.isTrialExceeded}
        isExpired={status.isExpired}
        operationCount={status.operationCount}
        trialLimit={status.trialLimit}
      />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  networkBanner: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.lg },
  label: { marginBottom: 4, marginTop: Spacing.xs },
  selector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.xs, minHeight: 48 },
  selectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md, flex: 1 },
  accountInfoBox: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing.md },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderBottomWidth: 1, paddingBottom: Spacing.sm, marginBottom: Spacing.md },
  modeRow: { flexDirection: "row", borderRadius: BorderRadius.lg, padding: 4, marginBottom: Spacing.md },
  modeBtn: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingVertical: Spacing.md, borderRadius: BorderRadius.md },
  entryBox: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.md, gap: Spacing.sm },
  entryRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm },
  entryBadge: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: BorderRadius.sm, minWidth: 42, alignItems: "center" },
  amountSection: { marginBottom: Spacing.xs },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm },
  amountText: { fontSize: 26, fontWeight: "700", color: "#1A1A1A" },
  commissionBox: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.md },
  agentCommBox: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing.md },
  inputSection: { marginBottom: Spacing.xs },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40, color: "#1A1A1A", backgroundColor: "#F8FAA" },
  notesInput: { minHeight: 80, height: undefined },
  submitBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg, marginTop: Spacing.lg },
  noAgentsBanner: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, marginTop: Spacing.md },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.lg },
  agentItem: { flexDirection: "row", alignItems: "center", gap: Spacing.md, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  agentIconSmall: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  emptyModal: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, marginHorizontal: Spacing.lg, marginBottom: Spacing.md, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, height: 44 },
  searchInput: { flex: 1, fontSize: 14 },
});
