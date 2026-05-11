import React, { useState, useEffect } from "react";
import { View, StyleSheet, TextInput, Pressable, Alert, Platform, FlatList, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { scheduleDueDateNotification, cancelDueDateNotification } from "@/lib/notifications";

import { KeyboardAwareScrollViewCompat } from "@/components/KeyboardAwareScrollViewCompat";
import { DatePickerField } from "@/components/DatePickerField";
import { ThemedText } from "@/components/ThemedText";
import { Button } from "@/components/Button";
import { CurrencyPicker } from "@/components/CurrencyPicker";
import { Transaction, Account, CommissionType, COMMISSION_TYPES, getAccountTypeName, formatCurrency, formatAmountInput, parseAmountInput, SYSTEM_ACCOUNTS } from "@/types/transaction";
import { saveTransaction, saveAccount, getAccounts, generateId, createCommissionFromTransaction, updateTransaction, reverseCommission, getSettings, updateAccountCurrencyBalance, getSystemAccount, recalculateAllBalances } from "@/lib/storage";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Agent, getAgents, getOrCreatePeerId, calculateAgentCommission, sendNetworkTransfer, saveAgent, PENDING_OUTGOING_KEY, PendingOutgoingRecord } from "@/lib/network";
import NetworkTransferReceipt, { NetworkReceiptData } from "@/components/NetworkTransferReceipt";
import { GradientBackground } from "@/components/GradientBackground";
import { SubscriptionModal } from "@/components/SubscriptionModal";
import { useTheme } from "@/hooks/useTheme";
import { useSubscription } from "@/hooks/useSubscription";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";
import TransactionReceipt, { ReceiptData } from "@/components/TransactionReceipt";

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ScreenRouteProp = RouteProp<RootStackParamList, "NewTransfer">;
type PaymentMode = "cash" | "deferred";
type TransferTabType = "transfer" | "outgoing_transfer" | "network_outgoing";

