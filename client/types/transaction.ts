export type TransactionType = "transfer" | "exchange" | "receipt" | "payment" | "outgoing_transfer" | "bank_deposit" | "journal_entry" | "accounting_entry" | "currency_exchange";
export type TransactionStatus = "pending" | "completed" | "cancelled";
export type CommissionType = "earned" | "paid" | "none";

export interface JournalLine {
  accountId: string;
  accountName: string;
  debit: number;
  credit: number;
  description?: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  currency: string;
  toCurrency?: string;
  toAmount?: number;
  exchangeRate?: number;
  recipient?: string;
  senderName?: string;
  beneficiaryName?: string;
  accountId?: string;
  accountName?: string;
  toAccountId?: string;
  toAccountName?: string;
  bankName?: string;
  receivingCity?: string;
  commissionType?: CommissionType;
  commissionAmount?: number;
  commissionAccountId?: string;
  journalLines?: JournalLine[];
  entryNumber?: number;
  notes?: string;
  isClosingEntry?: boolean;
  dueDate?: string;
  status: TransactionStatus;
  createdAt: string;
  updatedAt?: string;
}

export interface CurrencyBalance {
  [currency: string]: number;
}

export interface Account {
  id: string;
  name: string;
  type: "client" | "supplier" | "bank" | "cash" | "expense" | "revenue" | "system";
  systemType?: "commission_earned" | "commission_paid" | "exchange_diff" | "cash_box" | "currency_trading";
  currency: string;
  currencies?: string[];
  balance: number;
  balances?: CurrencyBalance;
  address?: string;
  phone?: string;
  isLocked?: boolean;
  isEssential?: boolean;
  createdAt: string;
}

export interface Commission {
  id: string;
  type: "earned" | "paid";
  amount: number;
  currency: string;
  description: string;
  accountId?: string;
  accountName?: string;
  commissionAccountId?: string;
  transactionId?: string;
  status: "pending" | "completed";
  createdAt: string;
}

export interface AccountBalance {
  currency: string;
  amount: number;
}

export interface UserProfile {
  name: string;
  email: string;
  avatar?: string;
}

export const CURRENCIES = [
  { code: "USD", name: "دولار أمريكي", symbol: "$", countryCode: "us" },
  { code: "EUR", name: "يورو", symbol: "€", countryCode: "eu" },
  { code: "GBP", name: "جنيه إسترليني", symbol: "£", countryCode: "gb" },
  { code: "SAR", name: "ريال سعودي", symbol: "﷼", countryCode: "sa" },
  { code: "AED", name: "درهم إماراتي", symbol: "د.إ", countryCode: "ae" },
  { code: "KWD", name: "دينار كويتي", symbol: "د.ك", countryCode: "kw" },
  { code: "IQD", name: "دينار عراقي", symbol: "د.ع", countryCode: "iq" },
  { code: "JOD", name: "دينار أردني", symbol: "د.أ", countryCode: "jo" },
  { code: "EGP", name: "جنيه مصري", symbol: "ج.م", countryCode: "eg" },
  { code: "TRY", name: "ليرة تركية", symbol: "₺", countryCode: "tr" },
];

export const getCurrencyCountryCode = (code: string): string => {
  return CURRENCIES.find((c) => c.code === code)?.countryCode || "";
};

export const getFlagUrl = (countryCode: string, size: number = 24): string => {
  return `https://flagcdn.com/w${size}/${countryCode}.png`;
};

export const ACCOUNT_TYPES = [
  { code: "client", name: "عميل" },
  { code: "supplier", name: "مورد" },
  { code: "bank", name: "بنك" },
  { code: "cash", name: "صندوق" },
  { code: "expense", name: "مصاريف" },
  { code: "revenue", name: "إيرادات" },
];

export const SYSTEM_ACCOUNTS = [
  { id: "sys_commission_earned", name: "عمولات محققة", type: "system", systemType: "commission_earned" },
  { id: "sys_commission_paid", name: "عمولات مدفوعة", type: "system", systemType: "commission_paid" },
  { id: "sys_exchange_diff", name: "فروقات صرف العملات", type: "system", systemType: "exchange_diff" },
  { id: "sys_currency_trading", name: "بيع و شراء العملات", type: "system", systemType: "currency_trading" },
  { id: "sys_cash_box", name: "الصندوق الرئيسي", type: "system", systemType: "cash_box" },
];

export const COMMISSION_TYPES = [
  { code: "earned", name: "محصلة (لنا)" },
  { code: "paid", name: "علينا" },
  { code: "none", name: "بدون عمولة" },
];

