import AsyncStorage from "@react-native-async-storage/async-storage";
import * as FileSystem from "expo-file-system";
import { Transaction, UserProfile, AccountBalance, Account, Commission, SYSTEM_ACCOUNTS } from "@/types/transaction";
import { getApiUrl } from "@/lib/query-client";

const TRANSACTIONS_KEY = "@mohaseb_transactions";
const PROFILE_KEY = "@mohaseb_profile";
const BALANCES_KEY = "@mohaseb_balances";
const ACCOUNTS_KEY = "@mohaseb_accounts";
const COMMISSIONS_KEY = "@mohaseb_commissions";
const INIT_KEY = "@mohaseb_initialized";
const SETTINGS_KEY = "@mohaseb_settings";

export interface CompanyInfo {
  name: string;
  address: string;
  phone: string;
  logo?: string;
}

export interface AppSettings {
  activeCurrencies: string[];
  defaultCurrency: string;
  company: CompanyInfo;
  cities: string[];
}

const DEFAULT_SETTINGS: AppSettings = {
  activeCurrencies: ["USD", "IQD", "EUR"],
  defaultCurrency: "USD",
  company: {
    name: "شركتي",
    address: "",
    phone: "",
  },
  cities: [],
};

export async function getSettings(): Promise<AppSettings> {
  try {
    const data = await AsyncStorage.getItem(SETTINGS_KEY);
    return data ? { ...DEFAULT_SETTINGS, ...JSON.parse(data) } : DEFAULT_SETTINGS;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(settings: Partial<AppSettings>): Promise<void> {
  const current = await getSettings();
  const updated = { ...current, ...settings };
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
}

export async function initializeSystemAccounts(): Promise<void> {
  try {
    const accounts = await getAccounts();
    let needsUpdate = false;

    for (const sysAccount of SYSTEM_ACCOUNTS) {
      const existing = accounts.find((a) => a.id === sysAccount.id);
      if (!existing) {
        const newAccount: Account = {
          id: sysAccount.id,
          name: sysAccount.name,
          type: "system" as any,
          systemType: sysAccount.systemType as any,
          currency: "IQD",
          balance: 0,
          createdAt: new Date().toISOString(),
        };
        accounts.push(newAccount);
        needsUpdate = true;
      } else {
        let changed = false;
        if (!existing.systemType) {
          existing.systemType = sysAccount.systemType as any;
          changed = true;
        }
        // صحّح العملة الافتراضية للحسابات النظامية من USD إلى IQD
        if (existing.currency === "USD" && existing.type === "system") {
          existing.currency = "IQD";
          changed = true;
        }
        if (changed) needsUpdate = true;
      }
    }

    if (needsUpdate) {
      await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
    }
    
    await AsyncStorage.setItem(INIT_KEY, "true");
  } catch (error) {
    console.error("Error initializing system accounts:", error);
  }
}

export async function getTransactions(): Promise<Transaction[]> {
  try {
    const data = await AsyncStorage.getItem(TRANSACTIONS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function saveTransaction(transaction: Transaction): Promise<void> {
  const transactions = await getTransactions();
  transactions.unshift(transaction);
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
}

export async function updateTransaction(id: string, updates: Partial<Transaction>): Promise<void> {
  const transactions = await getTransactions();
  const index = transactions.findIndex((t) => t.id === id);
  if (index !== -1) {
    transactions[index] = { ...transactions[index], ...updates, updatedAt: new Date().toISOString() };
    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  const transactions = await getTransactions();
  const filtered = transactions.filter((t) => t.id !== id);
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(filtered));
}

export async function deleteAllClosingEntries(): Promise<void> {
  const transactions = await getTransactions();
  // احذف أي قيد إقفال: إما بالعلامة الجديدة، أو بالملاحظات، أو بوجود حسابات العمولة في بنوده
  const commissionIds = new Set(["sys_commission_earned", "sys_commission_paid"]);
  const accounts = await getAccounts();
  for (const acc of accounts) {
    if (acc.systemType === "commission_earned" || acc.systemType === "commission_paid") {
      commissionIds.add(acc.id);
    }
  }
  const filtered = transactions.filter((t) => {
    if (t.isClosingEntry === true) return false;
    if (t.type === "accounting_entry" && t.notes?.includes("\u0625\u0642\u0641\u0627\u0644 \u0627\u0644\u0645\u0635\u0627\u0631\u064a\u0641 \u0648\u0627\u0644\u0623\u0631\u0628\u0627\u062d")) return false;
    // اكتشاف القيود القديمة: أي قيد محاسبي يحتوي على حساب عمولة في بنوده
    if (t.type === "accounting_entry" && t.journalLines) {
      const hasCommissionLine = t.journalLines.some(l => commissionIds.has(l.accountId));
      if (hasCommissionLine) return false;
    }
    return true;
  });
  console.log("[DELETE_CLOSING] Deleted", transactions.length - filtered.length, "closing entries");
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(filtered));
}

export async function cancelTransaction(id: string): Promise<void> {
  await updateTransaction(id, { status: "cancelled" });
}

export async function getTransactionsForAccount(accountId: string): Promise<Transaction[]> {
  const transactions = await getTransactions();
  return transactions.filter(
    (t) => {
      if (t.accountId === accountId || t.toAccountId === accountId) return true;
      if ((t.type === "accounting_entry" || t.type === "journal_entry") && t.journalLines?.some(l => l.accountId === accountId)) return true;
      if (accountId === "sys_cash_box") {
        const isCashTransaction = t.senderName && !t.accountId;
        if (isCashTransaction && (t.type === "transfer" || t.type === "outgoing_transfer" || t.type === "bank_deposit")) return true;
        if (t.type === "currency_exchange" && t.notes?.includes("نقدي")) return true;
      }
      if (accountId === "sys_currency_trading" && t.type === "currency_exchange") return true;
      return false;
    }
  );
}

export async function getProfile(): Promise<UserProfile | null> {
  try {
    const data = await AsyncStorage.getItem(PROFILE_KEY);
    return data ? JSON.parse(data) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(profile: UserProfile): Promise<void> {
  await AsyncStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
}

export async function getBalances(): Promise<AccountBalance[]> {
  try {
    const data = await AsyncStorage.getItem(BALANCES_KEY);
    return data ? JSON.parse(data) : [
      { currency: "USD", amount: 0 },
    ];
  } catch {
    return [{ currency: "USD", amount: 0 }];
  }
}

export async function updateBalance(currency: string, amount: number): Promise<void> {
  const balances = await getBalances();
  const index = balances.findIndex((b) => b.currency === currency);
  if (index !== -1) {
    balances[index].amount = amount;
  } else {
    balances.push({ currency, amount });
  }
  await AsyncStorage.setItem(BALANCES_KEY, JSON.stringify(balances));
}

export async function getAccounts(): Promise<Account[]> {
  try {
    const data = await AsyncStorage.getItem(ACCOUNTS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function getAccountById(id: string): Promise<Account | null> {
  const accounts = await getAccounts();
  return accounts.find((a) => a.id === id) || null;
}

export async function getSystemAccount(systemType: string): Promise<Account | null> {
  const accounts = await getAccounts();
  // البحث بـ systemType أولاً ثم بالـ ID كبديل للحسابات القديمة
  const idMap: Record<string, string> = {
    commission_earned: "sys_commission_earned",
    commission_paid: "sys_commission_paid",
    cash_box: "sys_cash_box",
    currency_trading: "sys_currency_trading",
    exchange_diff: "sys_exchange_diff",
  };
  return accounts.find((a) => a.systemType === systemType || a.id === idMap[systemType]) || null;
}

export async function saveAccount(account: Account): Promise<void> {
  const accounts = await getAccounts();
  accounts.unshift(account);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export async function getAccountCurrenciesWithTransactions(accountId: string): Promise<string[]> {
  const accountTransactions = await getTransactionsForAccount(accountId);
  const currencies = new Set<string>();
  
  accountTransactions.forEach((t) => {
    if (t.status !== "cancelled") {
      currencies.add(t.currency);
    }
  });
  
  return Array.from(currencies);
}

export async function updateAccount(id: string, updates: Partial<Account>): Promise<void> {
  const accounts = await getAccounts();
  const index = accounts.findIndex((a) => a.id === id);
  if (index !== -1) {
    accounts[index] = { ...accounts[index], ...updates };
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }
}

export async function updateAccountBalance(id: string, amountChange: number): Promise<void> {
  const accounts = await getAccounts();
  const index = accounts.findIndex((a) => a.id === id);
  if (index !== -1) {
    accounts[index].balance += amountChange;
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }
}

export async function updateAccountCurrencyBalance(id: string, currency: string, amountChange: number): Promise<void> {
  const accounts = await getAccounts();
  const index = accounts.findIndex((a) => a.id === id);
  if (index !== -1) {
    if (!accounts[index].balances) {
      accounts[index].balances = {};
    }
    const currentBalance = accounts[index].balances![currency] || 0;
    accounts[index].balances![currency] = currentBalance + amountChange;
    await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  }
}

export async function getAccountCurrencyBalance(id: string, currency: string): Promise<number> {
  const accounts = await getAccounts();
  const account = accounts.find((a) => a.id === id);
  if (account && account.balances) {
    return account.balances[currency] || 0;
  }
  return 0;
}

export async function deleteAccount(id: string): Promise<void> {
  const accounts = await getAccounts();
  const filtered = accounts.filter((a) => a.id !== id);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(filtered));
}

export async function getCommissions(): Promise<Commission[]> {
  try {
    const data = await AsyncStorage.getItem(COMMISSIONS_KEY);
    return data ? JSON.parse(data) : [];
  } catch {
    return [];
  }
}

export async function getCommissionsForAccount(accountId: string): Promise<Commission[]> {
  const commissions = await getCommissions();
  return commissions.filter(
    (c) => c.accountId === accountId || c.commissionAccountId === accountId
  );
}

export async function saveCommission(commission: Commission): Promise<void> {
  const commissions = await getCommissions();
  commissions.unshift(commission);
  await AsyncStorage.setItem(COMMISSIONS_KEY, JSON.stringify(commissions));
}

export async function updateCommission(id: string, updates: Partial<Commission>): Promise<void> {
  const commissions = await getCommissions();
  const index = commissions.findIndex((c) => c.id === id);
  if (index !== -1) {
    commissions[index] = { ...commissions[index], ...updates };
    await AsyncStorage.setItem(COMMISSIONS_KEY, JSON.stringify(commissions));
  }
}

export async function deleteCommission(id: string): Promise<void> {
  const commissions = await getCommissions();
  const filtered = commissions.filter((c) => c.id !== id);
  await AsyncStorage.setItem(COMMISSIONS_KEY, JSON.stringify(filtered));
}

export async function deleteCommissionByTransactionId(transactionId: string): Promise<void> {
  const commissions = await getCommissions();
  const filtered = commissions.filter((c) => c.transactionId !== transactionId);
  await AsyncStorage.setItem(COMMISSIONS_KEY, JSON.stringify(filtered));
}

export async function createCommissionFromTransaction(
  transactionId: string,
  commissionType: "earned" | "paid",
  amount: number,
  currency: string,
  description: string,
  clientAccountId?: string,
  clientAccountName?: string
): Promise<void> {
  const systemType = commissionType === "earned" ? "commission_earned" : "commission_paid";
  const commissionAccount = await getSystemAccount(systemType);

  const commission: Commission = {
    id: generateId(),
    type: commissionType,
    amount,
    currency,
    description,
    accountId: clientAccountId,
    accountName: clientAccountName,
    commissionAccountId: commissionAccount?.id,
    transactionId,
    status: "completed",
    createdAt: new Date().toISOString(),
  };

  await saveCommission(commission);

  if (commissionAccount) {
    // محققة: حساب العمولة دائن (+) | مدفوعة: حساب العمولة مدين (-)
    const commAccountChange = commissionType === "earned" ? amount : -amount;
    await updateAccountCurrencyBalance(commissionAccount.id, currency, commAccountChange);
  }

  if (clientAccountId) {
    if (commissionType === "earned") {
      // عمولة محصلة: العميل/الصندوق مدين (عليه)
      await updateAccountCurrencyBalance(clientAccountId, currency, -amount);
    } else {
      // عمولة مدفوعة: العميل/الصندوق دائن (له)
      await updateAccountCurrencyBalance(clientAccountId, currency, amount);
    }
  }
}

export async function createCommissionWithJournalEntry(
  mainTransactionId: string,
  commissionType: "earned" | "paid",
  amount: number,
  currency: string,
  clientAccount: Account,
  createdAt: string
): Promise<void> {
  const sysType = commissionType === "earned" ? "commission_earned" : "commission_paid";
  const commissionAccount = await getSystemAccount(sysType);

  let debitAccountId: string;
  let debitAccountName: string;
  let creditAccountId: string;
  let creditAccountName: string;

  if (commissionType === "earned") {
    debitAccountId = clientAccount.id;
    debitAccountName = clientAccount.name;
    creditAccountId = commissionAccount?.id || "sys_commission_earned";
    creditAccountName = commissionAccount?.name || "عمولات محققة";
  } else {
    debitAccountId = commissionAccount?.id || "sys_commission_paid";
    debitAccountName = commissionAccount?.name || "عمولات مدفوعة";
    creditAccountId = clientAccount.id;
    creditAccountName = clientAccount.name;
  }

  const commTx: Transaction = {
    id: generateId(),
    type: "journal_entry",
    amount,
    currency,
    accountId: debitAccountId,
    accountName: debitAccountName,
    toAccountId: creditAccountId,
    toAccountName: creditAccountName,
    notes: commissionType === "earned" ? "عمولة محققة - قيد مزدوج" : "عمولة مدفوعة - قيد مزدوج",
    status: "completed",
    createdAt,
  };

  await saveTransaction(commTx);
  await updateAccountCurrencyBalance(debitAccountId, currency, -amount);
  await updateAccountCurrencyBalance(creditAccountId, currency, amount);

  const commission: Commission = {
    id: generateId(),
    type: commissionType,
    amount,
    currency,
    description: commissionType === "earned" ? "عمولة محققة - قيد مزدوج" : "عمولة مدفوعة - قيد مزدوج",
    accountId: clientAccount.id,
    accountName: clientAccount.name,
    commissionAccountId: commissionAccount?.id,
    transactionId: mainTransactionId,
    status: "completed",
    createdAt,
  };

  await saveCommission(commission);
}

export async function reverseCommission(transactionId: string): Promise<void> {
  const commissions = await getCommissions();
  const commission = commissions.find((c) => c.transactionId === transactionId);

  if (commission) {
    const currency = commission.currency || "USD";
    if (commission.commissionAccountId) {
      await updateAccountCurrencyBalance(commission.commissionAccountId, currency, -commission.amount);
    }

    if (commission.accountId) {
      if (commission.type === "earned") {
        // عكس العمولة المحصلة: كان مدين → نرجعه دائن
        await updateAccountCurrencyBalance(commission.accountId, currency, commission.amount);
      } else {
        // عكس العمولة المدفوعة: كان دائن → نرجعه مدين
        await updateAccountCurrencyBalance(commission.accountId, currency, -commission.amount);
      }
    }

    await deleteCommission(commission.id);
  }
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}

export async function recalculateAllBalances(): Promise<void> {
  const accounts = await getAccounts();
  const transactions = await getTransactions();
  const commissions = await getCommissions();

  // Reset all balances
  for (const acc of accounts) {
    acc.balance = 0;
    acc.balances = {};
  }

  // Process transactions (oldest first)
  const sortedTxns = [...transactions].sort((a, b) => 
    new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  );

  for (const t of sortedTxns) {
    if (t.status === "cancelled") continue;
    const currency = t.currency || "USD";

    if (t.type === "currency_exchange") {
      // Currency exchange has special handling
      const isSell = t.notes?.includes("بيع");
      const isBuy = t.notes?.includes("شراء");
      const isCash = t.notes?.includes("نقدي");

      if (isCash) {
        // نقدي: الصندوق دائماً عكس حساب التداول
        const cashBox = accounts.find(a => a.id === "sys_cash_box");
        const trading = accounts.find(a => a.id === "sys_currency_trading");
        if (cashBox && trading) {
          if (isSell) {
            // بيع: التداول مدين بالعملة، دائن بالدينار → الصندوق عكسه
            if (!cashBox.balances) cashBox.balances = {};
            if (!trading.balances) trading.balances = {};
            trading.balances[currency] = (trading.balances[currency] || 0) - t.amount;
            cashBox.balances[currency] = (cashBox.balances[currency] || 0) + t.amount;
            if (t.toAmount) {
              trading.balances["IQD"] = (trading.balances["IQD"] || 0) + t.toAmount;
              cashBox.balances["IQD"] = (cashBox.balances["IQD"] || 0) - t.toAmount;
            }
          } else if (isBuy) {
            // شراء: التداول دائن بالعملة، مدين بالدينار → الصندوق عكسه
            if (!cashBox.balances) cashBox.balances = {};
            if (!trading.balances) trading.balances = {};
            trading.balances[currency] = (trading.balances[currency] || 0) + t.amount;
            cashBox.balances[currency] = (cashBox.balances[currency] || 0) - t.amount;
            if (t.toAmount) {
              trading.balances["IQD"] = (trading.balances["IQD"] || 0) - t.toAmount;
              cashBox.balances["IQD"] = (cashBox.balances["IQD"] || 0) + t.toAmount;
            }
          }
        }
      } else {
        // Deferred mode - affects client account
        const clientAcc = accounts.find(a => a.id === t.accountId);
        const trading = accounts.find(a => a.id === "sys_currency_trading");
        if (clientAcc && trading) {
          if (!clientAcc.balances) clientAcc.balances = {};
          if (!trading.balances) trading.balances = {};
          if (isSell) {
            // Sell to client: client gets foreign (owes us), owes IQD
            trading.balances[currency] = (trading.balances[currency] || 0) - t.amount;
            clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) + t.amount;
            if (t.toAmount) {
              clientAcc.balances["IQD"] = (clientAcc.balances["IQD"] || 0) - t.toAmount;
              trading.balances["IQD"] = (trading.balances["IQD"] || 0) + t.toAmount;
            }
          } else if (isBuy) {
            // Buy from client: client loses foreign, gets IQD
            clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) - t.amount;
            trading.balances[currency] = (trading.balances[currency] || 0) + t.amount;
            if (t.toAmount) {
              trading.balances["IQD"] = (trading.balances["IQD"] || 0) - t.toAmount;
              clientAcc.balances["IQD"] = (clientAcc.balances["IQD"] || 0) + t.toAmount;
            }
          }
        }
      }
      continue;
    }

    // Handle cash transactions that affect cash_box
    const isCashTransaction = t.senderName && !t.accountId;
    
    if (t.type === "bank_deposit" && isCashTransaction) {
      // إيداع بنكي نقدي: البنك دائن (له)، الصندوق مدين (عليه)
      const cashBox = accounts.find(a => a.id === "sys_cash_box");
      const bankAcc = accounts.find(a => a.id === t.toAccountId);
      if (cashBox) {
        if (!cashBox.balances) cashBox.balances = {};
        cashBox.balances[currency] = (cashBox.balances[currency] || 0) - t.amount;
      }
      if (bankAcc) {
        if (!bankAcc.balances) bankAcc.balances = {};
        bankAcc.balances[currency] = (bankAcc.balances[currency] || 0) + t.amount;
      }
      continue;
    }

    if ((t.type === "transfer" || t.type === "outgoing_transfer") && isCashTransaction) {
      const cashBox = accounts.find(a => a.id === "sys_cash_box");
      if (cashBox) {
        if (!cashBox.balances) cashBox.balances = {};
        if (t.type === "transfer") {
          // حوالة واردة نقدي: ندفع للمستفيد من الصندوق → دائن (أقل سالب)
          cashBox.balances[currency] = (cashBox.balances[currency] || 0) + t.amount;
        } else {
          // حوالة صادرة نقدي: نستلم نقد من الزبون → مدين (أكثر سالب)
          cashBox.balances[currency] = (cashBox.balances[currency] || 0) - t.amount;
        }
      }

      // تحديث رصيد المسؤول عن التسليم
      const deliveryAcc = accounts.find(a => a.id === t.toAccountId);
      if (deliveryAcc) {
        if (!deliveryAcc.balances) deliveryAcc.balances = {};
        if (t.type === "transfer") {
          // واردة: المسؤول استلم نقد منا ليسلم → مدين
          deliveryAcc.balances[currency] = (deliveryAcc.balances[currency] || 0) - t.amount;
        } else {
          // صادرة: المسؤول عليه تسليم → دائن
          deliveryAcc.balances[currency] = (deliveryAcc.balances[currency] || 0) + t.amount;
        }
      }
      continue;
    }

    if (t.type === "receipt") {
      // قبض: الزبون (accountId) يصير موجب (دائن/له) والصندوق (toAccountId) يزيد بالسالب (مدين)
      const clientAcc = accounts.find(a => a.id === t.accountId);
      const cashAcc = accounts.find(a => a.id === t.toAccountId);
      if (clientAcc) {
        if (!clientAcc.balances) clientAcc.balances = {};
        clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) + t.amount;
      }
      if (cashAcc) {
        if (!cashAcc.balances) cashAcc.balances = {};
        cashAcc.balances[currency] = (cashAcc.balances[currency] || 0) - t.amount;
      }
    } else if (t.type === "payment") {
      // صرف: الزبون (toAccountId) ينقص (مدين) والصندوق (accountId) يقل بالسالب (يرجع باتجاه الصفر)
      const cashAcc = accounts.find(a => a.id === t.accountId);
      const clientAcc = accounts.find(a => a.id === t.toAccountId);
      if (clientAcc) {
        if (!clientAcc.balances) clientAcc.balances = {};
        clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) - t.amount;
      }
      if (cashAcc) {
        if (!cashAcc.balances) cashAcc.balances = {};
        cashAcc.balances[currency] = (cashAcc.balances[currency] || 0) + t.amount;
      }
    } else if (t.type === "journal_entry") {
      if (t.journalLines && t.journalLines.length > 0) {
        for (const line of t.journalLines) {
          const acc = accounts.find(a => a.id === line.accountId);
          if (!acc) continue;
          if (acc.systemType === "commission_earned" || acc.systemType === "commission_paid" ||
              acc.id === "sys_commission_earned" || acc.id === "sys_commission_paid") continue;
          if (!acc.balances) acc.balances = {};
          acc.balances[currency] = (acc.balances[currency] || 0) + line.credit - line.debit;
        }
      } else {
        // Simple journal entry: debit from accountId, credit to toAccountId
        const debitAcc = accounts.find(a => a.id === t.accountId);
        const creditAcc = accounts.find(a => a.id === t.toAccountId);
        if (debitAcc &&
            debitAcc.systemType !== "commission_earned" && debitAcc.systemType !== "commission_paid" &&
            debitAcc.id !== "sys_commission_earned" && debitAcc.id !== "sys_commission_paid") {
          if (!debitAcc.balances) debitAcc.balances = {};
          debitAcc.balances[currency] = (debitAcc.balances[currency] || 0) - t.amount;
        }
        if (creditAcc &&
            creditAcc.systemType !== "commission_earned" && creditAcc.systemType !== "commission_paid" &&
            creditAcc.id !== "sys_commission_earned" && creditAcc.id !== "sys_commission_paid") {
          if (!creditAcc.balances) creditAcc.balances = {};
          creditAcc.balances[currency] = (creditAcc.balances[currency] || 0) + t.amount;
        }
      }
    } else if (t.type === "accounting_entry" && t.journalLines) {
      // حسابات العمولة: تُحدَّث حصراً من سجلات العمولة وليس من القيود
      for (const line of t.journalLines) {
        const acc = accounts.find(a => a.id === line.accountId);
        if (!acc) continue;
        if (acc.systemType === "commission_earned" || acc.systemType === "commission_paid" ||
            acc.id === "sys_commission_earned" || acc.id === "sys_commission_paid") continue;
        if (!acc.balances) acc.balances = {};
        const lineCurrency = t.currency || currency;
        acc.balances[lineCurrency] = (acc.balances[lineCurrency] || 0) + line.credit - line.debit;
      }
    } else {
      // Other transaction types: general debit/credit pattern
      if (t.accountId) {
        const debitAcc = accounts.find(a => a.id === t.accountId);
        if (debitAcc &&
            debitAcc.systemType !== "commission_earned" && debitAcc.systemType !== "commission_paid" &&
            debitAcc.id !== "sys_commission_earned" && debitAcc.id !== "sys_commission_paid") {
          if (!debitAcc.balances) debitAcc.balances = {};
          debitAcc.balances[currency] = (debitAcc.balances[currency] || 0) - t.amount;
        }
      }
      if (t.toAccountId) {
        const creditAcc = accounts.find(a => a.id === t.toAccountId);
        if (creditAcc &&
            creditAcc.systemType !== "commission_earned" && creditAcc.systemType !== "commission_paid" &&
            creditAcc.id !== "sys_commission_earned" && creditAcc.id !== "sys_commission_paid") {
          if (!creditAcc.balances) creditAcc.balances = {};
          creditAcc.balances[currency] = (creditAcc.balances[currency] || 0) + t.amount;
        }
      }
    }
  }

  // Process commissions
  for (const c of commissions) {
    if (c.status !== "completed") continue;
    const currency = c.currency || "USD";

    if (c.type === "earned") {
      // عمولة محصلة: العميل/الصندوق يدفع لنا → مدين (عليه)
      const clientAcc = accounts.find(a => a.id === c.accountId);
      const commAcc = accounts.find(a => a.id === c.commissionAccountId);
      if (clientAcc) {
        if (!clientAcc.balances) clientAcc.balances = {};
        clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) - c.amount;
      }
      if (commAcc) {
        if (!commAcc.balances) commAcc.balances = {};
        commAcc.balances[currency] = (commAcc.balances[currency] || 0) + c.amount;
      }
    } else if (c.type === "paid") {
      // عمولة مدفوعة: ندفع للعميل → العميل دائن (له)، حساب العمولات مدين (عليه)
      const clientAcc = accounts.find(a => a.id === c.accountId);
      const commAcc = accounts.find(a => a.id === c.commissionAccountId);
      if (clientAcc) {
        if (!clientAcc.balances) clientAcc.balances = {};
        clientAcc.balances[currency] = (clientAcc.balances[currency] || 0) + c.amount;
      }
      if (commAcc) {
        if (!commAcc.balances) commAcc.balances = {};
        commAcc.balances[currency] = (commAcc.balances[currency] || 0) - c.amount;
      }
    }
  }

  // Save updated accounts
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
  console.log("=== BALANCES RECALCULATED ===");
}

const SYSTEM_ACCOUNT_NAME_MAP: Record<string, string> = {
  "عمولات محققه": "sys_commission_earned",
  "عمولات مدفوعه": "sys_commission_paid",
  "بيع و شراء": "sys_currency_trading",
};

function getAccountTypeForName(name: string): Account["type"] {
  if (name.startsWith("صندوق")) return "cash";
  if (name === "سوبر كي" || name === "زين كاش" || name === "بطاقة نيو") return "bank";
  if (name.startsWith("عطاء")) return "supplier";
  if (name === "نقد في الطريق") return "cash";
  return "client";
}

export async function importExcelData(fileUri: string, fileName: string, mimeType?: string): Promise<{ accountsCreated: number; transactionsImported: number }> {
  const baseUrl = getApiUrl();
  const url = new URL("/api/import/excel-data", baseUrl);

  let base64: string;
  try {
    base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: "base64" as any,
    });
  } catch (readErr: any) {
    throw new Error("فشل قراءة الملف: " + (readErr?.message || "خطأ غير معروف"));
  }

  if (!base64 || base64.length === 0) {
    throw new Error("الملف فارغ");
  }

  const res = await fetch(url.href, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileData: base64, fileName }),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`فشل رفع الملف (${res.status}): ${errBody}`);
  }
  const json = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error || "استجابة غير صالحة من السيرفر");
  }

  const existingAccounts = await getAccounts();
  let accountsCreated = 0;
  let transactionsImported = 0;

  const findAccountByName = (name: string): Account | undefined => {
    const trimmed = name.trim();
    return existingAccounts.find(a => a.name.trim().toLowerCase() === trimmed.toLowerCase());
  };

  const getOrCreateAccount = (name: string, type: Account["type"], phone?: string, address?: string): string => {
    const systemId = SYSTEM_ACCOUNT_NAME_MAP[name.trim()];
    if (systemId) return systemId;

    const existing = findAccountByName(name);
    if (existing) return existing.id;

    const id = generateId();
    const newAccount: Account = {
      id,
      name: name.trim(),
      type,
      currency: "IQD",
      currencies: ["IQD"],
      balance: 0,
      balances: {},
      phone: phone || "",
      address: address || "",
      createdAt: new Date().toISOString(),
    };
    existingAccounts.push(newAccount);
    accountsCreated++;
    return id;
  };

  const allTransactions = await getTransactions();

  for (const accountData of json.data) {
    const mainAccountId = getOrCreateAccount(
      accountData.accountName,
      "client",
      accountData.phone,
      accountData.address
    );

    for (const refName of accountData.referencedAccounts || []) {
      if (!refName.trim()) continue;
      const systemId = SYSTEM_ACCOUNT_NAME_MAP[refName.trim()];
      if (systemId) continue;
      getOrCreateAccount(refName, getAccountTypeForName(refName));
    }

    for (const txn of accountData.transactions || []) {
      const amount = txn.debit > 0 ? txn.debit : txn.credit;
      if (amount <= 0) continue;

      const isDebit = txn.debit > 0;
      const details = txn.fullDetails || txn.details || "";
      const counterPartyName = (txn.counterParty || "").trim();

      let accountId: string;
      let toAccountId: string;

      if (isDebit) {
        accountId = mainAccountId;
        if (counterPartyName) {
          const cpSystemId = SYSTEM_ACCOUNT_NAME_MAP[counterPartyName];
          toAccountId = cpSystemId || getOrCreateAccount(counterPartyName, getAccountTypeForName(counterPartyName));
        } else if (details.includes("آجل#")) {
          toAccountId = "sys_currency_trading";
        } else if (details.includes("تسديد") || details.includes("باليد") || details.includes("سحب")) {
          toAccountId = "sys_cash_box";
        } else {
          toAccountId = "sys_cash_box";
        }
      } else {
        toAccountId = mainAccountId;
        if (counterPartyName) {
          const cpSystemId = SYSTEM_ACCOUNT_NAME_MAP[counterPartyName];
          accountId = cpSystemId || getOrCreateAccount(counterPartyName, getAccountTypeForName(counterPartyName));
        } else if (details.includes("تسديد") || details.includes("باليد") || details.includes("ايداع")) {
          accountId = "sys_cash_box";
        } else {
          accountId = "sys_cash_box";
        }
      }

      const transaction: Transaction = {
        id: generateId(),
        type: "journal_entry",
        amount,
        currency: "IQD",
        accountId,
        toAccountId,
        notes: details,
        status: "completed",
        createdAt: txn.date || new Date().toISOString(),
      };

      allTransactions.unshift(transaction);
      transactionsImported++;
    }
  }

  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(existingAccounts));
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(allTransactions));

  await recalculateAllBalances();

  return { accountsCreated, transactionsImported };
}