export default function NewTransferScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ScreenRouteProp>();
  const editTransaction = route.params?.transaction;

  // تبويب النوع
  const getInitialTab = (): TransferTabType => {
    if (editTransaction?.type === "outgoing_transfer") return "outgoing_transfer";
    if (editTransaction?.type === "network_outgoing") return "network_outgoing";
    if ((route.params as any)?.initialType === "network_outgoing") return "network_outgoing";
    return "transfer";
  };
  const [tab, setTab] = useState<TransferTabType>(getInitialTab());

  // وضع الدفع مشترك
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(editTransaction?.senderName ? "cash" : "deferred");

  // ---- حقول الحوالات المحلية ----
  const [amount, setAmount] = useState(editTransaction?.amount ? formatAmountInput(editTransaction.amount.toString()) : "");
  const [currency, setCurrency] = useState(editTransaction?.currency || "USD");
  const [senderName, setSenderName] = useState(editTransaction?.senderName || "");
  const [beneficiaryName, setBeneficiaryName] = useState(editTransaction?.beneficiaryName || "");
  const [debitAccount, setDebitAccount] = useState<Account | null>(null);
  const [creditAccount, setCreditAccount] = useState<Account | null>(null);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [cashAccounts, setCashAccounts] = useState<Account[]>([]);
  const [commissionType, setCommissionType] = useState<CommissionType>(editTransaction?.commissionType || "none");
  const [commissionAmount, setCommissionAmount] = useState(editTransaction?.commissionAmount ? formatAmountInput(editTransaction.commissionAmount.toString()) : "");
  const [notes, setNotes] = useState(editTransaction?.notes || "");
  const [transactionDate, setTransactionDate] = useState(new Date());
  const [receivingCity, setReceivingCity] = useState(editTransaction?.receivingCity || "");
  const [dueDate, setDueDate] = useState<Date | null>(editTransaction?.dueDate ? new Date(editTransaction.dueDate) : null);
  const [showDueDatePicker, setShowDueDatePicker] = useState(false);
  const [cities, setCities] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [debitModalVisible, setDebitModalVisible] = useState(false);
  const [creditModalVisible, setCreditModalVisible] = useState(false);
  const [cityModalVisible, setCityModalVisible] = useState(false);
  const [accountSearch, setAccountSearch] = useState("");
  const [receiptData, setReceiptData] = useState<ReceiptData | null>(null);

  // ---- حقول حوالات الشبكة ----
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedAgent, setSelectedAgent] = useState<Agent | null>(null);
  const [netSenderName, setNetSenderName] = useState("");
  const [netBeneficiaryName, setNetBeneficiaryName] = useState("");
  const [netBeneficiaryPhone, setNetBeneficiaryPhone] = useState("");
  const [netReceivingCity, setNetReceivingCity] = useState("");
  const [netNotes, setNetNotes] = useState("");
  const [netCommissionType, setNetCommissionType] = useState<CommissionType>("none");
  const [netCommissionAmount, setNetCommissionAmount] = useState("");
  const [netDebitAccount, setNetDebitAccount] = useState<Account | null>(null);
  const [myPeerId, setMyPeerId] = useState("");
  const [officeName, setOfficeName] = useState("");
  const [showAgentModal, setShowAgentModal] = useState(false);
  const [showNetCityModal, setShowNetCityModal] = useState(false);
  const [showNetAccountModal, setShowNetAccountModal] = useState(false);
  const [netAccountSearch, setNetAccountSearch] = useState("");
  const [networkReceiptData, setNetworkReceiptData] = useState<NetworkReceiptData | null>(null);

  const { status, checkAndIncrement, showModal, closeModal, refresh } = useSubscription();
  const isIncoming = tab === "transfer";
  const isEditing = !!editTransaction;
  const isCash = paymentMode === "cash";
  const isNetwork = tab === "network_outgoing";

  const netAmountNum = parseFloat(parseAmountInput(amount)) || 0;
  const commInfo = selectedAgent
    ? calculateAgentCommission(selectedAgent, netAmountNum, currency)
    : { commission: 0, commissionCurrency: currency };

  const agentAccount = selectedAgent?.accountId
    ? accounts.find((a) => a.id === selectedAgent.accountId) || null
    : null;

  const netFilteredAccounts = accounts.filter((a) => {
    const q = netAccountSearch.toLowerCase();
    return !q || a.name.toLowerCase().includes(q);
  });

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (editTransaction && accounts.length > 0) {
      if (editTransaction.senderName) {
        setPaymentMode("cash");
      } else {
        setPaymentMode("deferred");
      }
      const debit = accounts.find((a) => a.id === editTransaction.accountId);
      const credit = accounts.find((a) => a.id === editTransaction.toAccountId);
      if (debit) setDebitAccount(debit);
      if (credit) setCreditAccount(credit);
      setTransactionDate(new Date(editTransaction.createdAt));
    }
  }, [editTransaction, accounts]);

  // عند تفعيل وضع نقدي لشبكة: اختر أول صندوق تلقائياً
  useEffect(() => {
    if (isNetwork && paymentMode === "cash" && accounts.length > 0 && !netDebitAccount) {
      const cashAcc = accounts.find((a) => a.type === "cash" || a.systemType === "cash_box");
      if (cashAcc) setNetDebitAccount(cashAcc);
    }
  }, [isNetwork, paymentMode, accounts]);

  const loadData = async () => {
    const [accts, agentList, pid, settings] = await Promise.all([
      getAccounts(),
      getAgents(),
      getOrCreatePeerId(),
      getSettings(),
    ]);
    setAccounts(accts.filter((a) => a.type !== "system"));
    setCashAccounts(accts.filter((a) => a.type === "cash"));
    setCities(settings.cities || []);
    setAgents(agentList);
    setMyPeerId(pid);
    setOfficeName(settings.company?.name || "مكتبي");
    // تعيين صندوق افتراضي لوضع الشبكة
    const cashAcc = accts.find((a) => a.type === "cash" || a.systemType === "cash_box");
    if (cashAcc) setNetDebitAccount(cashAcc);
  };

  // ---- منطق إرسال الحوالة المحلية ----
  const handleLocalSubmit = async () => {
    const allowed = await checkAndIncrement();
    if (!allowed) return;

    const type = tab as "transfer" | "outgoing_transfer";

    if (!amount || parseFloat(parseAmountInput(amount)) <= 0) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ صحيح");
      return;
    }
    if (!beneficiaryName.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال اسم المستفيد");
      return;
    }
    if (isCash) {
      if (!senderName.trim()) {
        Alert.alert("خطأ", "الرجاء إدخال اسم المرسل");
        return;
      }
      if (!creditAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن");
        return;
      }
    } else {
      if (!debitAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب المدين (المرسل)");
        return;
      }
      if (!creditAccount) {
        Alert.alert("خطأ", "الرجاء اختيار الحساب الدائن (مسؤول التسليم)");
        return;
      }
      if (debitAccount.id === creditAccount.id) {
        Alert.alert("خطأ", "لا يمكن اختيار نفس الحساب للمدين والدائن");
        return;
      }
    }
    if (!receivingCity.trim()) {
      Alert.alert("خطأ", "الرجاء إدخال مدينة الاستلام");
      return;
    }
    if (commissionType !== "none" && (!commissionAmount || parseFloat(parseAmountInput(commissionAmount)) <= 0)) {
      Alert.alert("خطأ", "الرجاء إدخال مبلغ العمولة");
      return;
    }

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const amountValue = parseFloat(parseAmountInput(amount));
    const commAmount = parseFloat(parseAmountInput(commissionAmount)) || 0;
    let savedTransaction: Transaction | null = null;

    if (isEditing && editTransaction) {
      const oldCurrency = editTransaction.currency || "USD";
      if (editTransaction.accountId) {
        await updateAccountCurrencyBalance(editTransaction.accountId, oldCurrency, editTransaction.amount);
      }
      if (editTransaction.toAccountId) {
        await updateAccountCurrencyBalance(editTransaction.toAccountId, oldCurrency, -editTransaction.amount);
      }
      await reverseCommission(editTransaction.id);

      if (isCash) {
        await updateTransaction(editTransaction.id, {
          type,
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          accountId: undefined,
          accountName: undefined,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          if (isIncoming) {
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, amountValue);
          } else {
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
          }
        }
        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة نقدي - ${senderName} → ${beneficiaryName}`
            : `عمولة حوالة صادرة نقدي - ${senderName} → ${beneficiaryName}`;
          await createCommissionFromTransaction(editTransaction.id, commType, commAmount, currency, description, creditAccount!.id, creditAccount!.name, transactionDate.toISOString());
        }
      } else {
        await updateTransaction(editTransaction.id, {
          type,
          amount: amountValue,
          currency,
          senderName: undefined,
          beneficiaryName: beneficiaryName.trim(),
          accountId: debitAccount!.id,
          accountName: debitAccount!.name,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          createdAt: transactionDate.toISOString(),
        });
        await updateAccountCurrencyBalance(debitAccount!.id, currency, -amountValue);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة آجل - ${debitAccount!.name} → ${creditAccount!.name}`
            : `عمولة حوالة صادرة آجل - ${debitAccount!.name} → ${creditAccount!.name}`;
          await createCommissionFromTransaction(editTransaction.id, commType, commAmount, currency, description, debitAccount!.id, debitAccount!.name, transactionDate.toISOString());
        }
      }
    } else {
      const transactionId = generateId();
      if (isCash) {
        const transaction: Transaction = {
          id: transactionId,
          type,
          amount: amountValue,
          currency,
          senderName: senderName.trim(),
          beneficiaryName: beneficiaryName.trim(),
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;
        await saveTransaction(transaction);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        const cashBoxAccount = await getSystemAccount("cash_box");
        if (cashBoxAccount) {
          if (isIncoming) {
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, amountValue);
          } else {
            await updateAccountCurrencyBalance(cashBoxAccount.id, currency, -amountValue);
          }
        }
        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة نقدي - ${senderName} → ${beneficiaryName}`
            : `عمولة حوالة صادرة نقدي - ${senderName} → ${beneficiaryName}`;
          await createCommissionFromTransaction(transactionId, commType, commAmount, currency, description, creditAccount!.id, creditAccount!.name, transactionDate.toISOString());
        }
      } else {
        const transaction: Transaction = {
          id: transactionId,
          type,
          amount: amountValue,
          currency,
          beneficiaryName: beneficiaryName.trim(),
          accountId: debitAccount!.id,
          accountName: debitAccount!.name,
          toAccountId: creditAccount!.id,
          toAccountName: creditAccount!.name,
          receivingCity: receivingCity || undefined,
          commissionType: commissionType !== "none" ? commissionType : undefined,
          commissionAmount: commissionType !== "none" ? commAmount : undefined,
          notes: notes.trim() || undefined,
          dueDate: dueDate ? dueDate.toISOString() : undefined,
          status: "completed",
          createdAt: transactionDate.toISOString(),
        };
        savedTransaction = transaction;
        await saveTransaction(transaction);
        await updateAccountCurrencyBalance(debitAccount!.id, currency, -amountValue);
        await updateAccountCurrencyBalance(creditAccount!.id, currency, amountValue);
        if (commissionType !== "none" && commAmount > 0) {
          const commType = commissionType === "earned" ? "earned" : "paid";
          const description = isIncoming
            ? `عمولة حوالة واردة آجل - ${debitAccount!.name} → ${creditAccount!.name}`
            : `عمولة حوالة صادرة آجل - ${debitAccount!.name} → ${creditAccount!.name}`;
          await createCommissionFromTransaction(transactionId, commType, commAmount, currency, description, debitAccount!.id, debitAccount!.name, transactionDate.toISOString());
        }
      }
    }

    await recalculateAllBalances();

    const notifTxnId = isEditing ? editTransaction!.id : (savedTransaction?.id ?? null);
    if (notifTxnId) {
      if (dueDate) {
        const notifLabel = isIncoming ? `حوالة واردة - ${beneficiaryName.trim()}` : `حوالة صادرة - ${beneficiaryName.trim()}`;
        await scheduleDueDateNotification(notifTxnId, notifLabel, dueDate);
      } else {
        await cancelDueDateNotification(notifTxnId);
      }
    }

    setLoading(false);

    if (!isEditing) {
      const commAmount2 = parseAmountInput(commissionAmount);
      const rows: ReceiptData["rows"] = [
        { label: "طريقة الدفع", value: isCash ? "نقدي" : "آجل" },
      ];
      if (senderName.trim()) rows.push({ label: "المرسل", value: senderName.trim() });
      if (beneficiaryName.trim()) rows.push({ label: "المستفيد", value: beneficiaryName.trim() });
      if (receivingCity.trim()) rows.push({ label: "مدينة الاستلام", value: receivingCity.trim() });
      if (isCash && creditAccount) rows.push({ label: "الحساب", value: creditAccount.name });
      else if (!isCash && debitAccount) rows.push({ label: "حساب المدين", value: debitAccount.name });
      if (commissionType !== "none" && commAmount2 > 0) {
        rows.push({ label: "العمولة", value: formatCurrency(commAmount2, currency), highlight: true });
        rows.push({ label: "نوع العمولة", value: commissionType === "earned" ? "محصلة" : "علينا" });
      }
      if (notes.trim()) rows.push({ label: "ملاحظات", value: notes.trim() });

      setReceiptData({
        title: isIncoming ? "حوالة واردة" : "حوالة صادرة",
        transactionId: savedTransaction?.id ?? generateId(),
        amount: amountValue,
        currency,
        date: transactionDate.toISOString(),
        rows,
        transaction: savedTransaction ?? undefined,
      });
    } else {
      navigation.goBack();
    }
  };

  // ---- منطق إرسال حوالة الشبكة ----
  const handleNetworkSubmit = async () => {
    if (!selectedAgent) { Alert.alert("خطأ", "اختر الوكيل المستلم"); return; }
    if (netAmountNum <= 0) { Alert.alert("خطأ", "أدخل مبلغاً صحيحاً"); return; }
    if (!netSenderName.trim()) { Alert.alert("خطأ", "أدخل اسم المرسل"); return; }
    if (!netBeneficiaryName.trim()) { Alert.alert("خطأ", "أدخل اسم المستفيد"); return; }
    if (!netDebitAccount) { Alert.alert("خطأ", "اختر الحساب المدين"); return; }

    const allowed = await checkAndIncrement();
    if (!allowed) return;

    setLoading(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

    const createdAt = new Date().toISOString();

    try {
      const networkTransfer = await sendNetworkTransfer({
        fromPeerId: myPeerId,
        toPeerId: selectedAgent.peerId,
        fromOfficeName: officeName,
        senderName: netSenderName.trim(),
        beneficiaryName: netBeneficiaryName.trim(),
        beneficiaryPhone: netBeneficiaryPhone.trim() || undefined,
        amount: netAmountNum,
        currency,
        receivingCity: netReceivingCity.trim() || undefined,
        notes: netNotes.trim() || undefined,
        commission: commInfo.commission,
        commissionCurrency: commInfo.commissionCurrency,
        status: "pending",
      });

      const txNotes = `حوالة شبكة إلى ${selectedAgent.name} (${selectedAgent.peerId})${netNotes.trim() ? " - " + netNotes.trim() : ""}`;

      // ── حل/إنشاء حساب الوكيل ── مطلوب لـ PendingOutgoingRecord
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
      }

      // ── حفظ سجل الانتظار (يُستخدم لاحقاً لتسجيل القيد عند التسليم الفعلي) ──
      const commAmountNum = parseFloat(parseAmountInput(netCommissionAmount)) || 0;
      const pendingRecord: PendingOutgoingRecord = {
        transferId: networkTransfer.id,
        transferNumber: networkTransfer.transferNumber,
        otp: networkTransfer.otp,
        amount: netAmountNum,
        currency,
        senderName: netSenderName.trim(),
        beneficiaryName: netBeneficiaryName.trim(),
        receivingCity: netReceivingCity.trim() || undefined,
        notes: netNotes.trim() || undefined,
        debitAccountId: netDebitAccount.id,
        debitAccountName: netDebitAccount.name,
        agentAccountId: resolvedAgentAccount.id,
        agentAccountName: resolvedAgentAccount.name,
        commissionType: netCommissionType,
        commissionAmount: commAmountNum,
        commissionCurrency: currency,
        agentName: selectedAgent.name,
        agentPeerId: selectedAgent.peerId,
      };
      const existingRaw = await AsyncStorage.getItem(PENDING_OUTGOING_KEY);
      const existingPending: PendingOutgoingRecord[] = existingRaw ? JSON.parse(existingRaw) : [];
      existingPending.push(pendingRecord);
      await AsyncStorage.setItem(PENDING_OUTGOING_KEY, JSON.stringify(existingPending));

      // ── حساب "صادرة لم تُسلَّم" ── جلب أو إنشاء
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

      // القيد الأول: مدين ← المصدر (صندوق/زبون) | دائن ← صادرة لم تُسلَّم
      const txId = generateId();
      await saveTransaction({
        id: txId,
        type: "network_outgoing",
        amount: netAmountNum,
        currency,
        senderName: netSenderName.trim(),
        beneficiaryName: netBeneficiaryName.trim(),
        accountId: netDebitAccount.id,
        accountName: netDebitAccount.name,
        toAccountId: pendingOutAccount?.id ?? "sys_pending_outgoing",
        toAccountName: pendingOutAccount?.name ?? "حوالات صادرة لم تُسلَّم",
        receivingCity: netReceivingCity.trim() || undefined,
        notes: txNotes,
        transferId: networkTransfer.id || undefined,
        transferNumber: networkTransfer.transferNumber || undefined,
        transferOtp: networkTransfer.otp || undefined,
        status: "completed",
        createdAt,
      });

      // تحديث الأرصدة: المصدر ينخفض، صادرة لم تُسلَّم ترتفع
      await updateAccountCurrencyBalance(netDebitAccount.id, currency, netAmountNum);
      if (pendingOutAccount) {
        await updateAccountCurrencyBalance(pendingOutAccount.id, currency, netAmountNum);
      }

      if (netCommissionType !== "none" && commAmountNum > 0) {
        const commTypeVal = netCommissionType === "earned" ? "earned" : "paid";
        const commDesc = `عمولة حوالة شبكة (${netCommissionType === "earned" ? "محصلة" : "علينا"}) - ${netSenderName.trim()} → ${selectedAgent.name}`;
        await createCommissionFromTransaction(txId, commTypeVal, commAmountNum, currency, commDesc, netDebitAccount.id, netDebitAccount.name, createdAt);
      }

      await recalculateAllBalances();

      // رقم الحوالة: القيمة الصحيحة من السيرفر (8 أرقام)
      const transferNum = networkTransfer.transferNumber
        || networkTransfer.id.replace(/[^0-9]/g, "");

      setNetworkReceiptData({
        transferId: networkTransfer.id || txId,
        transferNumber: transferNum,
        otp: networkTransfer.otp || undefined,
        senderName: netSenderName.trim(),
        beneficiaryName: netBeneficiaryName.trim(),
        beneficiaryPhone: netBeneficiaryPhone.trim() || undefined,
        amount: netAmountNum,
        currency,
        agentName: selectedAgent.name,
        agentCity: selectedAgent.city,
        receivingCity: netReceivingCity.trim() || undefined,
        fromOfficeName: officeName,
        debitAccountName: netDebitAccount.name,
        createdAt,
      });
    } catch (e: any) {
      Alert.alert("خطأ في الإرسال", e.message || "فشل إرسال الحوالة - تحقق من الاتصال بالإنترنت");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (isNetwork) {
      await handleNetworkSubmit();
    } else {
      await handleLocalSubmit();
    }
  };

  const renderAccountModal = (
    visible: boolean,
    onClose: () => void,
    onSelect: (account: Account) => void,
    selectedAccount: Account | null,
    title: string,
    accountsList: Account[],
    excludeAccountId?: string
  ) => {
    const filteredList = accountsList
      .filter((a) => a.id !== excludeAccountId)
      .filter((a) => !accountSearch || a.name.includes(accountSearch));

    return (
      <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => { setAccountSearch(""); onClose(); }}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">{title}</ThemedText>
            <Pressable onPress={() => { setAccountSearch(""); onClose(); }}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.searchContainer}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث عن حساب..."
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={accountSearch}
              onChangeText={setAccountSearch}
              textAlign="right"
            />
            {accountSearch ? (
              <Pressable onPress={() => setAccountSearch("")}>
                <Feather name="x" size={18} color={theme.textSecondary} />
              </Pressable>
            ) : null}
          </View>
          <FlatList
            data={filteredList}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  onSelect(item);
                  setAccountSearch("");
                  onClose();
                }}
                style={[styles.accountItem, { backgroundColor: selectedAccount?.id === item.id ? theme.primary + "15" : theme.backgroundDefault, borderColor: selectedAccount?.id === item.id ? theme.primary : theme.border }]}
              >
                <View style={styles.accountItemContent}>
                  <View>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(item.type)}</ThemedText>
                  </View>
                  <ThemedText type="body" style={{ color: item.balance >= 0 ? theme.success : theme.error }}>
                    {formatCurrency(Math.abs(item.balance), item.currency)}
                  </ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>
    );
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
      {/* ===== مُحدِّد نوع الحوالة ===== */}
      <View style={styles.typeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setTab("transfer");
          }}
          style={[styles.typeButton, { backgroundColor: tab === "transfer" ? theme.success : theme.backgroundSecondary }]}
        >
          <Feather name="arrow-down-left" size={16} color={tab === "transfer" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="small" style={{ color: tab === "transfer" ? "#FFFFFF" : theme.textSecondary, fontWeight: "700" }}>
            واردة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setTab("outgoing_transfer");
          }}
          style={[styles.typeButton, { backgroundColor: tab === "outgoing_transfer" ? theme.error : theme.backgroundSecondary }]}
        >
          <Feather name="arrow-up-right" size={16} color={tab === "outgoing_transfer" ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="small" style={{ color: tab === "outgoing_transfer" ? "#FFFFFF" : theme.textSecondary, fontWeight: "700" }}>
            صادرة
          </ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setTab("network_outgoing");
          }}
          style={[styles.typeButton, { backgroundColor: tab === "network_outgoing" ? theme.primary : theme.backgroundSecondary }]}
        >
          <Feather name="wifi" size={16} color={tab === "network_outgoing" ? "#FFFFFF" : theme.primary} />
          <ThemedText type="small" style={{ color: tab === "network_outgoing" ? "#FFFFFF" : theme.primary, fontWeight: "700" }}>
            شبكة
          </ThemedText>
        </Pressable>
      </View>

      {/* ===== وضع الدفع (نقدي / آجل) ===== */}
      <View style={styles.modeSelector}>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("cash");
            if (!isNetwork) setDebitAccount(null);
            else {
              const cashAcc = accounts.find((a) => a.type === "cash" || a.systemType === "cash_box");
              if (cashAcc) setNetDebitAccount(cashAcc);
            }
          }}
          style={[styles.modeButton, { backgroundColor: isCash ? theme.primary : theme.backgroundSecondary }]}
        >
          <Feather name="dollar-sign" size={20} color={isCash ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: isCash ? "#FFFFFF" : theme.textSecondary }}>نقدي</ThemedText>
        </Pressable>

        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            setPaymentMode("deferred");
            if (!isNetwork) setSenderName("");
            else setNetDebitAccount(null);
          }}
          style={[styles.modeButton, { backgroundColor: !isCash ? theme.warning : theme.backgroundSecondary }]}
        >
          <Feather name="clock" size={20} color={!isCash ? "#FFFFFF" : theme.textSecondary} />
          <ThemedText type="body" style={{ color: !isCash ? "#FFFFFF" : theme.textSecondary }}>آجل</ThemedText>
        </Pressable>
      </View>

      {/* ===== حقول الشبكة ===== */}
      {isNetwork ? (
        <>
          {/* اختيار الوكيل */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>الوكيل المستلم *</ThemedText>
            <Pressable
              onPress={() => setShowAgentModal(true)}
              style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: selectedAgent ? theme.primary : "#DDE5E3" }]}
            >
              <View style={styles.accountSelectorContent}>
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
          </View>

          {/* معلومة حساب الوكيل */}
          {selectedAgent ? (
            <View style={[styles.infoBox, {
              backgroundColor: agentAccount ? theme.primary + "10" : theme.warning + "10",
              borderColor: agentAccount ? theme.primary + "30" : theme.warning + "30",
            }]}>
              <Feather name="trending-up" size={14} color={agentAccount ? theme.primary : theme.warning} />
              <ThemedText type="small" style={{ color: agentAccount ? theme.primary : theme.warning, flex: 1 }}>
                {agentAccount ? `يطلع على: ${agentAccount.name}` : "الوكيل بدون حساب مرتبط"}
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

          {/* الحساب المدين في وضع آجل */}
          {!isCash ? (
            <View style={styles.inputSection}>
              <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>حساب المرسل (مدين) *</ThemedText>
              <Pressable
                onPress={() => { setNetAccountSearch(""); setShowNetAccountModal(true); }}
                style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: netDebitAccount ? theme.warning : "#DDE5E3" }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="user" size={20} color={netDebitAccount ? theme.warning : theme.textSecondary} />
                  {netDebitAccount ? (
                    <ThemedText type="body" style={{ color: "#1A1A1A" }}>{netDebitAccount.name}</ThemedText>
                  ) : (
                    <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر حساب المرسل...</ThemedText>
                  )}
                </View>
                <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
              </Pressable>
            </View>
          ) : null}

          {/* اسم المرسل */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>اسم المرسل *</ThemedText>
            <TextInput
              style={styles.textInput}
              placeholder="أدخل اسم المرسل"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={netSenderName}
              onChangeText={setNetSenderName}
              textAlign="right"
            />
          </View>

          {/* اسم المستفيد */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>اسم المستفيد *</ThemedText>
            <TextInput
              style={styles.textInput}
              placeholder="أدخل اسم المستفيد"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={netBeneficiaryName}
              onChangeText={setNetBeneficiaryName}
              textAlign="right"
            />
          </View>

          {/* هاتف المستفيد */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>هاتف المستفيد (اختياري)</ThemedText>
            <TextInput
              style={styles.textInput}
              placeholder="رقم هاتف المستفيد"
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={netBeneficiaryPhone}
              onChangeText={setNetBeneficiaryPhone}
              textAlign="right"
              keyboardType="phone-pad"
            />
          </View>

          {/* مدينة الاستلام */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مدينة الاستلام</ThemedText>
            {cities.length > 0 ? (
              <Pressable
                onPress={() => setShowNetCityModal(true)}
                style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: "#DDE5E3" }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={20} color={theme.primary} />
                  <ThemedText type="body" style={{ color: netReceivingCity ? "#1A1A1A" : "rgba(0,0,0,0.35)" }}>
                    {netReceivingCity || "اختر المدينة..."}
                  </ThemedText>
                </View>
                <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
              </Pressable>
            ) : (
              <TextInput
                style={styles.textInput}
                placeholder="مدينة الاستلام"
                placeholderTextColor="rgba(0,0,0,0.35)"
                value={netReceivingCity}
                onChangeText={setNetReceivingCity}
                textAlign="right"
              />
            )}
          </View>

          {/* عمولتي من المرسل */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>عمولتي من المرسل</ThemedText>
            <View style={styles.commissionTypeRow}>
              {COMMISSION_TYPES.map((ct) => (
                <Pressable
                  key={ct.code}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setNetCommissionType(ct.code as CommissionType);
                    if (ct.code === "none") setNetCommissionAmount("");
                  }}
                  style={[styles.commissionTypeButton, {
                    backgroundColor: netCommissionType === ct.code
                      ? (ct.code === "earned" ? theme.success : ct.code === "paid" ? theme.error : theme.primary)
                      : theme.backgroundSecondary,
                  }]}
                >
                  <ThemedText type="small" style={{ color: netCommissionType === ct.code ? "#FFFFFF" : theme.textSecondary }}>
                    {ct.name}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>

          {netCommissionType !== "none" ? (
            <View style={styles.inputSection}>
              <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مبلغ العمولة</ThemedText>
              <TextInput
                style={styles.textInput}
                placeholder="0.00"
                placeholderTextColor="rgba(0,0,0,0.35)"
                value={netCommissionAmount}
                onChangeText={(t) => setNetCommissionAmount(formatAmountInput(t))}
                keyboardType="decimal-pad"
                textAlign="right"
              />
            </View>
          ) : null}

          {/* عمولة الوكيل من الشرائح (معلومة فقط) */}
          {selectedAgent && netAmountNum > 0 ? (
            <View style={[styles.infoBox, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}>
              <Feather name="info" size={14} color={theme.textSecondary} />
              <ThemedText type="small" style={{ color: theme.textSecondary, flex: 1 }}>
                {commInfo.commission > 0
                  ? `عمولة الوكيل (من الشرائح): ${formatCurrency(commInfo.commission, commInfo.commissionCurrency)}`
                  : "لا توجد شريحة عمولة للوكيل على هذا المبلغ"}
              </ThemedText>
            </View>
          ) : null}

          {/* ملاحظات */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>ملاحظات (اختياري)</ThemedText>
            <TextInput
              style={[styles.textInput, styles.notesInput]}
              placeholder="أضف ملاحظة..."
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={netNotes}
              onChangeText={setNetNotes}
              multiline
              numberOfLines={3}
              textAlign="right"
              textAlignVertical="top"
            />
          </View>

          {agents.length === 0 ? (
            <View style={[styles.infoBox, { backgroundColor: theme.warning + "15", borderColor: theme.warning + "30", marginBottom: Spacing.sm }]}>
              <Feather name="alert-circle" size={14} color={theme.warning} />
              <ThemedText type="small" style={{ color: theme.warning, flex: 1 }}>
                لم تضف وكلاء بعد - اذهب إلى الإعدادات لإضافتهم
              </ThemedText>
            </View>
          ) : null}
        </>
      ) : (
        /* ===== حقول الحوالات المحلية ===== */
        <>
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>التاريخ</ThemedText>
            <DatePickerField value={transactionDate} onChange={setTransactionDate} label="التاريخ" />
          </View>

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

          {isCash ? (
            <>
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
                <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مدينة الاستلام *</ThemedText>
                {cities.length > 0 ? (
                  <Pressable
                    onPress={() => setCityModalVisible(true)}
                    style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: theme.primary }]}
                  >
                    <View style={styles.accountSelectorContent}>
                      <Feather name="map-pin" size={20} color={theme.primary} />
                      {receivingCity ? (
                        <ThemedText type="body" style={{ color: "#1A1A1A" }}>{receivingCity}</ThemedText>
                      ) : (
                        <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر مدينة الاستلام...</ThemedText>
                      )}
                    </View>
                    <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
                  </Pressable>
                ) : (
                  <TextInput
                    style={styles.textInput}
                    placeholder="أدخل مدينة الاستلام"
                    placeholderTextColor="rgba(0,0,0,0.35)"
                    value={receivingCity}
                    onChangeText={setReceivingCity}
                    textAlign="right"
                  />
                )}
              </View>

              <View style={styles.inputSection}>
                <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>الحساب الدائن *</ThemedText>
                <Pressable
                  onPress={() => setCreditModalVisible(true)}
                  style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
                >
                  <View style={styles.accountSelectorContent}>
                    <Feather name="arrow-down-left" size={20} color={theme.success} />
                    {creditAccount ? (
                      <View>
                        <ThemedText type="body" style={{ color: "#1A1A1A" }}>{creditAccount.name}</ThemedText>
                        <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(creditAccount.type)}</ThemedText>
                      </View>
                    ) : (
                      <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب الدائن...</ThemedText>
                    )}
                  </View>
                  <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <View style={styles.inputSection}>
                <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>الحساب المدين (المرسل) *</ThemedText>
                <Pressable
                  onPress={() => setDebitModalVisible(true)}
                  style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
                >
                  <View style={styles.accountSelectorContent}>
                    <Feather name="arrow-up-right" size={20} color={theme.error} />
                    {debitAccount ? (
                      <View>
                        <ThemedText type="body" style={{ color: "#1A1A1A" }}>{debitAccount.name}</ThemedText>
                        <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(debitAccount.type)}</ThemedText>
                      </View>
                    ) : (
                      <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب المدين...</ThemedText>
                    )}
                  </View>
                  <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
                </Pressable>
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
                <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>الحساب الدائن (مسؤول التسليم) *</ThemedText>
                <Pressable
                  onPress={() => setCreditModalVisible(true)}
                  style={[styles.accountSelector, { backgroundColor: "#F8FAFA" }]}
                >
                  <View style={styles.accountSelectorContent}>
                    <Feather name="arrow-down-left" size={20} color={theme.success} />
                    {creditAccount ? (
                      <View>
                        <ThemedText type="body" style={{ color: "#1A1A1A" }}>{creditAccount.name}</ThemedText>
                        <ThemedText type="small" style={{ color: "rgba(0,0,0,0.5)" }}>{getAccountTypeName(creditAccount.type)}</ThemedText>
                      </View>
                    ) : (
                      <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر الحساب الدائن...</ThemedText>
                    )}
                  </View>
                  <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
                </Pressable>
              </View>

              <View style={styles.inputSection}>
                <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مدينة الاستلام *</ThemedText>
                {cities.length > 0 ? (
                  <Pressable
                    onPress={() => setCityModalVisible(true)}
                    style={[styles.accountSelector, { backgroundColor: "#F8FAFA", borderColor: theme.primary }]}
                  >
                    <View style={styles.accountSelectorContent}>
                      <Feather name="map-pin" size={20} color={theme.primary} />
                      {receivingCity ? (
                        <ThemedText type="body" style={{ color: "#1A1A1A" }}>{receivingCity}</ThemedText>
                      ) : (
                        <ThemedText type="body" style={{ color: "rgba(0,0,0,0.35)" }}>اختر مدينة الاستلام...</ThemedText>
                      )}
                    </View>
                    <Feather name="chevron-down" size={20} color="rgba(0,0,0,0.5)" />
                  </Pressable>
                ) : (
                  <TextInput
                    style={styles.textInput}
                    placeholder="أدخل مدينة الاستلام"
                    placeholderTextColor="rgba(0,0,0,0.35)"
                    value={receivingCity}
                    onChangeText={setReceivingCity}
                    textAlign="right"
                  />
                )}
              </View>
            </>
          )}

          {/* العمولة المحلية */}
          <View style={styles.inputSection}>
            <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>العمولة</ThemedText>
            <View style={styles.commissionTypeRow}>
              {COMMISSION_TYPES.map((ct) => (
                <Pressable
                  key={ct.code}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setCommissionType(ct.code as CommissionType);
                  }}
                  style={[styles.commissionTypeButton, {
                    backgroundColor: commissionType === ct.code
                      ? (ct.code === "earned" ? theme.success : ct.code === "paid" ? theme.error : theme.primary)
                      : theme.backgroundSecondary,
                  }]}
                >
                  <ThemedText type="small" style={{ color: commissionType === ct.code ? "#FFFFFF" : theme.textSecondary }}>
                    {ct.name}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </View>

          {commissionType !== "none" ? (
            <View style={styles.inputSection}>
              <ThemedText type="small" style={[styles.label, { color: "#3D5A55" }]}>مبلغ العمولة</ThemedText>
              <TextInput
                style={styles.textInput}
                placeholder="0.00"
                placeholderTextColor="rgba(0,0,0,0.35)"
                value={commissionAmount}
                onChangeText={(t) => setCommissionAmount(formatAmountInput(t))}
                keyboardType="decimal-pad"
                textAlign="right"
              />
            </View>
          ) : null}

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

          <View style={[styles.dueDateSection, { backgroundColor: theme.warning + "12", borderColor: theme.warning + "40" }]}>
            <View style={styles.dueDateHeader}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: Spacing.sm }}>
                <Feather name="bell" size={18} color={theme.warning} />
                <ThemedText type="body" style={{ color: theme.warning, fontWeight: "600" }}>تنبيه تاريخ الاستحقاق</ThemedText>
              </View>
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  if (dueDate) {
                    setDueDate(null);
                    setShowDueDatePicker(false);
                  } else {
                    setDueDate(new Date());
                    setShowDueDatePicker(true);
                  }
                }}
                style={[styles.dueDateToggle, { backgroundColor: dueDate ? theme.warning : theme.backgroundSecondary }]}
              >
                <ThemedText type="small" style={{ color: dueDate ? "#FFF" : theme.textSecondary }}>{dueDate ? "مفعّل" : "تفعيل"}</ThemedText>
              </Pressable>
            </View>
            {dueDate ? (
              <DatePickerField value={dueDate} onChange={setDueDate} label="تاريخ الاستحقاق" showTime />
            ) : null}
          </View>
        </>
      )}

      {/* ===== زر الإرسال ===== */}
      <Button onPress={handleSubmit} disabled={loading} style={styles.submitButton}>
        {loading
          ? (isNetwork ? "جاري الإرسال..." : "جاري الحفظ...")
          : isNetwork
            ? "إرسال الحوالة عبر الشبكة"
            : isEditing
              ? "حفظ التعديلات"
              : isIncoming
                ? "تسجيل الحوالة الواردة"
                : "تسجيل الحوالة الصادرة"}
      </Button>

      {/* ===== مودالات الحوالات المحلية ===== */}
      {renderAccountModal(debitModalVisible, () => setDebitModalVisible(false), setDebitAccount, debitAccount, "اختر الحساب المدين", accounts, creditAccount?.id)}
      {renderAccountModal(creditModalVisible, () => setCreditModalVisible(false), setCreditAccount, creditAccount, "اختر الحساب الدائن", accounts, debitAccount?.id)}

      <Modal visible={cityModalVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setCityModalVisible(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر مدينة الاستلام</ThemedText>
            <Pressable onPress={() => setCityModalVisible(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={cities}
            keyExtractor={(item) => item}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد مدن - أضف مدن من الإعدادات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setReceivingCity(item);
                  setCityModalVisible(false);
                }}
                style={[styles.accountItem, { backgroundColor: receivingCity === item ? theme.primary + "15" : theme.backgroundDefault, borderColor: receivingCity === item ? theme.primary : theme.border }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={18} color={receivingCity === item ? theme.primary : theme.textSecondary} />
                  <ThemedText type="body">{item}</ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>

      {/* ===== مودالات الشبكة ===== */}
      <Modal visible={showAgentModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowAgentModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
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
              <View style={styles.emptyAccounts}>
                <ThemedText type="body" style={{ color: theme.textSecondary, textAlign: "center" }}>
                  لا يوجد وكلاء - أضف وكلاء من الإعدادات
                </ThemedText>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedAgent(item);
                  setShowAgentModal(false);
                }}
                style={[styles.accountItem, {
                  backgroundColor: selectedAgent?.id === item.id ? theme.primary + "15" : theme.backgroundDefault,
                  borderColor: selectedAgent?.id === item.id ? theme.primary : theme.border,
                }]}
              >
                <View style={styles.accountSelectorContent}>
                  <View style={[styles.agentIcon, { backgroundColor: theme.primary + "20" }]}>
                    <Feather name="users" size={18} color={theme.primary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.peerId}</ThemedText>
                    {item.city ? <ThemedText type="small" style={{ color: theme.textSecondary }}>{item.city}</ThemedText> : null}
                  </View>
                  {selectedAgent?.id === item.id ? <Feather name="check" size={20} color={theme.primary} /> : null}
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>

      <Modal visible={showNetCityModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowNetCityModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر المدينة</ThemedText>
            <Pressable onPress={() => setShowNetCityModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <FlatList
            data={cities}
            keyExtractor={(item) => item}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => { setNetReceivingCity(item); setShowNetCityModal(false); }}
                style={[styles.accountItem, {
                  backgroundColor: netReceivingCity === item ? theme.primary + "15" : theme.backgroundDefault,
                  borderColor: netReceivingCity === item ? theme.primary : theme.border,
                }]}
              >
                <View style={styles.accountSelectorContent}>
                  <Feather name="map-pin" size={18} color={netReceivingCity === item ? theme.primary : theme.textSecondary} />
                  <ThemedText type="body">{item}</ThemedText>
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>

      <Modal visible={showNetAccountModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowNetAccountModal(false)}>
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">اختر حساب المرسل</ThemedText>
            <Pressable onPress={() => setShowNetAccountModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>
          <View style={styles.searchContainer}>
            <Feather name="search" size={18} color={theme.textSecondary} />
            <TextInput
              style={[styles.searchInput, { color: theme.text }]}
              placeholder="بحث..."
              placeholderTextColor="rgba(0,0,0,0.35)"
              value={netAccountSearch}
              onChangeText={setNetAccountSearch}
              textAlign="right"
            />
          </View>
          <FlatList
            data={netFilteredAccounts}
            keyExtractor={(item) => item.id}
            contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: insets.bottom + Spacing.xl }}
            ListEmptyComponent={<View style={styles.emptyAccounts}><ThemedText type="body" style={{ color: theme.textSecondary }}>لا توجد حسابات</ThemedText></View>}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setNetDebitAccount(item);
                  setShowNetAccountModal(false);
                }}
                style={[styles.accountItem, {
                  backgroundColor: netDebitAccount?.id === item.id ? theme.success + "15" : theme.backgroundDefault,
                  borderColor: netDebitAccount?.id === item.id ? theme.success : theme.border,
                }]}
              >
                <View style={styles.accountItemContent}>
                  <View>
                    <ThemedText type="h4">{item.name}</ThemedText>
                    <ThemedText type="small" style={{ color: theme.textSecondary }}>{getAccountTypeName(item.type)}</ThemedText>
                  </View>
                  {netDebitAccount?.id === item.id ? <Feather name="check" size={20} color={theme.success} /> : null}
                </View>
              </Pressable>
            )}
          />
        </View>
      </Modal>

    </KeyboardAwareScrollViewCompat>
    <SubscriptionModal visible={showModal} onClose={closeModal} onActivated={refresh} isTrialExceeded={status.isTrialExceeded} isExpired={status.isExpired} operationCount={status.operationCount} trialLimit={status.trialLimit} />
    <TransactionReceipt
      visible={receiptData !== null}
      data={receiptData}
      onClose={() => { setReceiptData(null); navigation.goBack(); }}
      onDetails={() => {
        const tx = receiptData?.transaction;
        setReceiptData(null);
        if (tx) navigation.navigate("TransactionDetails", { transaction: tx });
        else navigation.goBack();
      }}
    />
    <NetworkTransferReceipt
      visible={networkReceiptData !== null}
      data={networkReceiptData}
      onClose={() => { setNetworkReceiptData(null); navigation.goBack(); }}
    />
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  typeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  typeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg },
  modeSelector: { flexDirection: "row", gap: Spacing.sm, marginBottom: Spacing.md },
  modeButton: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: Spacing.sm, paddingVertical: Spacing.sm, paddingHorizontal: Spacing.md, borderRadius: BorderRadius.lg },
  amountSection: { marginBottom: Spacing.xs },
  label: { marginBottom: 2 },
  amountInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, backgroundColor: "#F8FAFA" },
  amountText: { fontSize: 26, fontWeight: "700", color: "#1A1A1A" },
  inputSection: { marginBottom: Spacing.xs },
  textInput: { borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3", paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 14, height: 40, color: "#1A1A1A", backgroundColor: "#F8FAFA" },
  notesInput: { minHeight: 80, height: undefined },
  dueDateSection: { borderRadius: BorderRadius.lg, borderWidth: 1, padding: Spacing.md, marginBottom: Spacing.md },
  dueDateHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm },
  dueDateToggle: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.md },
  accountSelector: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: Spacing.lg, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: "#DDE5E3" },
  accountSelectorContent: { flexDirection: "row", alignItems: "center", gap: Spacing.md, flex: 1 },
  commissionTypeRow: { flexDirection: "row", gap: Spacing.sm },
  commissionTypeButton: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, alignItems: "center" },
  submitButton: { marginTop: Spacing.lg },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  accountItem: { padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1, marginBottom: Spacing.sm },
  accountItemContent: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  emptyAccounts: { padding: Spacing.xl, alignItems: "center" },
  searchContainer: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.lg, paddingBottom: Spacing.md },
  searchInput: { flex: 1, fontSize: 16 },
  infoBox: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, marginBottom: Spacing.md },
  agentIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
});
