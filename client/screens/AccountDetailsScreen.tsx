import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, Modal, Platform, ScrollView, useWindowDimensions, TextInput } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp, useFocusEffect, useNavigation } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Feather } from "@expo/vector-icons";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { ThemedText } from "@/components/ThemedText";
import { EmptyState } from "@/components/EmptyState";
import { Button } from "@/components/Button";
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getTransactionTypeName, getCurrencySymbol } from "@/types/transaction";
import { getTransactionsForAccount, getAccountById, getCommissionsForAccount, getSettings, recalculateAllBalances } from "@/lib/storage";
import { GradientBackground } from "@/components/GradientBackground";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type AccountDetailsRouteProp = RouteProp<RootStackParamList, "AccountDetails">;
type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

interface StatementEntry {
  id: string;
  date: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
  transaction?: Transaction;
  commission?: Commission;
  isCancelled?: boolean;
  isOpeningBalance?: boolean;
}

// ── أسماء الأنواع للشارة ──
const TX_TYPE_LABELS_MAP: Record<string, string> = {
  transfer: "حوالة واردة",
  outgoing_transfer: "حوالة صادرة",
  bank_deposit: "إيداع بنكي",
  journal_entry: "قيد مزدوج",
  accounting_entry: "قيد محاسبي",
  receipt: "قبض",
  payment: "صرف",
  currency_exchange: "صرف عملات",
  exchange: "صرف عملات",
};

// بادئات الأنواع للاقتطاع من التفاصيل (الأطول أولاً)
const TYPE_PREFIXES_TO_STRIP = [
  "حوالة واردة نقدي - ",
  "حوالة صادرة نقدي - ",
  "إيداع بنكي نقدي - ",
  "صرف عملات نقدي - ",
  "حوالة واردة نقدي",
  "حوالة صادرة نقدي",
  "إيداع بنكي نقدي",
  "حوالة واردة",
  "حوالة صادرة",
  "إيداع بنكي",
  "قيد مزدوج",
  "قبض",
  "صرف",
  "صرف عملات نقدي",
  "صرف عملات",
  "بيع/شراء عملات",
];

function getEntryTypeBadge(item: StatementEntry): string {
  if (item.isOpeningBalance) return "رصيد سابق";
  if (item.commission) return "عمولة";
  if (!item.transaction) return "-";
  const t = item.transaction;
  if (t.type === "accounting_entry") {
    return t.entryNumber ? `قيد #${t.entryNumber}` : "قيد محاسبي";
  }
  return TX_TYPE_LABELS_MAP[t.type] || t.type;
}

