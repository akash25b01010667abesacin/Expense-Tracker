import type {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  MonthlyBudgetRule,
  PredictionReport,
  ReceiptScanResult,
  RecurringTransaction,
  SavingsGoal,
  TransactionRecord,
  UserProfile,
} from '../types/finance';
import { supabaseData } from './supabaseData';

let authTokenMemory: string | null = null;
let activeAuthProvider: 'supabase' | 'demo' = 'demo';

export function setInMemoryAuthToken(token: string | null) {
  authTokenMemory = token;
}

export function getInMemoryAuthToken(): string | null {
  return authTokenMemory;
}

export function setActiveAuthProvider(provider: 'supabase' | 'demo') {
  activeAuthProvider = provider;
}

export function getActiveAuthProvider(): 'supabase' | 'demo' {
  return activeAuthProvider;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (authTokenMemory) {
    headers.set('Authorization', `Bearer ${authTokenMemory}`);
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok) {
    if (contentType.includes('application/json')) {
      const errJson = (await res.json()) as { error?: string };
      throw new Error(errJson.error || `Request failed (${res.status})`);
    }
    throw new Error(`Request failed (${res.status})`);
  }

  if (contentType.includes('application/json')) {
    return (await res.json()) as T;
  }
  return (await res.text()) as unknown as T;
}

export const api = {
  // Auth (Local / Demo fallback)
  login: (email: string, password: string) =>
    request<{ token: string; user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (fullName: string, email: string, password: string, currencyCode = 'INR') =>
    request<{ token: string; user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password, currencyCode }),
    }),
  loginDemo: () =>
    request<{ token: string; user: UserProfile }>('/api/auth/demo', {
      method: 'POST',
    }),
  forgotPassword: (email: string, newPassword: string) =>
    request<{ message: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email, newPassword }),
    }),
  getMe: () => request<UserProfile>('/api/auth/me'),
  updateProfile: (fullName: string, currencyCode: string) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.updateProfile(fullName, currencyCode)
      : request<UserProfile>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ fullName, currencyCode }),
        }),

  // Transactions
  getTransactions: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.getTransactions()
      : request<{ transactions: TransactionRecord[] }>('/api/transactions'),
  createTransaction: (payload: {
    Transaction_Date: string;
    Description: string;
    Amount: number;
    Transaction_Type: string;
    Category: string;
    Payment_Method: string;
    Merchant: string;
    Notes?: string;
  }) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.createTransaction(payload)
      : request<{ transaction: TransactionRecord }>('/api/transactions', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updateTransaction: (
    id: string,
    payload: Partial<{
      Transaction_Date: string;
      Description: string;
      Amount: number;
      Transaction_Type: string;
      Category: string;
      Payment_Method: string;
      Merchant: string;
      Notes: string;
    }>
  ) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.updateTransaction(id, payload)
      : request<{ transaction: TransactionRecord }>(`/api/transactions/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }),
  deleteTransaction: (id: string) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.deleteTransaction(id)
      : request<{ deleted: boolean }>(`/api/transactions/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  seedSampleTransactions: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.seedSampleTransactions()
      : request<{ importedCount: number }>('/api/transactions/seed-sample', { method: 'POST' }),

  // Budgets & Notifications
  getBudgets: (month: number, year: number) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.evaluateBudgets(month, year)
      : request<{
          budgets: Array<MonthlyBudgetRule & { id: number }>;
          evaluations: BudgetEvaluationRow[];
          newlyInsertedCount: number;
          skippedDuplicateCount: number;
        }>(`/api/budgets?month=${month}&year=${year}`),
  upsertBudget: (payload: {
    category: string;
    monthlyLimit: number;
    month: number;
    year: number;
  }) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.upsertBudget(payload)
      : request<{
          budget: MonthlyBudgetRule & { id: number };
          evaluations: BudgetEvaluationRow[];
          newlyInsertedCount: number;
          skippedDuplicateCount: number;
        }>('/api/budgets', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  getNotifications: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.getNotifications()
      : request<{ notifications: BudgetAlertRecord[] }>('/api/notifications'),
  markAllNotificationsRead: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.markAllNotificationsRead()
      : request<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  // Predictions (Server-side calculation using authenticated Supabase or local data)
  getMonthlyPredictions: () => request<PredictionReport>('/api/predictions/monthly'),

  // Savings Goals
  getSavingsGoals: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.getSavingsGoals()
      : request<{ goals: SavingsGoal[] }>('/api/savings'),
  createSavingsGoal: (payload: {
    title: string;
    targetAmount: number;
    targetDate: string;
    currentAmount?: number;
  }) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.createSavingsGoal(payload)
      : request<{ goal: SavingsGoal }>('/api/savings', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updateSavingsGoal: (
    id: number,
    payload: { title?: string; targetAmount?: number; targetDate?: string }
  ) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.updateSavingsGoal(id, payload)
      : request<{ goal: SavingsGoal }>(`/api/savings/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }),
  deleteSavingsGoal: (id: number) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.deleteSavingsGoal(id)
      : request<{ deleted: boolean }>(`/api/savings/${id}`, { method: 'DELETE' }),
  addSavingsContribution: (
    goalId: number,
    payload: { amount: number; note?: string; date?: string }
  ) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.addSavingsContribution(goalId, payload)
      : request<{ goal: SavingsGoal }>(`/api/savings/${goalId}/contributions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        }),

  // Recurring Transactions
  getRecurring: () =>
    activeAuthProvider === 'supabase'
      ? supabaseData.getRecurring()
      : request<{ recurring: RecurringTransaction[] }>('/api/recurring'),
  createRecurring: (payload: {
    description: string;
    merchant: string;
    amount: number;
    transactionType: string;
    category: string;
    paymentMethod: string;
    frequency: string;
    nextDueDate: string;
  }) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.createRecurring(payload)
      : request<{ recurring: RecurringTransaction }>('/api/recurring', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  deleteRecurring: (id: number) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.deleteRecurring(id)
      : request<{ deleted: boolean }>(`/api/recurring/${id}`, { method: 'DELETE' }),
  runRecurring: (id: number) =>
    activeAuthProvider === 'supabase'
      ? supabaseData.runRecurring(id)
      : request<{ transaction: TransactionRecord; recurring: RecurringTransaction }>(
          `/api/recurring/${id}/run`,
          { method: 'POST' }
        ),

  // AI & Receipt OCR (Server-side Gemini)
  aiChat: (question: string) =>
    request<{ answer: string }>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  scanReceipt: (base64Data: string, mimeType: string) =>
    request<{ extracted: ReceiptScanResult }>('/api/receipts/scan', {
      method: 'POST',
      body: JSON.stringify({ base64Data, mimeType }),
    }),

  // Reports
  getMonthlyReport: (month: number | null, year: number) =>
    request<{
      periodLabel: string;
      income: number;
      grossExpenses: number;
      refunds: number;
      netSpending: number;
      netSavings: number;
      categories: Array<{ category: string; net: number }>;
      budgetEvaluations: BudgetEvaluationRow[];
      transactionCount: number;
    }>(`/api/reports/monthly?year=${year}${month ? `&month=${month}` : ''}`),
  exportReportCsv: (month: number | null, year: number) =>
    request<string>(`/api/reports/export?year=${year}${month ? `&month=${month}` : ''}`),
};