export const EXCHANGE_RATES: Record<string, Record<string, number>> = {
  USD: { EUR: 0.92, GBP: 0.79, SAR: 3.75, AED: 3.67, KWD: 0.31, IQD: 1310, JOD: 0.71, EGP: 30.9, TRY: 32.5 },
  EUR: { USD: 1.09, GBP: 0.86, SAR: 4.08, AED: 4.0, KWD: 0.34, IQD: 1428, JOD: 0.77, EGP: 33.7, TRY: 35.4 },
  GBP: { USD: 1.27, EUR: 1.16, SAR: 4.76, AED: 4.66, KWD: 0.39, IQD: 1663, JOD: 0.9, EGP: 39.2, TRY: 41.2 },
  SAR: { USD: 0.27, EUR: 0.25, GBP: 0.21, AED: 0.98, KWD: 0.08, IQD: 349, JOD: 0.19, EGP: 8.24, TRY: 8.67 },
  AED: { USD: 0.27, EUR: 0.25, GBP: 0.21, SAR: 1.02, KWD: 0.08, IQD: 357, JOD: 0.19, EGP: 8.42, TRY: 8.86 },
  KWD: { USD: 3.25, EUR: 2.98, GBP: 2.56, SAR: 12.19, AED: 11.94, IQD: 4258, JOD: 2.3, EGP: 100.4, TRY: 105.6 },
  IQD: { USD: 0.00076, EUR: 0.0007, GBP: 0.0006, SAR: 0.0029, AED: 0.0028, KWD: 0.00024, JOD: 0.00054, EGP: 0.024, TRY: 0.025 },
  JOD: { USD: 1.41, EUR: 1.29, GBP: 1.11, SAR: 5.28, AED: 5.17, KWD: 0.43, IQD: 1845, EGP: 43.5, TRY: 45.8 },
  EGP: { USD: 0.032, EUR: 0.03, GBP: 0.026, SAR: 0.12, AED: 0.12, KWD: 0.01, IQD: 42.4, JOD: 0.023, TRY: 1.05 },
  TRY: { USD: 0.031, EUR: 0.028, GBP: 0.024, SAR: 0.12, AED: 0.11, KWD: 0.0095, IQD: 40.3, JOD: 0.022, EGP: 0.95 },
};

export function getCurrencySymbol(code: string): string {
  const currency = CURRENCIES.find((c) => c.code === code);
  return currency?.symbol || code;
}

export function formatCurrency(amount: number, currency: string): string {
  const symbol = getCurrencySymbol(currency);
  const hasDecimals = amount % 1 !== 0;
  const formatted = amount.toLocaleString("en-US", { 
    minimumFractionDigits: hasDecimals ? 2 : 0, 
    maximumFractionDigits: 2 
  });
  return `${symbol} ${formatted}`;
}

export function formatAmountInput(text: string): string {
  const cleaned = text.replace(/[^0-9.]/g, "");
  const parts = cleaned.split(".");
  const intPart = parts[0] || "";
  const formatted = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (parts.length > 1) {
    return `${formatted}.${parts[1]}`;
  }
  return formatted;
}

export function parseAmountInput(text: string): string {
  return text.replace(/,/g, "");
}

export function getExchangeRate(from: string, to: string): number {
  if (from === to) return 1;
  return EXCHANGE_RATES[from]?.[to] || 1;
}

export function getAccountTypeName(type: string, systemType?: string): string {
  if (type === "system") {
    switch (systemType) {
      case "commission_earned": return "عمولات محققة";
      case "commission_paid": return "عمولات مدفوعة";
      case "exchange_diff": return "فروقات صرف";
      case "cash_box": return "الصندوق الرئيسي";
      case "currency_trading": return "بيع وشراء العملات";
      default: return "حساب نظام";
    }
  }
  const accountType = ACCOUNT_TYPES.find((t) => t.code === type);
  return accountType?.name || type;
}

export function getTransactionTypeName(type: TransactionType): string {
  switch (type) {
    case "transfer": return "حوالة واردة";
    case "outgoing_transfer": return "حوالة صادرة";
    case "bank_deposit": return "إيداع بنكي";
    case "journal_entry": return "قيد مزدوج";
    case "accounting_entry": return "قيد محاسبي";
    case "receipt": return "قبض";
    case "payment": return "صرف";
    case "exchange": return "صرف عملات";
    case "currency_exchange": return "بيع/شراء عملات";
    default: return "معاملة";
  }
}

export function getTransactionStatusName(status: TransactionStatus): string {
  switch (status) {
    case "pending": return "معلق";
    case "completed": return "مكتمل";
    case "cancelled": return "ملغي";
    default: return status;
  }
}