export async function importBalanceSheet(fileUri: string, fileName: string, mimeType?: string): Promise<{ accountsCreated: number; balancesSet: number }> {
  const baseUrl = getApiUrl();
  const url = new URL("/api/import/balance-sheet", baseUrl);

  let base64: string;
  try {
    base64 = await FileSystem.readAsStringAsync(fileUri, {
      encoding: "base64" as any,
    });
  } catch (readErr: any) {
    throw new Error("فشل قراءة الملف: " + (readErr?.message || "خطأ غير معروف"));
  }

  if (!base64 || base64.length === 0) {
    throw new Error("الملف فارغ");
  }

  const res = await fetch(url.href, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fileData: base64, fileName }),
  });
  if (!res.ok) {
    const errBody = await res.text().catch(() => "");
    throw new Error(`فشل رفع الملف (${res.status}): ${errBody}`);
  }
  const json = await res.json();
  if (!json.success || !json.data) {
    throw new Error(json.error || "استجابة غير صالحة من السيرفر");
  }

  const existingAccounts = await getAccounts();
  const allTransactions = await getTransactions();
  let accountsCreated = 0;
  let balancesSet = 0;

  const findAccountByName = (name: string): Account | undefined => {
    const trimmed = name.trim();
    return existingAccounts.find(a => a.name.trim().toLowerCase() === trimmed.toLowerCase());
  };

  const getOrCreateAccount = (name: string): string => {
    const systemId = SYSTEM_ACCOUNT_NAME_MAP[name.trim()];
    if (systemId) return systemId;

    const existing = findAccountByName(name);
    if (existing) return existing.id;

    const id = generateId();
    const acctType = getAccountTypeForName(name);
    const newAccount: Account = {
      id,
      name: name.trim(),
      type: acctType,
      currency: "IQD",
      currencies: ["IQD"],
      balance: 0,
      balances: {},
      phone: "",
      address: "",
      createdAt: new Date().toISOString(),
    };
    existingAccounts.push(newAccount);
    accountsCreated++;
    return id;
  };

  const cashBoxId = "sys_cash_box";

  for (const item of json.data) {
    const name = item.name?.trim();
    if (!name) continue;

    const balance = Number(item.balance) || 0;
    if (balance === 0) {
      getOrCreateAccount(name);
      continue;
    }

    const accountId = getOrCreateAccount(name);
    const absBalance = Math.abs(balance);

    let debitAccId: string;
    let creditAccId: string;

    if (balance < 0) {
      debitAccId = accountId;
      creditAccId = cashBoxId;
    } else {
      debitAccId = cashBoxId;
      creditAccId = accountId;
    }

    const transaction: Transaction = {
      id: generateId(),
      type: "journal_entry",
      amount: absBalance,
      currency: "IQD",
      accountId: debitAccId,
      toAccountId: creditAccId,
      notes: `رصيد افتتاحي - ${name}`,
      status: "completed",
      createdAt: new Date().toISOString(),
    };

    allTransactions.unshift(transaction);
    balancesSet++;
  }

  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(existingAccounts));
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(allTransactions));

  await recalculateAllBalances();

  return { accountsCreated, balancesSet };
}
