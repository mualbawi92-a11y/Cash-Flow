import AsyncStorage from "@react-native-async-storage/async-storage";
import { Transaction, UserProfile, AccountBalance, Account, Commission, SYSTEM_ACCOUNTS } from "@/types/transaction";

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
      if (!accounts.find((a) => a.id === sysAccount.id)) {
        const newAccount: Account = {
          id: sysAccount.id,
          name: sysAccount.name,
          type: "system" as any,
          systemType: sysAccount.systemType as any,
          currency: "USD",
          balance: 0,
          createdAt: new Date().toISOString(),
        };
        accounts.push(newAccount);
        needsUpdate = true;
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

export async function cancelTransaction(id: string): Promise<void> {
  await updateTransaction(id, { status: "cancelled" });
}

export async function getTransactionsForAccount(accountId: string): Promise<Transaction[]> {
  const transactions = await getTransactions();
  return transactions.filter(
    (t) => t.accountId === accountId || t.toAccountId === accountId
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
  return accounts.find((a) => a.type === "system" && a.systemType === systemType) || null;
}

export async function saveAccount(account: Account): Promise<void> {
  const accounts = await getAccounts();
  accounts.unshift(account);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

export async function getAccountCurrenciesWithTransactions(accountId: string): Promise<string[]> {
  const transactions = await getTransactions();
  const currencies = new Set<string>();
  
  transactions.forEach((t) => {
    if ((t.accountId === accountId || t.toAccountId === accountId) && t.status !== "cancelled") {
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
    await updateAccountBalance(commissionAccount.id, amount);
  }

  if (clientAccountId) {
    if (commissionType === "earned") {
      await updateAccountBalance(clientAccountId, -amount);
    } else {
      await updateAccountBalance(clientAccountId, amount);
    }
  }
}

export async function reverseCommission(transactionId: string): Promise<void> {
  const commissions = await getCommissions();
  const commission = commissions.find((c) => c.transactionId === transactionId);

  if (commission) {
    if (commission.commissionAccountId) {
      await updateAccountBalance(commission.commissionAccountId, -commission.amount);
    }

    if (commission.accountId) {
      if (commission.type === "earned") {
        await updateAccountBalance(commission.accountId, commission.amount);
      } else {
        await updateAccountBalance(commission.accountId, -commission.amount);
      }
    }

    await deleteCommission(commission.id);
  }
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}
