import AsyncStorage from "@react-native-async-storage/async-storage";
import { Transaction, UserProfile, AccountBalance, Account, Commission } from "@/types/transaction";

const TRANSACTIONS_KEY = "@mohaseb_transactions";
const PROFILE_KEY = "@mohaseb_profile";
const BALANCES_KEY = "@mohaseb_balances";
const ACCOUNTS_KEY = "@mohaseb_accounts";
const COMMISSIONS_KEY = "@mohaseb_commissions";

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
    transactions[index] = { ...transactions[index], ...updates };
    await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(transactions));
  }
}

export async function deleteTransaction(id: string): Promise<void> {
  const transactions = await getTransactions();
  const filtered = transactions.filter((t) => t.id !== id);
  await AsyncStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(filtered));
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
      { currency: "USD", amount: 10000 },
      { currency: "EUR", amount: 5000 },
      { currency: "SAR", amount: 25000 },
    ];
  } catch {
    return [
      { currency: "USD", amount: 10000 },
      { currency: "EUR", amount: 5000 },
      { currency: "SAR", amount: 25000 },
    ];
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

export async function saveAccount(account: Account): Promise<void> {
  const accounts = await getAccounts();
  accounts.unshift(account);
  await AsyncStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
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

export async function createCommissionFromTransaction(
  transactionId: string,
  commissionType: "earned" | "paid",
  amount: number,
  currency: string,
  description: string,
  accountId?: string,
  accountName?: string
): Promise<void> {
  const commission: Commission = {
    id: generateId(),
    type: commissionType,
    amount,
    currency,
    description,
    accountId,
    accountName,
    transactionId,
    status: "completed",
    createdAt: new Date().toISOString(),
  };
  await saveCommission(commission);
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}
