import AsyncStorage from "@react-native-async-storage/async-storage";
import { Transaction, UserProfile, AccountBalance } from "@/types/transaction";

const TRANSACTIONS_KEY = "@mohaseb_transactions";
const PROFILE_KEY = "@mohaseb_profile";
const BALANCES_KEY = "@mohaseb_balances";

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

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).substr(2, 9);
}
