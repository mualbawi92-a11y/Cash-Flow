import React, { useState, useCallback, useMemo } from "react";
import { View, StyleSheet, FlatList, RefreshControl, Pressable, Modal, Platform, Alert, ScrollView, useWindowDimensions, TextInput, Switch } from "react-native";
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
import { Account, Transaction, Commission, formatCurrency, getAccountTypeName, getTransactionTypeName, CURRENCIES, getCurrencySymbol } from "@/types/transaction";
import { getTransactionsForAccount, getAccountById, getCommissionsForAccount, getSettings, updateAccount, getAccountCurrenciesWithTransactions } from "@/lib/storage";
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
}

export default function AccountDetailsScreen() {
  const insets = useSafeAreaInsets();
  const { theme } = useTheme();
  const route = useRoute<AccountDetailsRouteProp>();
  const navigation = useNavigation<NavigationProp>();
  const { account: initialAccount } = route.params;

  const [account, setAccount] = useState<Account>(initialAccount);
  const [allStatements, setAllStatements] = useState<StatementEntry[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [activeCurrencies, setActiveCurrencies] = useState<string[]>([initialAccount.currency]);
  
  const [selectedCurrency, setSelectedCurrency] = useState<string>(initialAccount.currency);
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [selectedTypes, setSelectedTypes] = useState<string[]>([]);
  const [reconciledIds, setReconciledIds] = useState<Set<string>>(new Set());
  const [reconcileConfirm, setReconcileConfirm] = useState<{ id: string; isReconciled: boolean } | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<Account | null>(null);
  const [lockedCurrencies, setLockedCurrencies] = useState<string[]>([]);
  const [appSettings, setAppSettings] = useState<any>(null);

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
    const [updatedAccount, txns, comms, settings] = await Promise.all([
      getAccountById(initialAccount.id),
      getTransactionsForAccount(initialAccount.id),
      getCommissionsForAccount(initialAccount.id),
      getSettings(),
    ]);
    
    if (updatedAccount) setAccount(updatedAccount);
    const currencies = settings.activeCurrencies || [initialAccount.currency];
    setActiveCurrencies(currencies);
    if (!currencies.includes(selectedCurrency)) {
      setSelectedCurrency(currencies[0] || initialAccount.currency);
    }
    
    const allEntries: { type: 'transaction' | 'commission'; data: Transaction | Commission; date: Date }[] = [];
    
    txns.forEach((t) => {
      allEntries.push({ type: 'transaction', data: t, date: new Date(t.createdAt) });
    });
    
    comms.filter((c) => c.status === "completed").forEach((c) => {
      allEntries.push({ type: 'commission', data: c, date: new Date(c.createdAt) });
    });
    
    allEntries.sort((a, b) => a.date.getTime() - b.date.getTime());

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

        if (t.type === "accounting_entry" && t.journalLines) {
          const cancelled = t.status === "cancelled";
          const accountLines = t.journalLines.filter(l => l.accountId === initialAccount.id);
          for (const line of accountLines) {
            if (!cancelled) {
              runningBalance = runningBalance + line.credit - line.debit;
            }
            results.push({
              id: t.id + "-" + line.accountId,
              date: new Date(t.createdAt).toLocaleDateString("en-GB", {
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
              }),
              description: cancelled ? `قيد محاسبي #${t.entryNumber || ""} ${line.description || t.notes || ""} (ملغية)` : `قيد محاسبي #${t.entryNumber || ""} ${line.description || t.notes || ""}`,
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
        
        if (c.accountId === initialAccount.id) {
          if (c.type === "earned") {
            debit = c.amount;
            description = `عمولة محصلة - ${c.description}`;
          } else {
            credit = c.amount;
            description = `عمولة مدفوعة - ${c.description}`;
          }
        } else if (c.commissionAccountId === initialAccount.id) {
          credit = c.amount;
          description = c.type === "earned" ? "عمولة محققة" : "عمولة مدفوعة";
          if (c.accountName) description += ` - ${c.accountName}`;
        }

        runningBalance = runningBalance - debit + credit;

        return [{
          id: c.id,
          date: new Date(c.createdAt).toLocaleDateString("en-GB", {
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

    setAllStatements(entries.reverse());
  }, [initialAccount.id]);

  const filteredStatements = useMemo(() => {
    let filtered = allStatements;
    
    if (selectedCurrency) {
      filtered = filtered.filter((s) => {
        if (s.transaction) return s.transaction.currency === selectedCurrency;
        if (s.commission) return s.commission.currency === selectedCurrency;
        return true;
      });
    }
    
    if (startDate) {
      const start = new Date(startDate);
      start.setHours(0, 0, 0, 0);
      filtered = filtered.filter((s) => {
        const entryDate = s.transaction 
          ? new Date(s.transaction.createdAt) 
          : s.commission 
            ? new Date(s.commission.createdAt)
            : new Date();
        return entryDate >= start;
      });
    }
    
    if (endDate) {
      const end = new Date(endDate);
      end.setHours(23, 59, 59, 999);
      filtered = filtered.filter((s) => {
        const entryDate = s.transaction 
          ? new Date(s.transaction.createdAt) 
          : s.commission 
            ? new Date(s.commission.createdAt)
            : new Date();
        return entryDate <= end;
      });
    }
    
    if (selectedTypes.length > 0) {
      filtered = filtered.filter((s) => {
        if (s.transaction) return selectedTypes.includes(s.transaction.type);
        if (s.commission) return selectedTypes.includes("commission");
        return true;
      });
    }
    
    // Recalculate running balance for the selected currency only
    // Reverse to process oldest first, then reverse back
    const chronological = [...filtered].reverse();
    let runningBal = 0;
    const recalculated = chronological.map(s => {
      runningBal = runningBal - s.debit + s.credit;
      return { ...s, balance: runningBal };
    });
    
    return recalculated.reverse();
  }, [allStatements, selectedCurrency, startDate, endDate, selectedTypes]);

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

  // Get the current balance for the selected currency
  const selectedCurrencyBalance = useMemo(() => {
    if (filteredStatements.length > 0) {
      return filteredStatements[0].balance; // First item is most recent due to reverse
    }
    // Fallback to calculated balances
    if (calculatedBalances[selectedCurrency] !== undefined) {
      return calculatedBalances[selectedCurrency];
    }
    return 0;
  }, [filteredStatements, calculatedBalances, selectedCurrency]);

  const buildStatementHtml = async () => {
    const settings = await getSettings();
    const company = settings.company;
    
    const currentDate = new Date().toLocaleDateString("en-GB");
    const accountOpenDate = account.createdAt ? new Date(account.createdAt).toLocaleDateString("en-GB") : currentDate;
    
    const getDateTime = (s: StatementEntry) => {
      const d = s.transaction ? new Date(s.transaction.createdAt) : s.commission ? new Date(s.commission.createdAt) : new Date();
      return `${d.toLocaleDateString("en-GB").split('/').reverse().join('/')}<br/>${d.toLocaleTimeString("en-GB", { hour: '2-digit', minute: '2-digit' })}`;
    };
    
    const totalRows = filteredStatements.length;
    const rows = filteredStatements.map((s, index) => {
      const balanceColor = s.balance < 0 ? '#dc2626' : s.balance > 0 ? '#16a34a' : '#374151';
      return `
      <tr>
        <td class="num-col">${totalRows - index}</td>
        <td class="date-col">${getDateTime(s)}</td>
        <td class="desc-col">${s.description}</td>
        <td class="amount-col debit">${s.debit > 0 ? s.debit.toLocaleString("en-US") : '-'}</td>
        <td class="amount-col credit">${s.credit > 0 ? s.credit.toLocaleString("en-US") : '-'}</td>
        <td class="balance-col" style="color: ${balanceColor}; font-weight: 700;">${s.balance.toLocaleString("en-US")}</td>
      </tr>`;
    }).join("");

    const totalDebit = filteredStatements.reduce((sum, s) => sum + s.debit, 0);
    const totalCredit = filteredStatements.reduce((sum, s) => sum + s.credit, 0);
    const finalBalance = filteredStatements.length > 0 ? filteredStatements[0].balance : 0;
    const finalBalanceColor = finalBalance < 0 ? '#dc2626' : finalBalance > 0 ? '#16a34a' : '#374151';

    return `
      <!DOCTYPE html>
      <html dir="rtl" lang="ar">
      <head>
        <meta charset="UTF-8">
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          @page { margin: 10mm; }
          body {
            font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
            padding: 10px;
            direction: rtl;
            background: white;
            font-size: 11px;
            color: #1f2937;
          }
          .header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 12px;
            padding: 12px 15px;
            background: linear-gradient(135deg, #065f46 0%, #047857 50%, #059669 100%);
            border-radius: 8px;
            color: white;
          }
          .company-info {
            text-align: right;
            flex: 1;
          }
          .company-name {
            font-size: 18px;
            font-weight: 800;
            margin-bottom: 4px;
            letter-spacing: 0.5px;
          }
          .company-detail {
            font-size: 10px;
            opacity: 0.9;
            margin-bottom: 2px;
          }
          .logo-section {
            flex-shrink: 0;
            margin: 0 15px;
          }
          .logo-section img {
            max-height: 65px;
            max-width: 90px;
            border-radius: 6px;
          }
          .logo-placeholder {
            width: 55px;
            height: 55px;
            background: rgba(255,255,255,0.2);
            border-radius: 50%;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 22px;
            font-weight: bold;
          }
          .account-box {
            background: #f0fdf4;
            border: 1px solid #bbf7d0;
            border-radius: 6px;
            padding: 10px 14px;
            margin-bottom: 12px;
          }
          .account-box-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 3px;
          }
          .account-box-row:last-child { margin-bottom: 0; }
          .account-label {
            font-size: 10px;
            color: #6b7280;
            font-weight: 500;
          }
          .account-value {
            font-size: 11px;
            font-weight: 600;
            color: #065f46;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
            border-radius: 6px;
            overflow: hidden;
            border: 1px solid #d1d5db;
          }
          thead th {
            background: #065f46;
            color: white;
            padding: 8px 6px;
            font-weight: 600;
            text-align: center;
            font-size: 10px;
            border: none;
            border-left: 1px solid rgba(255,255,255,0.15);
          }
          thead th:last-child { border-left: none; }
          td {
            padding: 6px;
            text-align: center;
            border-bottom: 1px solid #e5e7eb;
            border-left: 1px solid #e5e7eb;
          }
          td:last-child { border-left: none; }
          tr:nth-child(even) { background: #f9fafb; }
          tr:nth-child(odd) { background: white; }
          tr:hover { background: #f0fdf4; }
          .num-col { width: 28px; color: #9ca3af; font-size: 9px; }
          .date-col { width: 65px; font-size: 8.5px; line-height: 1.4; color: #6b7280; }
          .desc-col { text-align: right; padding-right: 10px; min-width: 140px; font-size: 9.5px; }
          .amount-col { width: 75px; font-weight: 500; }
          .amount-col.debit { color: #dc2626; }
          .amount-col.credit { color: #16a34a; }
          .balance-col { width: 80px; font-size: 10px; }
          .totals-row td {
            background: #f0fdf4;
            font-weight: 700;
            font-size: 10.5px;
            border-top: 2px solid #065f46;
            padding: 8px 6px;
          }
          .footer {
            margin-top: 10px;
            text-align: center;
            font-size: 8px;
            color: #9ca3af;
            padding-top: 8px;
            border-top: 1px solid #e5e7eb;
          }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="company-info">
            <div class="company-name">${company.name}</div>
            ${company.address ? `<div class="company-detail">${company.address}</div>` : ''}
            ${company.phone ? `<div class="company-detail">${company.phone}</div>` : ''}
          </div>
          <div class="logo-section">
            ${company.logo ? `<img src="${company.logo}" alt="Logo" />` : `<div class="logo-placeholder">${company.name.charAt(0)}</div>`}
          </div>
        </div>

        <div class="account-box">
          <div class="account-box-row">
            <div><span class="account-label">اسم الحساب: </span><span class="account-value">${account.name}</span></div>
            <div><span class="account-label">تاريخ الفتح: </span><span class="account-value">${accountOpenDate}</span></div>
          </div>
          ${account.phone || account.address ? `<div class="account-box-row">
            ${account.phone ? `<div><span class="account-label">الهاتف: </span><span class="account-value">${account.phone}</span></div>` : '<div></div>'}
            ${account.address ? `<div><span class="account-label">العنوان: </span><span class="account-value">${account.address}</span></div>` : '<div></div>'}
          </div>` : ''}
        </div>

        <table>
          <thead>
            <tr>
              <th>م</th>
              <th>التاريخ</th>
              <th>تفاصيل</th>
              <th>مدين</th>
              <th>دائن</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            ${rows}
            <tr class="totals-row">
              <td colspan="3" style="text-align: center; font-size: 10px;">المجموع</td>
              <td style="color: #dc2626;">${totalDebit.toLocaleString("en-US")}</td>
              <td style="color: #16a34a;">${totalCredit.toLocaleString("en-US")}</td>
              <td style="color: ${finalBalanceColor};">${finalBalance.toLocaleString("en-US")}</td>
            </tr>
          </tbody>
        </table>

        <div class="footer">
          تم الاستخراج بتاريخ ${currentDate} - ${company.name}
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

  const openEditModal = useCallback(async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const settings = await getSettings();
    setAppSettings(settings);
    const locked = await getAccountCurrenciesWithTransactions(account.id);
    setLockedCurrencies(locked);
    setEditingAccount({ ...account });
    setShowEditModal(true);
  }, [account]);

  const toggleEditCurrency = (code: string) => {
    if (!editingAccount) return;
    if (lockedCurrencies.includes(code)) return;
    const current = editingAccount.currencies || [editingAccount.currency];
    if (current.includes(code)) {
      if (current.length <= 1) return;
      setEditingAccount({ ...editingAccount, currencies: current.filter(c => c !== code) });
    } else {
      setEditingAccount({ ...editingAccount, currencies: [...current, code] });
    }
  };

  const saveEditedAccount = async () => {
    if (!editingAccount) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    await updateAccount(editingAccount.id, {
      name: editingAccount.name,
      phone: editingAccount.phone,
      address: editingAccount.address,
      currencies: editingAccount.currencies,
      isEssential: editingAccount.isEssential,
    });
    setAccount(editingAccount);
    setShowEditModal(false);
  };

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
            onPress={openEditModal}
            style={[styles.iconButton, { backgroundColor: theme.backgroundSecondary }]}
            testID="button-edit-account"
          >
            <Feather name="edit-2" size={16} color={theme.text} />
          </Pressable>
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

      {hasActiveFilters ? (
        <View style={styles.activeFiltersRow}>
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

      {filteredStatements.length > 0 ? (
        <>
          <View style={styles.statementTitleRow}>
            <ThemedText type="h4">كشف العمليات</ThemedText>
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {filteredStatements.length} عملية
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
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (item.transaction) {
      navigation.navigate("TransactionDetails", { transaction: item.transaction });
    }
  };

  const renderItem = ({ item }: { item: StatementEntry }) => {
    const isReconciled = reconciledIds.has(item.id);
    return (
      <Pressable
        onPress={() => handleStatementPress(item)}
        style={({ pressed }) => [
          styles.tableRow,
          {
            backgroundColor: isReconciled
              ? "#C8E6C9"
              : pressed
                ? theme.backgroundSecondary
                : theme.backgroundDefault,
            borderBottomColor: isReconciled ? "#81C784" : theme.border,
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
          style={[styles.colAmount, styles.cellText, { color: item.debit > 0 ? theme.error : theme.textSecondary }, item.isCancelled ? styles.cancelledEntry : null]}
          numberOfLines={1}
        >
          {item.debit > 0 ? item.debit.toLocaleString("en-US") : "-"}
        </ThemedText>
        <ThemedText 
          style={[styles.colAmount, styles.cellText, { color: item.credit > 0 ? theme.success : theme.textSecondary }, item.isCancelled ? styles.cancelledEntry : null]}
          numberOfLines={1}
        >
          {item.credit > 0 ? item.credit.toLocaleString("en-US") : "-"}
        </ThemedText>
        <ThemedText 
          style={[styles.colAmount, styles.cellText, { color: item.balance >= 0 ? theme.success : theme.error, fontWeight: "600" }]}
          numberOfLines={1}
        >
          {Math.abs(item.balance).toLocaleString("en-US")}
        </ThemedText>
        <ThemedText style={[styles.colDesc, styles.cellText, item.isCancelled ? styles.cancelledEntry : null]} numberOfLines={2}>
          {item.description}
        </ThemedText>
        <ThemedText style={[styles.colDate, styles.cellText, { color: theme.textSecondary }]} numberOfLines={1}>
          {item.date}
        </ThemedText>
      </Pressable>
    );
  };

  return (
    <GradientBackground>
      <FlatList
        style={styles.list}
        contentContainerStyle={{
          paddingTop: Spacing.md,
          paddingBottom: insets.bottom + Spacing.xl,
          paddingHorizontal: Spacing.sm,
          flexGrow: 1,
        }}
        scrollIndicatorInsets={{ bottom: insets.bottom }}
        data={filteredStatements}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={renderHeader}
        ListEmptyComponent={renderEmpty}
        renderItem={renderItem}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.primary} />
        }
      />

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
      <Modal
        visible={showEditModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={[styles.modalContainer, { backgroundColor: theme.backgroundRoot, paddingTop: Platform.OS === "ios" ? Spacing.xl : insets.top + Spacing.xl }]}>
          <View style={styles.modalHeader}>
            <ThemedText type="h3">تعديل الحساب</ThemedText>
            <Pressable onPress={() => setShowEditModal(false)}>
              <Feather name="x" size={24} color={theme.text} />
            </Pressable>
          </View>

          {editingAccount ? (
            <ScrollView contentContainerStyle={{ paddingHorizontal: Spacing.lg, paddingBottom: Spacing["3xl"] }}>
              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  اسم الحساب
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.name}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, name: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  رقم الهاتف
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.phone || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, phone: text })}
                  keyboardType="phone-pad"
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  العنوان
                </ThemedText>
                <TextInput
                  style={[styles.editInput, { backgroundColor: theme.backgroundSecondary, borderColor: theme.border, color: theme.text }]}
                  value={editingAccount.address || ""}
                  onChangeText={(text) => setEditingAccount({ ...editingAccount, address: text })}
                  textAlign="right"
                />
              </View>

              <View style={styles.editGroup}>
                <ThemedText type="small" style={{ color: theme.textSecondary, marginBottom: 4, textAlign: "right" }}>
                  العملات
                </ThemedText>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: Spacing.xs }}>
                  {(appSettings?.activeCurrencies || ["IQD", "USD"]).map((code: string) => {
                    const curr = CURRENCIES.find((c) => c.code === code);
                    const isSelected = (editingAccount.currencies || [editingAccount.currency]).includes(code);
                    const isLocked = lockedCurrencies.includes(code);
                    return (
                      <Pressable
                        key={code}
                        onPress={() => toggleEditCurrency(code)}
                        style={[
                          styles.editCurrencyChip,
                          {
                            backgroundColor: isSelected ? theme.primary : theme.backgroundSecondary,
                            borderColor: isLocked ? theme.warning : (isSelected ? theme.primary : theme.border),
                          },
                        ]}
                      >
                        <ThemedText type="small" style={{ color: isSelected ? "#FFFFFF" : theme.text }}>
                          {curr?.symbol} {code}
                        </ThemedText>
                        {isLocked ? (
                          <Feather name="lock" size={12} color={isSelected ? "#FFFFFF" : theme.warning} />
                        ) : isSelected ? (
                          <Feather name="check" size={12} color="#FFFFFF" />
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.editGroup, { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between" }]}>
                <ThemedText type="body" style={{ fontWeight: "600" }}>حساب أساسي</ThemedText>
                <Switch
                  value={editingAccount.isEssential || false}
                  onValueChange={(val) => setEditingAccount({ ...editingAccount, isEssential: val })}
                  trackColor={{ false: theme.border, true: theme.primary }}
                  thumbColor="#FFFFFF"
                />
              </View>
              <ThemedText type="small" style={{ color: theme.textSecondary, textAlign: "right", marginTop: -Spacing.sm }}>
                الحسابات الأساسية تظهر بشكل مميز ولا يمكن حذفها
              </ThemedText>

              <View style={[styles.editGroup, { flexDirection: "row-reverse", alignItems: "center", gap: Spacing.sm, backgroundColor: theme.primary + "10", padding: Spacing.md, borderRadius: BorderRadius.md }]}>
                <Feather name="info" size={16} color={theme.primary} />
                <ThemedText type="small" style={{ color: theme.primary, flex: 1, textAlign: "right" }}>
                  نوع الحساب: {getAccountTypeName(editingAccount.type, editingAccount.systemType)}
                </ThemedText>
              </View>

              <Button onPress={saveEditedAccount} style={{ marginTop: Spacing.lg }}>
                حفظ التغييرات
              </Button>
            </ScrollView>
          ) : null}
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
  activeFiltersRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: Spacing.xs, marginBottom: Spacing.sm },
  filterTag: { paddingHorizontal: Spacing.sm, paddingVertical: 2, borderRadius: BorderRadius.sm },
  statementTitleRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: Spacing.xs },
  tableHeader: { flexDirection: "row", paddingVertical: Spacing.xs, paddingHorizontal: 2, borderRadius: BorderRadius.sm, marginBottom: 1 },
  headerText: { color: "#FFFFFF", fontWeight: "600", textAlign: "center", fontSize: 10 },
  cellText: { fontSize: 11 },
  tableRow: { flexDirection: "row", paddingVertical: Spacing.xs, paddingHorizontal: 2, borderBottomWidth: StyleSheet.hairlineWidth, alignItems: "center" },
  colAmount: { flex: 2, textAlign: "center", paddingHorizontal: 1 },
  colDesc: { flex: 3, paddingHorizontal: 2 },
  colDate: { flex: 2, textAlign: "center", paddingHorizontal: 1 },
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
  reconcileBtn: { width: 24, alignItems: "center" as const, justifyContent: "center" as const },
  reconcileCol: { width: 24, alignItems: "center" as const, justifyContent: "center" as const },
  reconcileOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", alignItems: "center", padding: Spacing.xl },
  reconcileDialog: { width: "100%", maxWidth: 340, borderRadius: BorderRadius.xl, borderWidth: 1, padding: Spacing.xl, alignItems: "center" },
  reconcileIconWrap: { marginBottom: Spacing.md },
  reconcileTitle: { marginBottom: Spacing.sm, textAlign: "center" },
  reconcileMessage: { marginBottom: Spacing.xl, textAlign: "center" },
  reconcileActions: { flexDirection: "row", gap: Spacing.md, width: "100%" },
  reconcileBtn2: { flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: "center" },
  editGroup: { marginBottom: Spacing.lg },
  editInput: { borderWidth: 1, borderRadius: BorderRadius.md, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, fontSize: 15 },
  editCurrencyChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: Spacing.md, paddingVertical: Spacing.xs, borderRadius: BorderRadius.full, borderWidth: 1 },
});