function getEntryCleanDesc(item: StatementEntry): string {
  const raw = item.description;
  if (item.isOpeningBalance) return "";
  if (item.commission) {
    // احتفظ بـ "محصلة" أو "مدفوعة" مع بقية التفاصيل
    return raw.replace(/^عمولة\s+/, "").trim();
  }
  // اقتطاع بادئة النوع
  for (const prefix of TYPE_PREFIXES_TO_STRIP) {
    if (raw.startsWith(prefix)) {
      const rest = raw.slice(prefix.length).replace(/^[\s→←\-]+/, "").trim();
      return rest || raw;
    }
  }
  // لقيود محاسبية بأرقام: "قيد محاسبي #5 قيد افتتاحي" → "#5 قيد افتتاحي"
  const acctMatch = raw.match(/^قيد محاسبي\s*#?\d*\s*/);
  if (acctMatch) {
    const rest = raw.slice(acctMatch[0].length).trim();
    return rest || raw;
  }
  return raw;
}

export default function AccountDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const route = useRoute<AccountDetailsRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const { account: initialAccount, initialCurrency } = route.params;

  const [account, setAccount] = useState<Account>(initialAccount);
  const [allStatements, setAllStatements] = useState<StatementEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>([initialCurrency || initialAccount.currency]);
  
  const [selectedCurrency, setSelectedCurrency] = useState<string>(initialCurrency || initialAccount.currency);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [reconciledIds, setReconciledIds] = useState<Set<string>>(new Set());
  const [reconcileConfirm, setReconcileConfirm] = useState<{ id: string; isReconciled: boolean } | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const reconciliationKey = `reconciled_${initialAccount.id}`;

  const loadReconciled = useCallback(async () => {
    try {
      const stored = await AsyncStorage.getItem(reconciliationKey);
      if (stored) {
        setReconciledIds(new Set(JSON.parse(stored)));
      }
    } catch {}
  }, [reconciliationKey]);

  const toggleReconciled = useCallback((entryId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const isReconciled = reconciledIds.has(entryId);
    setReconcileConfirm({ id: entryId, isReconciled });
  }, [reconciledIds]);

  const confirmReconcile = useCallback(() => {
    if (!reconcileConfirm) return;
    const { id } = reconcileConfirm;
    setReconciledIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      AsyncStorage.setItem(reconciliationKey, JSON.stringify([...next]));
      return next;
    });
    setReconcileConfirm(null);
  }, [reconcileConfirm, reconciliationKey]);

  const loadData = useCallback(async () => {
    await recalculateAllBalances();
    const [updatedAccount, rawTxns, comms, settings] = await Promise.all([
      getAccountById(initialAccount.id),
      getTransactionsForAccount(initialAccount.id),
      getCommissionsForAccount(initialAccount.id),
      getSettings(),
    ]);
    
    if (updatedAccount) setAccount(updatedAccount);

    // لحسابات العمولات: نستثني قيود الإقفال من كشف الحساب (تؤثر فقط على حساب الأرباح والخسائر)
    const isCommissionAccount =
      initialAccount.systemType === "commission_earned" ||
      initialAccount.systemType === "commission_paid" ||
      initialAccount.id === "sys_commission_earned" ||
      initialAccount.id === "sys_commission_paid";
    const txns = isCommissionAccount
      ? rawTxns.filter(
          (t) => {
            if (t.isClosingEntry === true) return false;
            if (t.notes?.includes("\u0625\u0642\u0641\u0627\u0644 \u0627\u0644\u0645\u0635\u0627\u0631\u064a\u0641 \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062d")) return false;
            // استثناء journal_entry التي فيها سطور عمولة — قيود قديمة خاطئة
            if (t.type === "journal_entry" && t.journalLines?.some(l =>
              l.accountId === "sys_commission_earned" || l.accountId === "sys_commission_paid" ||
              l.accountId === initialAccount.id
            )) return false;
            return true;
          }
        )
      : rawTxns;
    const currencies = settings.activeCurrencies || [initialAccount.currency];
    setActiveCurrencies(currencies);
    
    const allEntries: { type: 'transaction' | 'commission'; data: Transaction | Commission; date: Date }[] = [];
    
    txns.forEach((t) => {
      allEntries.push({ type: 'transaction', data: t, date: new Date(t.createdAt) });
    });
    
    const embeddedCommissionTxnIds = new Set(
      txns.filter(t => (t.type === "accounting_entry" || t.type === "journal_entry") && t.journalLines && t.journalLines.length > 0).map(t => t.id)
    );
    // خريطة المعاملات: للحصول على تاريخ ورقم مرجع المعاملة الأم
    const txnMap = new Map(txns.map(t => [t.id, t]));
    comms.filter((c) => c.status === "completed" && !embeddedCommissionTxnIds.has(c.transactionId || "")).forEach((c) => {
      const parentTxn = c.transactionId ? txnMap.get(c.transactionId) : undefined;
      // العمولة تأخذ نفس تاريخ المعاملة الأم لتظهر مجاورة لها في الكشف
      const commDate = parentTxn ? new Date(parentTxn.createdAt) : new Date(c.createdAt);
      allEntries.push({ type: 'commission', data: c, date: commDate });
    });

    // ترتيب: الأقدم أولاً — عند تساوي التاريخ المعاملة تأتي قبل العمولة
    // (بعد الـ reverse: العمولة تظهر فوق المعاملة في الكشف)
    allEntries.sort((a, b) => {
      const diff = a.date.getTime() - b.date.getTime();
      if (diff !== 0) return diff;
      if (a.type === 'transaction' && b.type === 'commission') return -1;
      if (a.type === 'commission' && b.type === 'transaction') return 1;
      return 0;
    });

    let runningBalance = 0;
    const entries: StatementEntry[] = allEntries.flatMap((entry) => {
      const results: StatementEntry[] = [];

      if (entry.type === 'transaction') {
        const t = entry.data as Transaction;
        let debit = 0;
        let credit = 0;
        let description = getTransactionTypeName(t.type);

        if (t.type === "currency_exchange") {
          const cancelled = t.status === "cancelled";
          const isSell = t.notes?.includes("بيع");
          const isBuy = t.notes?.includes("شراء");
          const isCashExchange = t.notes?.includes("نقدي");
          const isClientAccount = t.accountId === initialAccount.id;
          const isTradingAccount = t.toAccountId === initialAccount.id || initialAccount.id === "sys_currency_trading";
          const isCashBoxExchange = initialAccount.id === "sys_cash_box" && isCashExchange;
          
          if (isCashBoxExchange) {
            if (isSell) {
              // بيع: التداول مدين بالعملة → الصندوق دائن بالعملة
              credit = t.amount;
              description = `صرف عملات نقدي - بيع ${t.currency}`;
            } else if (isBuy) {
              // شراء: التداول دائن بالعملة → الصندوق مدين بالعملة
              debit = t.amount;
              description = `صرف عملات نقدي - شراء ${t.currency}`;
            }
            
            if (!cancelled) {
              runningBalance = runningBalance - debit + credit;
            }
            
            results.push({
              id: t.id + "-foreign",
              date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }),
              description: cancelled ? `${description} (ملغية)` : description,
              debit,
              credit,
              balance: runningBalance,
              transaction: { ...t, currency: t.currency },
              isCancelled: cancelled,
            });
            
            if (t.toAmount && t.toAmount > 0) {
              let iqd_debit = 0;
              let iqd_credit = 0;
              let iqd_description = "";
              
              if (isSell) {
                // بيع: التداول دائن بالدينار → الصندوق مدين بالدينار
                iqd_debit = t.toAmount;
                iqd_description = `صرف عملات نقدي - مقابل بيع ${t.currency} (${t.toCurrency})`;
              } else if (isBuy) {
                // شراء: التداول مدين بالدينار → الصندوق دائن بالدينار
                iqd_credit = t.toAmount;
                iqd_description = `صرف عملات نقدي - مقابل شراء ${t.currency} (${t.toCurrency})`;
              }
              
              if (!cancelled) {
                runningBalance = runningBalance - iqd_debit + iqd_credit;
              }
              
              results.push({
                id: t.id + "-iqd",
                date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }),
                description: cancelled ? `${iqd_description} (ملغية)` : iqd_description,
                debit: iqd_debit,
                credit: iqd_credit,
                balance: runningBalance,
                transaction: { ...t, currency: t.toCurrency || "IQD", amount: t.toAmount },
                isCancelled: cancelled,
              });
            }
            
            return results;
          } else if (isClientAccount) {
            if (isSell) {
              credit = t.amount;
              description = `صرف عملات - بيع ${t.currency}`;
            } else if (isBuy) {
              debit = t.amount;
              description = `صرف عملات - شراء ${t.currency}`;
            }
            
            if (!cancelled) {
              runningBalance = runningBalance - debit + credit;
            }
            
            results.push({
              id: t.id + "-foreign",
              date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }),
              description: cancelled ? `${description} (ملغية)` : description,
              debit,
              credit,
              balance: runningBalance,
              transaction: { ...t, currency: t.currency },
              isCancelled: cancelled,
            });
            
            if (t.toAmount && t.toAmount > 0) {
              let iqd_debit = 0;
              let iqd_credit = 0;
              let iqd_description = "";
              
              if (isSell) {
                iqd_debit = t.toAmount;
                iqd_description = `صرف عملات - مقابل بيع ${t.currency} (${t.toCurrency})`;
              } else if (isBuy) {
                iqd_credit = t.toAmount;
                iqd_description = `صرف عملات - مقابل شراء ${t.currency} (${t.toCurrency})`;
              }
              
              if (!cancelled) {
                runningBalance = runningBalance - iqd_debit + iqd_credit;
              }
              
              results.push({
                id: t.id + "-iqd",
                date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }),
                description: cancelled ? `${iqd_description} (ملغية)` : iqd_description,
                debit: iqd_debit,
                credit: iqd_credit,
                balance: runningBalance,
                transaction: { ...t, currency: t.toCurrency || "IQD", amount: t.toAmount },
                isCancelled: cancelled,
              });
            }
          } else if (isTradingAccount) {
            if (isSell) {
              debit = t.amount;
              description = `صرف عملات - بيع ${t.currency}`;
            } else if (isBuy) {
              credit = t.amount;
              description = `صرف عملات - شراء ${t.currency}`;
            }
            
            if (!cancelled) {
              runningBalance = runningBalance - debit + credit;
            }
            
            results.push({
              id: t.id + "-foreign",
              date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }),
              description: cancelled ? `${description} (ملغية)` : description,
              debit,
              credit,
              balance: runningBalance,
              transaction: { ...t, currency: t.currency },
              isCancelled: cancelled,
            });
            
            if (t.toAmount && t.toAmount > 0) {
              let iqd_debit = 0;
              let iqd_credit = 0;
              let iqd_description = "";
              
              if (isSell) {
                iqd_credit = t.toAmount;
                iqd_description = `صرف عملات - مقابل بيع ${t.currency} (${t.toCurrency})`;
              } else if (isBuy) {
                iqd_debit = t.toAmount;
                iqd_description = `صرف عملات - مقابل شراء ${t.currency} (${t.toCurrency})`;
              }
              
              if (!cancelled) {
                runningBalance = runningBalance - iqd_debit + iqd_credit;
              }
              
              results.push({
                id: t.id + "-iqd",
                date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                  year: "numeric",
                  month: "2-digit",
                  day: "2-digit",
                }),
                description: cancelled ? `${iqd_description} (ملغية)` : iqd_description,
                debit: iqd_debit,
                credit: iqd_credit,
                balance: runningBalance,
                transaction: { ...t, currency: t.toCurrency || "IQD", amount: t.toAmount },
                isCancelled: cancelled,
              });
            }
          }
          
          return results;
        }

        if ((t.type === "accounting_entry" || (t.type === "journal_entry" && t.journalLines && t.journalLines.length > 0)) && t.journalLines) {
          const cancelled = t.status === "cancelled";
          const isAccounting = t.type === "accounting_entry";
          const accountLines = t.journalLines.filter(l => l.accountId === initialAccount.id);
          for (const line of accountLines) {
            if (!cancelled) {
              runningBalance = runningBalance + line.credit - line.debit;
            }
            const prefix = isAccounting ? `قيد محاسبي #${t.entryNumber || ""}` : "قيد مزدوج";
            results.push({
              id: t.id + "-" + line.accountId + "-" + line.description,
              date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }),
              description: cancelled ? `${prefix} ${line.description || t.notes || ""} (ملغية)` : `${prefix} ${line.description || t.notes || ""}`,
              debit: line.debit,
              credit: line.credit,
              balance: runningBalance,
              transaction: t,
              isCancelled: cancelled,
            });
          }
          return results;
        }

        if (t.type === "receipt") {
          if (t.accountId === initialAccount.id) {
            credit = t.amount;
            description += ` ← ${t.toAccountName || "الصندوق"}`;
          } else if (t.toAccountId === initialAccount.id) {
            debit = t.amount;
            if (t.accountName) description += ` ← ${t.accountName}`;
          }
        } else if (t.type === "payment") {
          if (t.accountId === initialAccount.id) {
            credit = t.amount;
            description += ` → ${t.toAccountName}`;
          } else if (t.toAccountId === initialAccount.id) {
            debit = t.amount;
            if (t.accountName) description += ` ← ${t.accountName || "الصندوق"}`;
          }
        } else {
          const isCashTx = t.senderName && !t.accountId;
          const isCashBoxView = initialAccount.id === "sys_cash_box";

          if (isCashBoxView && isCashTx && (t.type === "transfer" || t.type === "outgoing_transfer")) {
            if (t.type === "transfer") {
              // واردة: ندفع من الصندوق → دائن
              credit = t.amount;
              description = `حوالة واردة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`;
            } else {
              // صادرة: نستلم نقد بالصندوق → مدين
              debit = t.amount;
              description = `حوالة صادرة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`;
            }
            if (t.toAccountName) description += ` (${t.toAccountName})`;
          } else if (isCashBoxView && isCashTx && t.type === "bank_deposit") {
            // إيداع نقدي: الصندوق مدين (عليه)
            debit = t.amount;
            description = `إيداع بنكي نقدي - ${t.toAccountName || t.bankName || ""}`;
          } else if (!isCashBoxView && isCashTx && t.type === "bank_deposit" && t.toAccountId === initialAccount.id) {
            // إيداع نقدي: البنك دائن (له)
            credit = t.amount;
            description = `إيداع بنكي نقدي - ${t.senderName || ""}`;
          } else if (t.accountId === initialAccount.id) {
            debit = t.amount;
            if (t.toAccountName) description += ` → ${t.toAccountName}`;
            if (t.beneficiaryName) description += ` (${t.beneficiaryName})`;
          } else if (t.toAccountId === initialAccount.id) {
            if (isCashTx && (t.type === "transfer" || t.type === "outgoing_transfer")) {
              if (t.type === "transfer") {
                // واردة: المسؤول استلم نقد ليسلم → مدين
                debit = t.amount;
                description = `حوالة واردة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`;
              } else {
                // صادرة: المسؤول عليه تسليم → دائن
                credit = t.amount;
                description = `حوالة صادرة نقدي - ${t.senderName} → ${t.beneficiaryName || ""}`;
              }
            } else {
              credit = t.amount;
              if (t.accountName) description += ` ← ${t.accountName}`;
              else if (t.senderName) description += ` ← ${t.senderName}`;
            }
          }
        }

        const cancelled = t.status === "cancelled";
        if (!cancelled) {
          runningBalance = runningBalance - debit + credit;
        }

        return [{
          id: t.id,
          date: new Date(t.createdAt).toLocaleDateString("en-GB", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }),
          description: cancelled ? `${description} (ملغية)` : description,
          debit,
          credit,
          balance: runningBalance,
          transaction: t,
          isCancelled: cancelled,
        }];
      } else {
        const c = entry.data as Commission;
        let debit = 0;
        let credit = 0;
        let description = "";

        // رقم القيد المرجعي من المعاملة الأم
        const parentTxnRef = c.transactionId ? txnMap.get(c.transactionId) : undefined;
        const refSuffix = parentTxnRef?.entryNumber
          ? ` #${parentTxnRef.entryNumber}`
          : parentTxnRef
          ? ` - ${getTransactionTypeName(parentTxnRef.type)}`
          : "";
        
        if (c.accountId === initialAccount.id) {
          if (c.type === "earned") {
            debit = c.amount;
            description = `عمولة محصلة${refSuffix}`;
          } else {
            credit = c.amount;
            description = `عمولة مدفوعة${refSuffix}`;
          }
        } else if (c.commissionAccountId === initialAccount.id) {
          if (c.type === "earned") {
            credit = c.amount;
          } else {
            debit = c.amount;
          }
          description = c.type === "earned" ? "عمولة محققة" : "عمولة مدفوعة";
          if (c.accountName) description += ` - ${c.accountName}`;
          if (refSuffix) description += refSuffix;
        }

        runningBalance = runningBalance - debit + credit;

        return [{
          id: c.id,
          date: entry.date.toLocaleDateString("en-GB", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
          }),
          description,
          debit,
          credit,
          balance: runningBalance,
          commission: c,
        }];
      }
    });

    const reversedEntries = entries.reverse();
    setAllStatements(reversedEntries);

    // انتقل تلقائياً للعملة التي بها معاملات إذا العملة الحالية لا توجد بها معاملات
    setSelectedCurrency(prev => {
      const hasCurrent = reversedEntries.some(s => {
        if (s.transaction) return s.transaction.currency === prev;
        if (s.commission) return s.commission.currency === prev;
        return false;
      });
      if (hasCurrent) return prev;
      // ابحث عن أول عملة بها معاملات
      const currencyCount: Record<string, number> = {};
      reversedEntries.forEach(s => {
        const c = s.transaction?.currency || s.commission?.currency;
        if (c) currencyCount[c] = (currencyCount[c] || 0) + 1;
      });
      const bestCurrency = Object.entries(currencyCount).sort((a, b) => b[1] - a[1])[0]?.[0];
      return bestCurrency || prev;
    });
  }, [initialAccount.id]);

  const filteredStatements = useMemo(() => {
    // دالة مساعدة لاستخراج تاريخ القيد للمقارنة
    const getEntryDate = (s: StatementEntry): Date =>
      s.transaction
        ? new Date(s.transaction.createdAt)
        : s.commission
        ? new Date(s.commission.createdAt)
        : new Date();

    // فلترة أولاً بالعملة فقط (لحساب الرصيد السابق الصحيح)
    let byCurrency = allStatements;
    if (selectedCurrency) {
      byCurrency = byCurrency.filter((s) => {
        if (s.transaction) return s.transaction.currency === selectedCurrency;
        if (s.commission) return s.commission.currency === selectedCurrency;
        return true;
      });
    }

    // حساب الرصيد السابق (كل القيود قبل تاريخ البداية)
    let openingBalance = 0;
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      byCurrency.forEach((s) => {
        if (getEntryDate(s) < start) {
          openingBalance = openingBalance - s.debit + s.credit;
        }
      });
    }

    // فلترة بنطاق التاريخ
    let filtered = byCurrency;
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      filtered = filtered.filter((s) => getEntryDate(s) >= start);
    }
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter((s) => getEntryDate(s) <= end);
    }

    // فلترة بنوع المعاملة
    if (selectedTypes.length > 0) {
      filtered = filtered.filter((s) => {
        if (s.transaction) return selectedTypes.includes(s.transaction.type);
        if (s.commission) return selectedTypes.includes("commission");
        return true;
      });
    }

    // إعادة حساب الرصيد الجاري بدءاً من الرصيد السابق
    const chronological = [...filtered].reverse();
    let runningBal = openingBalance;
    const recalculated = chronological.map((s) => {
      runningBal = runningBal - s.debit + s.credit;
      return { ...s, balance: runningBal };
    });

    let result = recalculated.reverse();

    // فلترة نصية (بحث في التفاصيل والتاريخ والمبالغ)
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter((s) => {
        const desc = (s.description || "").toLowerCase();
        const cleanDesc = getEntryCleanDesc(s).toLowerCase();
        const date = (s.date || "").toLowerCase();
        const debit = s.debit > 0 ? s.debit.toLocaleString("en-US") : "";
        const credit = s.credit > 0 ? s.credit.toLocaleString("en-US") : "";
        return (
          desc.includes(q) ||
          cleanDesc.includes(q) ||
          date.includes(q) ||
          debit.includes(q) ||
          credit.includes(q)
        );
      });
    }

    // إضافة سطر "رصيد سابق" في نهاية القائمة (أسفل القائمة لأن الترتيب أحدث أولاً)
    if (startDate) {
      const prevDayDate = new Date(startDate);
      prevDayDate.setDate(prevDayDate.getDate() - 1);
      const openingRow: StatementEntry = {
        id: "opening-balance",
        date: prevDayDate.toLocaleDateString("en-GB", {
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }),
        description: "رصيد سابق",
        debit: 0,
        credit: 0,
        balance: openingBalance,
        isOpeningBalance: true,
      };
      result.push(openingRow);
    }

    return result;
  }, [allStatements, selectedCurrency, startDate, endDate, selectedTypes, searchQuery]);

  // Calculate balances per currency from all statements (not filtered)
  const calculatedBalances = useMemo(() => {
    const balances: Record<string, number> = {};
    
    // Process statements in chronological order (oldest first)
    const chronological = [...allStatements].reverse();
    
    chronological.forEach(s => {
      const currency = s.transaction?.currency || s.commission?.currency || selectedCurrency;
      if (!balances[currency]) balances[currency] = 0;
      balances[currency] = balances[currency] - s.debit + s.credit;
    });
    
    return balances;
  }, [allStatements, selectedCurrency]);

  // رصيد رأس الكشف يأتي من آخر رصيد جاري في الكشف — نفس مصدر القائمة
  const selectedCurrencyBalance = useMemo(() => {
    if (filteredStatements.length > 0) return filteredStatements[0].balance;
    if (calculatedBalances[selectedCurrency] !== undefined) return calculatedBalances[selectedCurrency];
    return 0;
  }, [filteredStatements, calculatedBalances, selectedCurrency]);

  const buildStatementHtml = async () => {
    const settings = await getSettings();
    const company = settings.company;

    const TX_TYPE_LABELS: Record<string, string> = {
      transfer: "حوالة واردة",
      outgoing_transfer: "حوالة صادرة",
      bank_deposit: "إيداع بنكي",
      journal_entry: "قيد مزدوج",
      accounting_entry: "قيد محاسبي",
      receipt: "قبض",
      payment: "صرف",
      currency_exchange: "صرف عملات",
    };

    const HEADER_COLOR = "#39ABB3";
    const currentDate = new Date().toLocaleDateString("en-GB");
    const startDateStr = startDate ? startDate.toLocaleDateString("en-GB") : null;
    const endDateStr = endDate ? endDate.toLocaleDateString("en-GB") : null;

    // ترتيب الصفوف من الأقدم إلى الأحدث في PDF
    const pdfRows = [...filteredStatements].reverse();

    // تاريخ أول قيد تلقائياً إذا لم يحدد المستخدم فترة
    const firstRealEntry = pdfRows.find(s => !s.isOpeningBalance);
    const autoStartDate = firstRealEntry
      ? (firstRealEntry.transaction
          ? new Date(firstRealEntry.transaction.createdAt).toLocaleDateString("en-GB")
          : firstRealEntry.commission
            ? new Date(firstRealEntry.commission.createdAt).toLocaleDateString("en-GB")
            : currentDate)
      : currentDate;
    const displayStartDate = startDateStr || autoStartDate;
    const displayEndDate = endDateStr || currentDate;

    const getDateTime = (s: StatementEntry) => {
      const d = s.transaction ? new Date(s.transaction.createdAt) : s.commission ? new Date(s.commission.createdAt) : new Date();
      return `${d.toLocaleDateString("en-GB")}<br/><span style="font-size:10px;color:#94a3b8">${d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>`;
    };

    // ألوان شارات أنواع الحركات في الـ PDF
    const PDF_BADGE_COLORS: Record<string, { bg: string; color: string }> = {
      "حوالة واردة":  { bg: "#EEF2FF", color: "#4338CA" },
      "حوالة صادرة": { bg: "#FFF1F2", color: "#BE123C" },
      "إيداع بنكي":  { bg: "#F0FDFA", color: "#0F766E" },
      "قيد مزدوج":  { bg: "#F5F3FF", color: "#6D28D9" },
      "قيد محاسبي": { bg: "#F5F3FF", color: "#6D28D9" },
      "قبض":         { bg: "#EFF6FF", color: "#1D4ED8" },
      "صرف":         { bg: "#FFF7ED", color: "#C2410C" },
      "صرف عملات":  { bg: "#FEF9C3", color: "#92400E" },
      "عمولة":       { bg: "#D1FAE5", color: "#065F46" },
      "رصيد سابق":  { bg: "#DBEAFE", color: "#1D4ED8" },
    };
    const getPdfBadgeHtml = (label: string, isCancelled: boolean = false): string => {
      const c = PDF_BADGE_COLORS[label] || { bg: "#ecfdf5", color: "#065f46" };
      const cancelledTag = isCancelled ? ` <em style="color:#dc2626;font-style:normal;font-size:9.5px">(ملغية)</em>` : "";
      return `<span style="display:inline-block;background:${c.bg};color:${c.color};border-radius:10px;padding:2px 7px;font-size:10px;font-weight:700;white-space:nowrap">${label}</span>${cancelledTag}`;
    };
    const getPdfTypeLabel = (s: StatementEntry): string => {
      if (s.isOpeningBalance) return "رصيد سابق";
      if (s.commission) return "عمولة";
      if (!s.transaction) return "-";
      const t = s.transaction;
      if (t.type === "accounting_entry") return t.entryNumber ? `قيد #${t.entryNumber}` : "قيد محاسبي";
      return TX_TYPE_LABELS[t.type] || t.type;
    };

    let rowIndex = 0;
    const rows = pdfRows.map((s) => {
      const balanceColor = s.balance < 0 ? "#dc2626" : s.balance > 0 ? "#15803d" : "#374151";
      const typeLabel = getPdfTypeLabel(s);
      if (s.isOpeningBalance) {
        return `
        <tr class="opening-row">
          <td class="c">-</td>
          <td class="c sm">${s.date}</td>
          <td class="c">${getPdfBadgeHtml("رصيد سابق")}</td>
          <td class="c muted">-</td>
          <td class="c muted">-</td>
          <td class="c bold" style="color:${balanceColor}">${s.balance.toLocaleString("en-US")}</td>
          <td class="r sm muted">-</td>
        </tr>`;
      }
      rowIndex++;
      const isCancelled = s.isCancelled;
      return `
        <tr class="${isCancelled ? "cancelled-row" : ""}">
          <td class="c muted sm">${rowIndex}</td>
          <td class="c sm">${getDateTime(s)}</td>
          <td class="c">${getPdfBadgeHtml(typeLabel, isCancelled)}</td>
          <td class="c bold" style="color:#15803d">${s.credit > 0 ? s.credit.toLocaleString("en-US") : '<span class="muted">-</span>'}</td>
          <td class="c bold" style="color:#dc2626">${s.debit > 0 ? s.debit.toLocaleString("en-US") : '<span class="muted">-</span>'}</td>
          <td class="c bold" style="color:${balanceColor}">${s.balance.toLocaleString("en-US")}</td>
          <td class="r sm" style="color:#374151;padding-right:8px">${getEntryCleanDesc(s) || "-"}</td>
        </tr>`;
    }).join("");

    const txnOnly = filteredStatements.filter(s => !s.isOpeningBalance);
    const totalDebit = txnOnly.reduce((sum, s) => sum + s.debit, 0);
    const totalCredit = txnOnly.reduce((sum, s) => sum + s.credit, 0);
    const finalBalance = selectedCurrencyBalance;
    const finalBalanceColor = finalBalance < 0 ? "#dc2626" : finalBalance > 0 ? "#15803d" : "#374151";

    return `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8"/>
        <meta name="viewport" content="width=device-width,initial-scale=1.0"/>
        <style>
          *{margin:0;padding:0;box-sizing:border-box}
          @page{margin:8mm 10mm;size:A4}
          body{font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;background:#fff;font-size:12px;color:#1e293b;-webkit-print-color-adjust:exact;print-color-adjust:exact}

          /* ── HEADER ── */
          .top-header{display:flex;justify-content:space-between;align-items:center;padding:13px 18px;background:linear-gradient(135deg,#064e3b 0%,#065f46 55%,#047857 100%);color:#fff}
          .company-block{flex:1;text-align:right}
          .company-name{font-size:20px;font-weight:800;letter-spacing:.3px}
          .company-sub{font-size:11px;opacity:.85;margin-top:3px}
          .logo-block{flex-shrink:0;margin-right:14px}
          .logo-block img{max-height:60px;max-width:85px;mix-blend-mode:luminosity;opacity:.95}
          .logo-placeholder{width:48px;height:48px;background:rgba(255,255,255,.2);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:bold}

          /* ── DOC TITLE ── */
          .doc-title{background:#f0fdf4;border-bottom:2px solid #6ee7b7;padding:7px 18px;text-align:center;font-size:14px;font-weight:700;color:#065f46;letter-spacing:.5px}

          /* ── INFO BAR ── */
          .info-bar{display:flex;justify-content:space-between;align-items:flex-start;padding:10px 16px;border-bottom:1px solid #e2e8f0;gap:12px}
          .client-block{flex:1}
          .client-name{font-size:14px;font-weight:700;color:#0f172a}
          .client-detail{font-size:11px;color:#64748b;margin-top:2px}
          .period-block{text-align:left;min-width:130px}
          .period-label{font-size:10px;color:#94a3b8;font-weight:500}
          .period-date{font-size:12px;font-weight:700;color:#0f172a;margin-top:1px}
          .period-sep{font-size:10px;color:#94a3b8;margin:3px 0}


          /* ── TABLE ── */
          .tbl-wrap{margin:10px;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden}
          table{width:100%;border-collapse:collapse;font-size:11.5px}
          thead tr{background:${HEADER_COLOR}}
          thead th{color:#fff;padding:9px 6px;font-weight:600;text-align:center;font-size:11.5px}
          thead th.th-r{text-align:right;padding-right:8px}
          tbody tr{border-bottom:1px solid #f1f5f9}
          tbody tr:nth-child(even){background:#f8fafc}
          tbody tr:nth-child(odd){background:#fff}
          .opening-row{background:#eff6ff !important;border-bottom:1px solid #bfdbfe}
          .cancelled-row{opacity:.4}
          td{padding:7px 5px;vertical-align:middle}
          .c{text-align:center}
          .r{text-align:right}
          .sm{font-size:10.5px}
          .bold{font-weight:700}
          .muted{color:#94a3b8}

          /* ── BADGES ── */
          .badge{display:inline-block;background:#ecfdf5;color:#065f46;border-radius:10px;padding:2px 8px;font-size:10.5px;font-weight:600;white-space:nowrap}
          .badge-opening{background:#dbeafe;color:#1d4ed8}

          /* ── TOTALS ── */
          .totals-row td{background:#f0fdf4;font-weight:700;font-size:12px;border-top:2px solid ${HEADER_COLOR};padding:8px 6px;text-align:center}
          .balance-row td{background:#ecfdf5;font-size:12px;padding:7px 6px;border-top:1px solid #a7f3d0}

          /* ── FOOTER ── */
          .page-footer{margin:6px 10px 0;padding:6px 0;border-top:1px solid #e2e8f0;display:flex;justify-content:space-between;font-size:10px;color:#94a3b8}
        </style>
      </head>
      <body>

        <!-- Header -->
        <div class="top-header">
          <div class="company-block">
            <div class="company-name">${company.name}</div>
            ${(company.address || company.phone) ? `<div class="company-sub">${[company.address, company.phone].filter(Boolean).join("  |  ")}</div>` : ""}
          </div>
          <div class="logo-block">
            ${company.logo ? `<img src="${company.logo}" alt="Logo"/>` : `<div class="logo-placeholder">${company.name.charAt(0)}</div>`}
          </div>
        </div>

        <div class="doc-title">كشف حساب</div>

        <!-- Client info + Period -->
        <div class="info-bar">
          <div class="client-block">
            <div class="client-name">${account.name}</div>
            ${account.phone ? `<div class="client-detail">هاتف: ${account.phone}</div>` : ""}
            ${account.address ? `<div class="client-detail">عنوان: ${account.address}</div>` : ""}
          </div>
          <div class="period-block">
            <div class="period-label">من</div>
            <div class="period-date">${displayStartDate}</div>
            <div class="period-sep">────</div>
            <div class="period-label">إلى</div>
            <div class="period-date">${displayEndDate}</div>
          </div>
        </div>

        <!-- Table -->
        <div class="tbl-wrap">
          <table>
            <thead>
              <tr>
                <th style="width:28px">#</th>
                <th style="width:68px">التاريخ</th>
                <th style="width:98px">نوع القيد</th>
                <th style="width:88px">دائن</th>
                <th style="width:88px">مدين</th>
                <th style="width:88px">الرصيد</th>
                <th class="th-r">التفاصيل</th>
              </tr>
            </thead>
            <tbody>
              ${rows}
              <tr class="totals-row">
                <td colspan="3" style="text-align:right;padding-right:10px">المجموع الكلي</td>
                <td style="color:#15803d">${totalCredit.toLocaleString("en-US")}</td>
                <td style="color:#dc2626">${totalDebit.toLocaleString("en-US")}</td>
                <td colspan="2"></td>
              </tr>
              <tr class="balance-row">
                <td colspan="5" style="text-align:right;padding-right:10px;color:#64748b">الرصيد الختامي</td>
                <td class="bold" style="color:${finalBalanceColor};text-align:center">${finalBalance.toLocaleString("en-US")}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="page-footer">
          <span>${company.name}</span>
          <span>${currentDate}</span>
        </div>
      </body>
      </html>
    `;
  };

  const sharePDF = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const html = await buildStatementHtml();
      if (Platform.OS === "web") {
        await Print.printAsync({ html });
      } else {
        const { uri } = await Print.printToFileAsync({ html });
        await Sharing.shareAsync(uri, { UTI: ".pdf", mimeType: "application/pdf" });
      }
    } catch (error) {
      console.error("Share PDF error:", error);
    }
  };

  const printStatement = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const html = await buildStatementHtml();
      await Print.printAsync({ html });
    } catch (error) {
      console.error("Print error:", error);
    }
  };

  const clearFilters = () => {
    setSelectedCurrency(activeCurrencies[0] || initialAccount.currency);
    setStartDate(null);
    setEndDate(null);
    setSelectedTypes([]);
    setShowFilterModal(false);
  };
  
  const toggleTypeFilter = (type: string) => {
    setSelectedTypes(prev => 
      prev.includes(type) ? prev.filter(t => t !== type) : [...prev, type]
    );
  };
  
  const TRANSACTION_TYPES_FILTER = [
    { code: "transfer", name: "حوالة واردة" },
    { code: "outgoing_transfer", name: "حوالة صادرة" },
    { code: "bank_deposit", name: "إيداع بنكي" },
    { code: "receipt", name: "قبض" },
    { code: "payment", name: "صرف" },
    { code: "journal_entry", name: "قيد" },
    { code: "accounting_entry", name: "قيد محاسبي" },
    { code: "exchange", name: "صرف عملات" },
    { code: "commission", name: "عمولة" },
  ];

  useFocusEffect(
    useCallback(() => {
      loadData();
      loadReconciled();
    }, [loadData, loadReconciled])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  };

  const getTypeIcon = () => {
    switch (account.type) {
      case "client": return "user";
      case "supplier": return "truck";
      case "bank": return "credit-card";
      case "cash": return "dollar-sign";
      case "system": return "settings";
      default: return "folder";
    }
  };

  const getTypeColor = () => {
    switch (account.type) {
      case "client": return theme.primary;
      case "supplier": return theme.warning;
      case "bank": return theme.success;
      case "cash": return "#9C27B0";
      case "system": return theme.textSecondary;
      default: return theme.textSecondary;
    }
  };

  const hasActiveFilters = startDate || endDate || selectedTypes.length > 0;

  const renderHeader = () => (
    <View>
      <View
        style={[styles.accountCard, { backgroundColor: theme.backgroundDefault, borderColor: theme.cardBorder }]}
      >
        <View style={styles.accountCardRow}>
          <View style={styles.accountBalanceSide}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              {selectedCurrencyBalance !== 0 ? (
                <ThemedText type="small" style={{ color: selectedCurrencyBalance > 0 ? theme.success : theme.error, fontSize: 11 }}>
                  {selectedCurrencyBalance > 0 ? "له" : "عليه"}
                </ThemedText>
              ) : null}
              <ThemedText type="body" style={{ color: selectedCurrencyBalance >= 0 ? theme.success : theme.error, fontWeight: "700" }}>
                {Math.abs(selectedCurrencyBalance).toLocaleString("en-US")} {getCurrencySymbol(selectedCurrency)}
              </ThemedText>
            </View>
          </View>

          <View style={styles.accountNameSide}>
            <ThemedText type="body" style={{ fontWeight: "700" }} numberOfLines={1}>{account.name}</ThemedText>
            <View style={{ flexDirection: "row", gap: 4 }}>
              <View style={[styles.accountTypeBadge, { backgroundColor: getTypeColor() + "15" }]}>
                <ThemedText type="small" style={{ color: getTypeColor(), fontSize: 10 }}>
                  {getAccountTypeName(account.type, account.systemType)}
                </ThemedText>
              </View>
              {account.isEssential ? (
                <View style={[styles.accountTypeBadge, { backgroundColor: theme.warning + "15" }]}>
                  <ThemedText type="small" style={{ color: theme.warning, fontSize: 10 }}>
                    أساسي
                  </ThemedText>
                </View>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      <View style={styles.toolbarRow}>
        <View style={styles.currencyChipsRow}>
          {activeCurrencies.map((cur) => {
            const isSelected = cur === selectedCurrency;
            return (
              <Pressable
                key={cur}
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setSelectedCurrency(cur);
                }}
                style={[
                  styles.currencyChipBtn,
                  {
                    backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                    borderColor: isSelected ? theme.primary : theme.border,
                  },
                ]}
              >
                <ThemedText
                  type="small"
                  style={{ color: isSelected ? "#FFFFFF" : theme.text, fontWeight: isSelected ? "700" : "400" }}
                >
                  {getCurrencySymbol(cur)} {cur}
                </ThemedText>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.toolbarActions}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowFilterModal(true);
            }}
            style={[styles.iconButton, { backgroundColor: hasActiveFilters ? theme.primary : theme.backgroundSecondary }]}
          >
            <Feather name="filter" size={16} color={hasActiveFilters ? "#FFFFFF" : theme.text} />
          </Pressable>
          <Pressable
            onPress={printStatement}
            style={[styles.iconButton, { backgroundColor: theme.primary }]}
            testID="button-print"
          >
            <Feather name="printer" size={16} color="#FFFFFF" />
          </Pressable>
          <Pressable
            onPress={sharePDF}
            style={[styles.iconButton, { backgroundColor: theme.success }]}
            testID="button-share-pdf"
          >
            <Feather name="share" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>


      {filteredStatements.length > 0 ? (
        <>
          <View style={styles.statementTitleRow}>
            <ThemedText type="h4">كشف العمليات</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {filteredStatements.filter(s => !s.isOpeningBalance).length} عملية
            </ThemedText>
          </View>
          
          <View style={[styles.tableHeader, { backgroundColor: theme.primary }]}>
            <View style={styles.reconcileCol}>
              <Feather name="check-square" size={12} color="#FFFFFF" />
            </View>
            <ThemedText style={[styles.colAmount, styles.headerText]}>مدين</ThemedText>
            <ThemedText style={[styles.colAmount, styles.headerText]}>دائن</ThemedText>
            <ThemedText style={[styles.colAmount, styles.headerText]}>الرصيد</ThemedText>
            <ThemedText style={[styles.colDesc, styles.headerText]}>التفاصيل</ThemedText>
            <ThemedText style={[styles.colDate, styles.headerText]}>التاريخ</ThemedText>
          </View>
        </>
      ) : null}
    </View>
  );

  const renderEmpty = () => (
    <EmptyState
      image={require("../../assets/images/empty-transfers.png")}
      title="لا توجد عمليات"
      description="لم يتم تسجيل أي عمليات لهذا الحساب بعد"
    />
  );

  const handleStatementPress = (item: StatementEntry) => {
    if (item.isOpeningBalance) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (item.transaction) {
      navigation.navigate("TransactionDetails", { transaction: item.transaction });
    }
  };

  const renderItem = ({ item }: { item: StatementEntry }) => {
    // سطر الرصيد السابق يُعرض بتصميم خاص
    if (item.isOpeningBalance) {
      return (
        <View style={[styles.tableRow, { backgroundColor: "#EFF6FF", borderBottomColor: "#BFDBFE", borderBottomWidth: 1.5 }]}>
          <View style={styles.reconcileCol} />
          <ThemedText style={[styles.colAmount, styles.cellText, { color: "#9CA3AF" }]} numberOfLines={1}>-</ThemedText>
          <ThemedText style={[styles.colAmount, styles.cellText, { color: "#9CA3AF" }]} numberOfLines={1}>-</ThemedText>
          <ThemedText style={[styles.colAmount, styles.cellText, { color: item.balance >= 0 ? "#1D4ED8" : "#B91C1C", fontWeight: "700" }]} numberOfLines={1}>
            {Math.abs(item.balance).toLocaleString("en-US")}
          </ThemedText>
          <ThemedText style={[styles.colDesc, styles.cellText, { color: "#1D4ED8", fontWeight: "700" }]} numberOfLines={1}>
            {item.description}
          </ThemedText>
          <ThemedText style={[styles.colDate, styles.cellText, { color: "#6B7280" }]} numberOfLines={1}>
            {item.date}
          </ThemedText>
        </View>
      );
    }

    const isReconciled = reconciledIds.has(item.id);
    const typeBadgeLabel = getEntryTypeBadge(item);
    const cleanDesc = getEntryCleanDesc(item);
    const txType = item.transaction?.type;
    const badgeBg = item.commission ? "#D1FAE5"
      : txType === "receipt" ? "#EFF6FF"
      : txType === "payment" ? "#FFF7ED"
      : txType === "bank_deposit" ? "#F0FDFA"
      : txType === "transfer" ? "#EEF2FF"
      : txType === "outgoing_transfer" ? "#FFF1F2"
      : (txType === "exchange" || txType === "currency_exchange") ? "#FEF9C3"
      : (txType === "journal_entry" || txType === "accounting_entry") ? "#F5F3FF"
      : theme.primary + "15";
    const badgeColor = item.commission ? "#065F46"
      : txType === "receipt" ? "#1D4ED8"
      : txType === "payment" ? "#C2410C"
      : txType === "bank_deposit" ? "#0F766E"
      : txType === "transfer" ? "#4338CA"
      : txType === "outgoing_transfer" ? "#BE123C"
      : (txType === "exchange" || txType === "currency_exchange") ? "#92400E"
      : (txType === "journal_entry" || txType === "accounting_entry") ? "#6D28D9"
      : theme.primary;

    return (
      <Pressable
        onPress={() => handleStatementPress(item)}
        style={({ pressed }) => [
          styles.tableRow,
          item.commission ? styles.commissionRow : null,
          {
            backgroundColor: isReconciled
              ? "#C8E6C9"
              : item.commission
              ? "#F0FDF4"
              : pressed
              ? "#F3F4F6"
              : "#FFFFFF",
            borderBottomColor: isReconciled ? "#81C784" : "#E5E7EB",
            opacity: item.isCancelled ? 0.5 : 1,
          },
        ]}
      >
        <Pressable
          onPress={() => toggleReconciled(item.id)}
          hitSlop={8}
          style={styles.reconcileBtn}
        >
          <Feather
            name={isReconciled ? "check-circle" : "circle"}
            size={16}
            color={isReconciled ? "#2E7D32" : theme.textSecondary}
          />
        </Pressable>
        <ThemedText 
          style={[styles.colAmount, styles.cellText, { color: item.debit > 0 ? "#B91C1C" : "#9CA3AF" }, item.isCancelled ? styles.cancelledEntry : null]}
          numberOfLines={1}
        >
          {item.debit > 0 ? item.debit.toLocaleString("en-US") : "-"}
        </ThemedText>
        <ThemedText 
          style={[styles.colAmount, styles.cellText, { color: item.credit > 0 ? "#15803D" : "#9CA3AF" }, item.isCancelled ? styles.cancelledEntry : null]}
          numberOfLines={1}
        >
          {item.credit > 0 ? item.credit.toLocaleString("en-US") : "-"}
        </ThemedText>
        <ThemedText 
          style={[styles.colAmount, styles.cellText, { color: item.balance >= 0 ? "#15803D" : "#B91C1C", fontWeight: "600" }]}
          numberOfLines={1}
        >
          {Math.abs(item.balance).toLocaleString("en-US")}
        </ThemedText>
        <ThemedText style={[styles.colDesc, styles.cellText, { color: item.isCancelled ? "#9CA3AF" : "#1F2937" }, item.isCancelled ? styles.cancelledEntry : null]} numberOfLines={2}>
          {cleanDesc || item.description}
        </ThemedText>
        <ThemedText style={[styles.colDate, styles.cellText, { color: "#6B7280" }]} numberOfLines={1}>
          {item.date}
        </ThemedText>
      </Pressable>
    );
  };

  return (
    <GradientBackground>
      <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
        {/* شريط البحث خارج FlatList — يمنع اختفاء الكيبورد */}
        <View style={[styles.searchBarRow, {
          backgroundColor: theme.backgroundSecondary,
          borderColor: theme.border,
          marginHorizontal: Spacing.sm,
          marginTop: Spacing.xs,
          marginBottom: 0,
        }]}>
          <Feather name="search" size={16} color={searchQuery ? theme.primary : theme.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: theme.text }]}
            placeholder="بحث في التفاصيل، التاريخ، المبلغ..."
            placeholderTextColor={theme.textSecondary}
            value={searchQuery}
            onChangeText={setSearchQuery}
            textAlign="right"
            returnKeyType="search"
          />
          {searchQuery.length > 0 ? (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Feather name="x-circle" size={16} color={theme.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        {/* فلاتر نشطة */}
        {hasActiveFilters ? (
          <View style={[styles.activeFiltersRow, { paddingHorizontal: Spacing.sm }]}>
            {startDate ? (
              <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
                <ThemedText type="small" style={{ color: theme.primary }}>
                  من {startDate.toLocaleDateString("en-GB")}
                </ThemedText>
              </View>
            ) : null}
            {endDate ? (
              <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
                <ThemedText type="small" style={{ color: theme.primary }}>
                  إلى {endDate.toLocaleDateString("en-GB")}
                </ThemedText>
              </View>
            ) : null}
            {selectedTypes.length > 0 ? (
              <View style={[styles.filterTag, { backgroundColor: theme.primary + "20" }]}>
                <ThemedText type="small" style={{ color: theme.primary }}>
                  {selectedTypes.length} نوع
                </ThemedText>
              </View>
            ) : null}
            <Pressable onPress={clearFilters}>
              <ThemedText type="small" style={{ color: theme.error }}>مسح</ThemedText>
            </Pressable>
          </View>
        ) : null}

        <FlatList
          style={[styles.list, { backgroundColor: "#FFFFFF" }]}
          contentContainerStyle={{
            paddingTop: Spacing.sm,
            paddingBottom: insets.bottom + Spacing.xl,
            paddingHorizontal: Spacing.sm,
            flexGrow: 1,
            backgroundColor: "#FFFFFF",
          }}
          scrollIndicatorInsets={{ bottom: insets.bottom }}
          data={filteredStatements}
          keyExtractor={(item) => item.id}
          ListHeaderComponent={renderHeader}
          ListEmptyComponent={renderEmpty}
          renderItem={renderItem}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
          }
        />
      </View>

      <Modal
        visible={showFilterModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowFilterModal(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">فلترة كشف الحساب</ThemedText>
            <Pressable onPress={() => setShowFilterModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          <ScrollView style={styles.modalContent}>
            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              العملة
            </ThemedText>
            <View style={styles.currencyChips}>
              {activeCurrencies.map((code) => (
                <Pressable
                  key={code}
                  onPress={() => setSelectedCurrency(code)}
                  style={[styles.currencyChip, { backgroundColor: selectedCurrency === code ? theme.primary : theme.backgroundSecondary, borderColor: selectedCurrency === code ? theme.primary : theme.border }]}
                >
                  <ThemedText type="small" style={{ color: selectedCurrency === code ? "#FFFFFF" : theme.text }}>
                    {getCurrencySymbol(code)} {code}
                  </ThemedText>
                </Pressable>
              ))}
            </View>

            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              تاريخ البداية
            </ThemedText>
            <Pressable
              onPress={() => setShowStartPicker(true)}
              style={[styles.dateButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="calendar" size={18} color={theme.textSecondary} />
              <ThemedText type="body">
                {startDate ? startDate.toLocaleDateString("en-GB") : "اختر تاريخ..."}
              </ThemedText>
              {startDate ? (
                <Pressable onPress={() => setStartDate(null)}>
                  <Feather name="x" size={18} color={theme.error} />
                </Pressable>
              ) : null}
            </Pressable>
            {showStartPicker ? (
              <DateTimePicker
                value={startDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                themeVariant="light"
                textColor="#000000"
                onChange={(event: DateTimePickerEvent, date?: Date) => {
                  setShowStartPicker(Platform.OS === "ios");
                  if (date) setStartDate(date);
                }}
              />
            ) : null}

            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              تاريخ النهاية
            </ThemedText>
            <Pressable
              onPress={() => setShowEndPicker(true)}
              style={[styles.dateButton, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
            >
              <Feather name="calendar" size={18} color={theme.textSecondary} />
              <ThemedText type="body">
                {endDate ? endDate.toLocaleDateString("en-GB") : "اختر تاريخ..."}
              </ThemedText>
              {endDate ? (
                <Pressable onPress={() => setEndDate(null)}>
                  <Feather name="x" size={18} color={theme.error} />
                </Pressable>
              ) : null}
            </Pressable>
            {showEndPicker ? (
              <DateTimePicker
                value={endDate || new Date()}
                mode="date"
                display={Platform.OS === "ios" ? "spinner" : "default"}
                themeVariant="light"
                textColor="#000000"
                onChange={(event: DateTimePickerEvent, date?: Date) => {
                  setShowEndPicker(Platform.OS === "ios");
                  if (date) setEndDate(date);
                }}
              />
            ) : null}

            <ThemedText type="body" style={[styles.filterSectionTitle, { color: theme.textSecondary }]}>
              نوع القيد
            </ThemedText>
            <View style={styles.typeChips}>
              {TRANSACTION_TYPES_FILTER.map((t) => (
                <Pressable
                  key={t.code}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    toggleTypeFilter(t.code);
                  }}
                  style={[styles.typeChip, { backgroundColor: selectedTypes.includes(t.code) ? theme.primary : theme.backgroundSecondary, borderColor: selectedTypes.includes(t.code) ? theme.primary : theme.border }]}
                >
                  <Feather 
                    name={selectedTypes.includes(t.code) ? "check-circle" : "circle"} 
                    size={14} 
                    color={selectedTypes.includes(t.code) ? "#FFFFFF" : theme.textSecondary} 
                  />
                  <ThemedText type="small" style={{ color: selectedTypes.includes(t.code) ? "#FFFFFF" : theme.text }}>
                    {t.name}
                  </ThemedText>
                </Pressable>
              ))}
            </View>
          </ScrollView>

          <View style={[styles.modalFooter, { paddingBottom: insets.bottom + Spacing.lg }]}>
            <Pressable onPress={clearFilters} style={[styles.clearButton, { borderColor: theme.error }]}>
              <ThemedText type="body" style={{ color: theme.error }}>مسح الفلاتر</ThemedText>
            </Pressable>
            <Button onPress={() => setShowFilterModal(false)} style={styles.applyButton}>
              تطبيق
            </Button>
          </View>
        </View>
      </Modal>

      <Modal
        visible={reconcileConfirm !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setReconcileConfirm(null)}
      >
        <View style={styles.reconcileOverlay}>
          <View style={[styles.reconcileDialog, { backgroundColor: theme.backgroundDefault, borderColor: theme.border }]}>
            <View style={styles.reconcileIconWrap}>
              <Feather
                name={reconcileConfirm?.isReconciled ? "x-circle" : "check-circle"}
                size={40}
                color={reconcileConfirm?.isReconciled ? theme.error : theme.success}
              />
            </View>
            <ThemedText type="h3" style={styles.reconcileTitle}>
              {reconcileConfirm?.isReconciled ? "إلغاء المطابقة" : "تأكيد المطابقة"}
            </ThemedText>
            <ThemedText type="body" style={[styles.reconcileMessage, { color: theme.textSecondary }]}>
              {reconcileConfirm?.isReconciled
                ? "هل تريد إلغاء مطابقة هذا القيد؟"
                : "هل تريد تأكيد مطابقة هذا القيد؟"}
            </ThemedText>
            <View style={styles.reconcileActions}>
              <Pressable
                onPress={() => setReconcileConfirm(null)}
                style={[styles.reconcileBtn2, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border }]}
              >
                <ThemedText type="body" style={{ fontWeight: "600" }}>إلغاء</ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmReconcile}
                style={[styles.reconcileBtn2, { backgroundColor: reconcileConfirm?.isReconciled ? theme.error : theme.success }]}
              >
                <ThemedText type="body" style={{ color: "#FFFFFF", fontWeight: "600" }}>موافق</ThemedText>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { flex: 1 },
  accountCard: { borderRadius: BorderRadius.lg, borderWidth: 1, paddingHorizontal: Spacing.sm, paddingVertical: Spacing.sm, marginBottom: Spacing.sm },
  accountCardRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  accountNameSide: { flexDirection: "row", alignItems: "center", gap: Spacing.xs },
  accountBalanceSide: { flex: 1, gap: 2 },
  accountIcon: { width: 32, height: 32, borderRadius: BorderRadius.sm, alignItems: "center", justifyContent: "center" },
  accountTypeBadge: { paddingHorizontal: Spacing.xs, paddingVertical: 1, borderRadius: BorderRadius.sm },
  toolbarRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: Spacing.sm },
  toolbarActions: { flexDirection: "row", gap: Spacing.xs },
  iconButton: { width: 36, height: 36, borderRadius: BorderRadius.md, alignItems: "center", justifyContent: "center" },
  searchBarRow: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, borderRadius: BorderRadius.md, borderWidth: 1, paddingHorizontal: Spacing.sm, paddingVertical: 6, marginBottom: Spacing.sm },
  searchInput: { flex: 1, fontSize: 13, paddingVertical: 0 },
  activeFiltersRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs, marginBottom: Spacing.sm },
  filterTag: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: BorderRadius.sm },
  statementTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.xs },
  tableHeader: { flexDirection: "row", paddingVertical: Spacing.xs, paddingHorizontal: 2, borderRadius: BorderRadius.sm, marginBottom: 1 },
  headerText: { color: "#FFFFFF", fontWeight: "600", textAlign: "center", fontSize: 10 },
  cellText: { fontSize: 11 },
  tableRow: { flexDirection: "row", paddingVertical: Spacing.xs, paddingHorizontal: 2, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "flex-start" },
  commissionRow: { backgroundColor: "#F0FDF4" },
  colAmount: { flex: 2, textAlign: "center", paddingHorizontal: 1, paddingTop: 1 },
  colDesc: { flex: 4, paddingHorizontal: 2, paddingTop: 1 },
  colDate: { flex: 2, textAlign: "center", paddingHorizontal: 1, paddingTop: 1 },
  modalContainer: { flex: 1 },
  modalHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: Spacing.lg, paddingBottom: Spacing.lg },
  modalContent: { flex: 1, paddingHorizontal: Spacing.lg },
  filterSectionTitle: { marginTop: Spacing.lg, marginBottom: Spacing.sm },
  currencyChips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  currencyChip: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1 },
  currencyChipsRow: { flexDirection: "row" as const, flexWrap: "wrap" as const, gap: Spacing.xs },
  currencyChipBtn: { paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.lg, borderWidth: 1 },
  dateButton: { flexDirection: "row", alignItems: "center", gap: Spacing.sm, padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  typeChips: { flexDirection: "row", flexWrap: "wrap", gap: Spacing.sm },
  typeChip: { flexDirection: "row", alignItems: "center", gap: Spacing.xs, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.lg, borderWidth: 1 },
  modalFooter: { flexDirection: "row", gap: Spacing.sm, padding: Spacing.lg },
  clearButton: { flex: 1, alignItems: "center", justifyContent: "center", padding: Spacing.lg, borderRadius: BorderRadius.lg, borderWidth: 1 },
  applyButton: { flex: 1 },
  cancelledEntry: { textDecorationLine: "line-through" as const },
  reconcileBtn: { width: 24, alignItems: "center" as const, justifyContent: "flex-start" as const, paddingTop: 2 },
  reconcileCol: { width: 24, alignItems: "center" as const, justifyContent: "center" as const },
  reconcileOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  reconcileDialog: { width: "100%", maxWidth: 340, borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, alignItems: "center" },
  reconcileIconWrap: { marginBottom: Spacing.md },
  reconcileTitle: { marginBottom: Spacing.sm, textAlign: "center" },
  reconcileMessage: { marginBottom: Spacing.xl, textAlign: "center" },
  reconcileActions: { flexDirection: "row", gap: Spacing.md, width: "100%" },
  reconcileBtn2: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center" },
});
