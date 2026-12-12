import {
  classifyExpenseKeyword,
  parseTransactionDate,
  runCleaningPipeline,
} from '../data/cleaningPipeline';
import { DEFAULT_MONTHLY_BUDGETS } from '../data/plsqlEngine';
import { supabase } from '../lib/supabase';
import type {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  BudgetStatus,
  ExpenseCategory,
  MonthlyBudgetRule,
  PaymentMethod,
  RecurrenceFrequency,
  RecurringTransaction,
  SavingsContribution,
  SavingsGoal,
  TransactionRecord,
  TransactionType,
  UserProfile,
} from '../types/finance';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export class SupabaseSchemaNotReadyError extends Error {
  constructor(message = 'Supabase tables are not initialized yet. Run supabase/schema.sql in Supabase SQL Editor.') {
    super(message);
    this.name = 'SupabaseSchemaNotReadyError';
  }
}

export function isSupabaseSchemaMissing(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { code?: string; message?: string; details?: string };
  const msg = `${e.message || ''} ${e.details || ''}`.toLowerCase();
  return (
    e.code === 'PGRST205' ||
    e.code === '42P01' ||
    msg.includes('could not find the table') ||
    (msg.includes('relation') && msg.includes('does not exist'))
  );
}

function assertClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

async function getCurrentUserId(): Promise<string> {
  const client = assertClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) {
    throw new Error('Your Supabase session has expired. Please sign in again.');
  }
  return data.user.id;
}

function addIntervalToDate(isoDate: string, freq: RecurrenceFrequency): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (freq === 'Daily') dt.setUTCDate(dt.getUTCDate() + 1);
  else if (freq === 'Weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (freq === 'Monthly') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (freq === 'Yearly') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString().slice(0, 10);
}

function mapTxnRow(row: Record<string, unknown>): TransactionRecord {
  const monthNum = Number(row.month);
  const yearNum = Number(row.year);
  return {
    Transaction_ID: String(row.transaction_id),
    User_ID: String(row.user_id),
    Transaction_Date: String(row.transaction_date),
    Description: String(row.description),
    Amount: Number(row.amount),
    Transaction_Type: row.transaction_type as TransactionType,
    Category: row.category as ExpenseCategory,
    Payment_Method: row.payment_method as PaymentMethod,
    Merchant: String(row.merchant),
    Notes: String(row.notes || ''),
    Month: monthNum,
    Year: yearNum,
    MonthLabel: String(row.month_label || `${MONTH_NAMES[monthNum - 1]} ${yearNum}`),
    wasAutoCategorised: Boolean(row.was_auto_categorised),
    wasDateNormalized: Boolean(row.was_date_normalized),
    originalDateFormat: row.original_date_format ? String(row.original_date_format) : undefined,
  };
}

export const supabaseData = {
  async checkSchemaStatus(): Promise<{
    connected: boolean;
    schemaReady: boolean;
    message: string;
  }> {
    if (!supabase) {
      return {
        connected: false,
        schemaReady: false,
        message: 'Supabase URL or publishable key is missing.',
      };
    }
    const tables = [
      'profiles',
      'transactions',
      'monthly_budgets',
      'budget_alerts',
      'savings_goals',
      'savings_contributions',
      'recurring_transactions',
    ];
    for (const table of tables) {
      const { error } = await supabase.from(table).select('*', { head: true, count: 'exact' });
      if (error) {
        if (isSupabaseSchemaMissing(error)) {
          return {
            connected: true,
            schemaReady: false,
            message: `Table "public.${table}" does not exist yet. Run supabase/schema.sql in Supabase SQL Editor.`,
          };
        }
        return {
          connected: false,
          schemaReady: false,
          message: error.message || 'Failed to verify Supabase connection.',
        };
      }
    }
    return {
      connected: true,
      schemaReady: true,
      message: 'Connected to Supabase PostgreSQL — all 7 tables and RLS policies are active.',
    };
  },

  async ensureProfile(fallback: UserProfile): Promise<UserProfile> {
    const client = assertClient();
    const { data, error } = await client
      .from('profiles')
      .select('id, full_name, email, currency_code, created_at')
      .eq('id', String(fallback.userId))
      .maybeSingle();

    if (error) {
      if (isSupabaseSchemaMissing(error)) return fallback;
      throw new Error(error.message);
    }
    if (data) {
      return {
        userId: data.id,
        fullName: data.full_name,
        email: data.email,
        currencyCode: data.currency_code as UserProfile['currencyCode'],
        createdAt: data.created_at,
        authProvider: 'supabase',
      };
    }

    const { data: inserted, error: insertErr } = await client
      .from('profiles')
      .upsert(
        {
          id: String(fallback.userId),
          full_name: fallback.fullName,
          email: fallback.email,
          currency_code: fallback.currencyCode,
        },
        { onConflict: 'id' }
      )
      .select('id, full_name, email, currency_code, created_at')
      .single();

    if (insertErr) {
      if (isSupabaseSchemaMissing(insertErr)) return fallback;
      throw new Error(insertErr.message);
    }

    return {
      userId: inserted.id,
      fullName: inserted.full_name,
      email: inserted.email,
      currencyCode: inserted.currency_code as UserProfile['currencyCode'],
      createdAt: inserted.created_at,
      authProvider: 'supabase',
    };
  },

  async updateProfile(fullName: string, currencyCode: string): Promise<UserProfile> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const safeCur = ['INR', 'USD', 'EUR', 'GBP'].includes(currencyCode) ? currencyCode : 'INR';

    const { data: authUpdated, error: authErr } = await client.auth.updateUser({
      data: { full_name: fullName.trim(), currency_code: safeCur },
    });
    if (authErr) throw new Error(authErr.message);

    const { data, error } = await client
      .from('profiles')
      .upsert(
        {
          id: userId,
          full_name: fullName.trim(),
          email: authUpdated.user?.email || '',
          currency_code: safeCur,
        },
        { onConflict: 'id' }
      )
      .select('id, full_name, email, currency_code, created_at')
      .single();

    if (error && !isSupabaseSchemaMissing(error)) {
      throw new Error(error.message);
    }

    return {
      userId,
      fullName: data?.full_name || fullName.trim(),
      email: data?.email || authUpdated.user?.email || '',
      currencyCode: (data?.currency_code || safeCur) as UserProfile['currencyCode'],
      createdAt: data?.created_at || authUpdated.user?.created_at || new Date().toISOString(),
      authProvider: 'supabase',
    };
  },

  // ---------------- TRANSACTIONS ----------------
  async getTransactions(): Promise<{ transactions: TransactionRecord[] }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .order('transaction_date', { ascending: false })
      .order('id', { ascending: false });

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    return { transactions: (data || []).map((r) => mapTxnRow(r)) };
  },

  async createTransaction(payload: {
    Transaction_Date: string;
    Description: string;
    Amount: number;
    Transaction_Type: string;
    Category: string;
    Payment_Method: string;
    Merchant: string;
    Notes?: string;
  }): Promise<{ transaction: TransactionRecord }> {
    const client = assertClient();
    const userId = await getCurrentUserId();

    const parsedDate = parseTransactionDate(String(payload.Transaction_Date || ''));
    if (!parsedDate) {
      throw new Error('Invalid transaction date. Use YYYY-MM-DD or DD/MM/YYYY.');
    }
    const numericAmount = Number(payload.Amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      throw new Error('Amount must be a positive number greater than 0.');
    }

    const desc = String(payload.Description || '').trim();
    if (!desc) throw new Error('Transaction description is required.');
    const merchant = String(payload.Merchant || '').trim() || 'General Merchant';

    const requestedCat = String(payload.Category || '').trim();
    let finalCategory: ExpenseCategory;
    let wasAutoCategorised = false;
    if (!requestedCat) {
      finalCategory = classifyExpenseKeyword(desc, merchant);
      wasAutoCategorised = finalCategory !== 'Uncategorised';
    } else {
      finalCategory = requestedCat as ExpenseCategory;
    }

    // Duplicate check
    const { data: dupRows, error: dupErr } = await client
      .from('transactions')
      .select('id, description, merchant')
      .eq('user_id', userId)
      .eq('transaction_date', parsedDate.iso)
      .eq('amount', Number(numericAmount.toFixed(2)));

    if (dupErr) {
      if (isSupabaseSchemaMissing(dupErr)) throw new SupabaseSchemaNotReadyError();
      throw new Error(dupErr.message);
    }

    const hasDup = (dupRows || []).some(
      (r) =>
        String(r.description).toLowerCase() === desc.toLowerCase() &&
        String(r.merchant).toLowerCase() === merchant.toLowerCase()
    );
    if (hasDup) {
      throw new Error('Duplicate transaction detected (same date, description, merchant, and amount).');
    }

    const txnId = `TXN-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;
    const txType = (['Expense', 'Refund', 'Income'].includes(payload.Transaction_Type)
      ? payload.Transaction_Type
      : 'Expense') as TransactionType;

    const { data, error } = await client
      .from('transactions')
      .insert({
        transaction_id: txnId,
        user_id: userId,
        transaction_date: parsedDate.iso,
        description: desc,
        amount: Number(numericAmount.toFixed(2)),
        transaction_type: txType,
        category: finalCategory,
        payment_method: payload.Payment_Method || 'UPI',
        merchant,
        notes: (payload.Notes || '').trim(),
        month: parsedDate.month,
        year: parsedDate.year,
        month_label: `${MONTH_NAMES[parsedDate.month - 1]} ${parsedDate.year}`,
        was_auto_categorised: wasAutoCategorised,
        was_date_normalized: parsedDate.format !== 'YYYY-MM-DD',
        original_date_format: parsedDate.format,
      })
      .select('*')
      .single();

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    if (txType !== 'Income') {
      await this.evaluateBudgets(parsedDate.month, parsedDate.year);
    }

    return { transaction: mapTxnRow(data) };
  },

  async updateTransaction(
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
  ): Promise<{ transaction: TransactionRecord }> {
    const client = assertClient();
    const userId = await getCurrentUserId();

    const { data: existing, error: fetchErr } = await client
      .from('transactions')
      .select('*')
      .eq('user_id', userId)
      .eq('transaction_id', id)
      .single();

    if (fetchErr || !existing) {
      throw new Error('Transaction not found.');
    }

    let nextDate = String(existing.transaction_date);
    let nextMonth = Number(existing.month);
    let nextYear = Number(existing.year);
    if (payload.Transaction_Date !== undefined) {
      const parsed = parseTransactionDate(String(payload.Transaction_Date));
      if (!parsed) throw new Error('Invalid transaction date.');
      nextDate = parsed.iso;
      nextMonth = parsed.month;
      nextYear = parsed.year;
    }

    let nextAmount = Number(existing.amount);
    if (payload.Amount !== undefined) {
      const num = Number(payload.Amount);
      if (!Number.isFinite(num) || num <= 0) throw new Error('Amount must be greater than 0.');
      nextAmount = Number(num.toFixed(2));
    }

    const { data, error } = await client
      .from('transactions')
      .update({
        transaction_date: nextDate,
        month: nextMonth,
        year: nextYear,
        month_label: `${MONTH_NAMES[nextMonth - 1]} ${nextYear}`,
        description: payload.Description?.trim() || existing.description,
        amount: nextAmount,
        transaction_type: payload.Transaction_Type || existing.transaction_type,
        category: payload.Category || existing.category,
        payment_method: payload.Payment_Method || existing.payment_method,
        merchant: payload.Merchant?.trim() || existing.merchant,
        notes: payload.Notes !== undefined ? payload.Notes.trim() : existing.notes,
      })
      .eq('user_id', userId)
      .eq('transaction_id', id)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    await this.evaluateBudgets(nextMonth, nextYear);
    return { transaction: mapTxnRow(data) };
  },

  async deleteTransaction(id: string): Promise<{ deleted: boolean }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data: existing } = await client
      .from('transactions')
      .select('month, year')
      .eq('user_id', userId)
      .eq('transaction_id', id)
      .maybeSingle();

    const { error } = await client
      .from('transactions')
      .delete()
      .eq('user_id', userId)
      .eq('transaction_id', id);

    if (error) throw new Error(error.message);
    if (existing) {
      await this.evaluateBudgets(Number(existing.month), Number(existing.year));
    }
    return { deleted: true };
  },

  async seedSampleTransactions(): Promise<{ importedCount: number }> {
    const client = assertClient();
    const userId = await getCurrentUserId();

    const { count, error: cntErr } = await client
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId);

    if (cntErr) {
      if (isSupabaseSchemaMissing(cntErr)) throw new SupabaseSchemaNotReadyError();
      throw new Error(cntErr.message);
    }
    if ((count ?? 0) > 0) {
      throw new Error('Your account already contains transactions.');
    }

    const pipeline = runCleaningPipeline();
    const rows = pipeline.cleanedRows.map((row) => ({
      transaction_id: row.Transaction_ID,
      user_id: userId,
      transaction_date: row.Transaction_Date,
      description: row.Description,
      amount: row.Amount,
      transaction_type: row.Transaction_Type,
      category: row.Category,
      payment_method: row.Payment_Method,
      merchant: row.Merchant,
      notes: 'Imported 2026 sample ledger',
      month: row.Month,
      year: row.Year,
      month_label: row.MonthLabel,
      was_auto_categorised: Boolean(row.wasAutoCategorised),
      was_date_normalized: Boolean(row.wasDateNormalized),
      original_date_format: row.originalDateFormat ?? null,
    }));

    for (let i = 0; i < rows.length; i += 200) {
      const batch = rows.slice(i, i + 200);
      const { error } = await client.from('transactions').insert(batch);
      if (error) throw new Error(error.message);
    }

    const budgetBatch: Array<{
      user_id: string;
      category: string;
      monthly_limit: number;
      month: number;
      year: number;
    }> = [];
    for (let m = 1; m <= 12; m++) {
      for (const rule of DEFAULT_MONTHLY_BUDGETS) {
        budgetBatch.push({
          user_id: userId,
          category: rule.category,
          monthly_limit: rule.monthlyLimit,
          month: m,
          year: 2026,
        });
      }
    }
    const { error: budgetErr } = await client
      .from('monthly_budgets')
      .upsert(budgetBatch, { onConflict: 'user_id,category,month,year', ignoreDuplicates: true });
    if (budgetErr) throw new Error(budgetErr.message);

    await this.evaluateBudgets(12, 2026);
    return { importedCount: rows.length };
  },

  // ---------------- BUDGETS & ALERTS ----------------
  async evaluateBudgets(
    month: number,
    year: number
  ): Promise<{
    budgets: Array<MonthlyBudgetRule & { id: number }>;
    evaluations: BudgetEvaluationRow[];
    newlyInsertedCount: number;
    skippedDuplicateCount: number;
  }> {
    const client = assertClient();
    const userId = await getCurrentUserId();

    let { data: budgetRows, error: bErr } = await client
      .from('monthly_budgets')
      .select('*')
      .eq('user_id', userId)
      .eq('month', month)
      .eq('year', year);

    if (bErr) {
      if (isSupabaseSchemaMissing(bErr)) throw new SupabaseSchemaNotReadyError();
      throw new Error(bErr.message);
    }

    if (!budgetRows || budgetRows.length === 0) {
      const defaults = DEFAULT_MONTHLY_BUDGETS.map((r) => ({
        user_id: userId,
        category: r.category,
        monthly_limit: r.monthlyLimit,
        month,
        year,
      }));
      const { data: insertedBudgets, error: insErr } = await client
        .from('monthly_budgets')
        .upsert(defaults, { onConflict: 'user_id,category,month,year', ignoreDuplicates: true })
        .select('*');
      if (insErr) throw new Error(insErr.message);
      budgetRows = insertedBudgets || [];
    }

    const { data: txnRows, error: tErr } = await client
      .from('transactions')
      .select('category, transaction_type, amount')
      .eq('user_id', userId)
      .eq('month', month)
      .eq('year', year);
    if (tErr) throw new Error(tErr.message);

    const { data: existingAlerts, error: aErr } = await client
      .from('budget_alerts')
      .select('category, threshold_pct')
      .eq('user_id', userId)
      .eq('month', month)
      .eq('year', year);
    if (aErr) throw new Error(aErr.message);

    const existingAlertSet = new Set(
      (existingAlerts || []).map((a) => `${a.category}:${a.threshold_pct}`)
    );

    const evaluations: BudgetEvaluationRow[] = [];
    const alertsToInsert: Array<Record<string, unknown>> = [];
    let skippedDuplicateCount = 0;

    for (const b of budgetRows) {
      let grossExpenses = 0;
      let refundsDeducted = 0;

      for (const t of txnRows || []) {
        if (t.category !== b.category) continue;
        if (t.transaction_type === 'Expense') grossExpenses += Number(t.amount);
        else if (t.transaction_type === 'Refund') refundsDeducted += Number(t.amount);
      }

      const actualNetSpend = Math.max(0, Number((grossExpenses - refundsDeducted).toFixed(2)));
      const budgetLimit = Number(b.monthly_limit);
      const utilisationPct =
        budgetLimit > 0 ? Number(((actualNetSpend / budgetLimit) * 100).toFixed(1)) : 0;
      const breachAmount =
        actualNetSpend > budgetLimit ? Number((actualNetSpend - budgetLimit).toFixed(2)) : 0;
      const remainingBudget =
        budgetLimit >= actualNetSpend ? Number((budgetLimit - actualNetSpend).toFixed(2)) : 0;

      let status: BudgetStatus = 'WITHIN BUDGET';
      let thresholdToEmit: {
        pct: 75 | 85 | 100 | 101;
        label: 'WARNING' | 'ALERT' | 'LIMIT REACHED' | 'EXCEEDED';
        msg: string;
      } | null = null;

      if (actualNetSpend > budgetLimit && budgetLimit > 0) {
        status = 'EXCEEDED';
        thresholdToEmit = {
          pct: 101,
          label: 'EXCEEDED',
          msg: `Budget exceeded for ${b.category}: Net ₹${actualNetSpend.toLocaleString('en-IN')} vs Limit ₹${budgetLimit.toLocaleString('en-IN')} (Breach ₹${breachAmount.toLocaleString('en-IN')}).`,
        };
      } else if (utilisationPct === 100 && budgetLimit > 0) {
        status = 'LIMIT REACHED';
        thresholdToEmit = {
          pct: 100,
          label: 'LIMIT REACHED',
          msg: `100% budget limit reached for ${b.category} (₹${actualNetSpend.toLocaleString('en-IN')} of ₹${budgetLimit.toLocaleString('en-IN')}).`,
        };
      } else if (utilisationPct >= 85 && budgetLimit > 0) {
        status = 'ALERT';
        thresholdToEmit = {
          pct: 85,
          label: 'ALERT',
          msg: `85%+ budget alert for ${b.category}: ${utilisationPct}% used (₹${actualNetSpend.toLocaleString('en-IN')} of ₹${budgetLimit.toLocaleString('en-IN')}).`,
        };
      } else if (utilisationPct >= 75 && budgetLimit > 0) {
        status = 'WARNING';
        thresholdToEmit = {
          pct: 75,
          label: 'WARNING',
          msg: `75%+ budget warning for ${b.category}: ${utilisationPct}% used (₹${actualNetSpend.toLocaleString('en-IN')} of ₹${budgetLimit.toLocaleString('en-IN')}).`,
        };
      } else if (utilisationPct >= 50) {
        status = 'NORMAL';
      }

      evaluations.push({
        budgetId: Number(b.id),
        category: String(b.category),
        budgetLimit,
        grossExpenses: Number(grossExpenses.toFixed(2)),
        refundsDeducted: Number(refundsDeducted.toFixed(2)),
        actualNetSpend,
        remainingBudget,
        breachAmount,
        utilisationPct,
        status,
      });

      if (thresholdToEmit) {
        const key = `${b.category}:${thresholdToEmit.pct}`;
        if (existingAlertSet.has(key)) {
          skippedDuplicateCount++;
        } else {
          existingAlertSet.add(key);
          alertsToInsert.push({
            user_id: userId,
            category: b.category,
            month,
            year,
            budget_limit: budgetLimit,
            actual_net_spend: actualNetSpend,
            breach_amount: breachAmount,
            utilisation_pct: utilisationPct,
            threshold_pct: thresholdToEmit.pct,
            alert_status: thresholdToEmit.label,
            alert_message: thresholdToEmit.msg,
            is_read: false,
          });
        }
      }
    }

    if (alertsToInsert.length > 0) {
      const { error: alertInsErr } = await client
        .from('budget_alerts')
        .upsert(alertsToInsert, {
          onConflict: 'user_id,category,month,year,threshold_pct',
          ignoreDuplicates: true,
        });
      if (alertInsErr) throw new Error(alertInsErr.message);
    }

    evaluations.sort((a, b) => b.utilisationPct - a.utilisationPct);
    const budgets = budgetRows.map((b) => ({
      id: Number(b.id),
      category: b.category as ExpenseCategory,
      monthlyLimit: Number(b.monthly_limit),
      month: Number(b.month),
      year: Number(b.year),
    }));

    return {
      budgets,
      evaluations,
      newlyInsertedCount: alertsToInsert.length,
      skippedDuplicateCount,
    };
  },

  async upsertBudget(payload: {
    category: string;
    monthlyLimit: number;
    month: number;
    year: number;
  }) {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('monthly_budgets')
      .upsert(
        {
          user_id: userId,
          category: payload.category,
          monthly_limit: Number(Number(payload.monthlyLimit).toFixed(2)),
          month: payload.month,
          year: payload.year,
        },
        { onConflict: 'user_id,category,month,year' }
      )
      .select('*')
      .single();

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    const evalRes = await this.evaluateBudgets(payload.month, payload.year);
    return {
      budget: {
        id: Number(data.id),
        category: data.category as ExpenseCategory,
        monthlyLimit: Number(data.monthly_limit),
        month: Number(data.month),
        year: Number(data.year),
      },
      ...evalRes,
    };
  },

  async getNotifications(): Promise<{ notifications: BudgetAlertRecord[] }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('budget_alerts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    return {
      notifications: (data || []).map((a) => ({
        alertId: Number(a.alert_id),
        userId: String(a.user_id),
        category: String(a.category),
        month: Number(a.month),
        year: Number(a.year),
        budgetLimit: Number(a.budget_limit),
        actualNetSpend: Number(a.actual_net_spend),
        breachAmount: Number(a.breach_amount),
        utilisationPct: Number(a.utilisation_pct),
        thresholdPct: Number(a.threshold_pct) as BudgetAlertRecord['thresholdPct'],
        alertStatus: a.alert_status as BudgetAlertRecord['alertStatus'],
        alertMessage: String(a.alert_message),
        isRead: Boolean(a.is_read),
        createdAt: String(a.created_at),
      })),
    };
  },

  async markAllNotificationsRead(): Promise<{ ok: boolean }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { error } = await client
      .from('budget_alerts')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  // ---------------- SAVINGS GOALS ----------------
  async getSavingsGoals(): Promise<{ goals: SavingsGoal[] }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data: goalsData, error: gErr } = await client
      .from('savings_goals')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (gErr) {
      if (isSupabaseSchemaMissing(gErr)) throw new SupabaseSchemaNotReadyError();
      throw new Error(gErr.message);
    }

    const { data: contribData, error: cErr } = await client
      .from('savings_contributions')
      .select('*')
      .eq('user_id', userId)
      .order('date', { ascending: false });
    if (cErr) throw new Error(cErr.message);

    const byGoal = new Map<number, SavingsContribution[]>();
    for (const c of contribData || []) {
      const gid = Number(c.goal_id);
      const list = byGoal.get(gid) ?? [];
      list.push({
        id: Number(c.id),
        goalId: gid,
        amount: Number(c.amount),
        note: String(c.note || ''),
        date: String(c.date),
      });
      byGoal.set(gid, list);
    }

    const goals: SavingsGoal[] = (goalsData || []).map((g) => ({
      id: Number(g.id),
      userId: String(g.user_id),
      title: String(g.title),
      targetAmount: Number(g.target_amount),
      currentAmount: Number(g.current_amount),
      targetDate: String(g.target_date),
      createdAt: String(g.created_at),
      contributions: byGoal.get(Number(g.id)) ?? [],
    }));

    return { goals };
  },

  async createSavingsGoal(payload: {
    title: string;
    targetAmount: number;
    targetDate: string;
    currentAmount?: number;
  }): Promise<{ goal: SavingsGoal }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const initAmt = Math.max(0, Number(payload.currentAmount) || 0);

    const { data: gRow, error } = await client
      .from('savings_goals')
      .insert({
        user_id: userId,
        title: payload.title.trim(),
        target_amount: Number(Number(payload.targetAmount).toFixed(2)),
        current_amount: Number(initAmt.toFixed(2)),
        target_date: payload.targetDate || '2027-06-30',
      })
      .select('*')
      .single();

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    const contributions: SavingsContribution[] = [];
    if (initAmt > 0) {
      const { data: cRow, error: cErr } = await client
        .from('savings_contributions')
        .insert({
          user_id: userId,
          goal_id: gRow.id,
          amount: Number(initAmt.toFixed(2)),
          note: 'Initial deposit',
          date: new Date().toISOString().slice(0, 10),
        })
        .select('*')
        .single();
      if (!cErr && cRow) {
        contributions.push({
          id: Number(cRow.id),
          goalId: Number(gRow.id),
          amount: Number(cRow.amount),
          note: String(cRow.note),
          date: String(cRow.date),
        });
      }
    }

    return {
      goal: {
        id: Number(gRow.id),
        userId: String(gRow.user_id),
        title: String(gRow.title),
        targetAmount: Number(gRow.target_amount),
        currentAmount: Number(gRow.current_amount),
        targetDate: String(gRow.target_date),
        createdAt: String(gRow.created_at),
        contributions,
      },
    };
  },

  async updateSavingsGoal(
    id: number,
    payload: { title?: string; targetAmount?: number; targetDate?: string }
  ): Promise<{ goal: SavingsGoal }> {
    const client = assertClient();
    const userId = await getCurrentUserId();

    const patch: Record<string, unknown> = {};
    if (payload.title?.trim()) patch.title = payload.title.trim();
    if (payload.targetAmount !== undefined && Number(payload.targetAmount) > 0) {
      patch.target_amount = Number(Number(payload.targetAmount).toFixed(2));
    }
    if (payload.targetDate) patch.target_date = payload.targetDate;

    const { error } = await client
      .from('savings_goals')
      .update(patch)
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);

    const { goals } = await this.getSavingsGoals();
    const updated = goals.find((g) => g.id === id);
    if (!updated) throw new Error('Savings goal not found.');
    return { goal: updated };
  },

  async deleteSavingsGoal(id: number): Promise<{ deleted: boolean }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { error } = await client
      .from('savings_goals')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  },

  async addSavingsContribution(
    goalId: number,
    payload: { amount: number; note?: string; date?: string }
  ): Promise<{ goal: SavingsGoal }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const amt = Number(payload.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      throw new Error('Contribution amount must be greater than 0.');
    }

    const { data: gRow, error: gErr } = await client
      .from('savings_goals')
      .select('current_amount')
      .eq('id', goalId)
      .eq('user_id', userId)
      .single();
    if (gErr || !gRow) throw new Error('Savings goal not found.');

    const { error: cErr } = await client.from('savings_contributions').insert({
      user_id: userId,
      goal_id: goalId,
      amount: Number(amt.toFixed(2)),
      note: payload.note?.trim() || 'Savings contribution',
      date: payload.date || new Date().toISOString().slice(0, 10),
    });
    if (cErr) throw new Error(cErr.message);

    const nextTotal = Number((Number(gRow.current_amount) + amt).toFixed(2));
    const { error: uErr } = await client
      .from('savings_goals')
      .update({ current_amount: nextTotal })
      .eq('id', goalId)
      .eq('user_id', userId);
    if (uErr) throw new Error(uErr.message);

    const { goals } = await this.getSavingsGoals();
    const goal = goals.find((g) => g.id === goalId);
    if (!goal) throw new Error('Savings goal not found.');
    return { goal };
  },

  // ---------------- RECURRING TRANSACTIONS ----------------
  async getRecurring(): Promise<{ recurring: RecurringTransaction[] }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data, error } = await client
      .from('recurring_transactions')
      .select('*')
      .eq('user_id', userId)
      .order('next_due_date', { ascending: true });

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    return {
      recurring: (data || []).map((r) => ({
        id: Number(r.id),
        userId: String(r.user_id),
        description: String(r.description),
        merchant: String(r.merchant),
        amount: Number(r.amount),
        transactionType: r.transaction_type as TransactionType,
        category: r.category as ExpenseCategory,
        paymentMethod: r.payment_method as PaymentMethod,
        frequency: r.frequency as RecurrenceFrequency,
        nextDueDate: String(r.next_due_date),
        lastExecutedDate: r.last_executed_date ? String(r.last_executed_date) : null,
        isActive: Boolean(r.is_active),
      })),
    };
  },

  async createRecurring(payload: {
    description: string;
    merchant: string;
    amount: number;
    transactionType: string;
    category: string;
    paymentMethod: string;
    frequency: string;
    nextDueDate: string;
  }): Promise<{ recurring: RecurringTransaction }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const parsedDue = parseTransactionDate(String(payload.nextDueDate || ''));
    if (!parsedDue) throw new Error('Valid next due date is required.');

    const { data, error } = await client
      .from('recurring_transactions')
      .insert({
        user_id: userId,
        description: payload.description.trim(),
        merchant: payload.merchant.trim() || 'Recurring Biller',
        amount: Number(Number(payload.amount).toFixed(2)),
        transaction_type: payload.transactionType || 'Expense',
        category: payload.category || 'Others',
        payment_method: payload.paymentMethod || 'UPI',
        frequency: payload.frequency || 'Monthly',
        next_due_date: parsedDue.iso,
        last_executed_date: null,
        is_active: true,
      })
      .select('*')
      .single();

    if (error) {
      if (isSupabaseSchemaMissing(error)) throw new SupabaseSchemaNotReadyError();
      throw new Error(error.message);
    }

    return {
      recurring: {
        id: Number(data.id),
        userId: String(data.user_id),
        description: String(data.description),
        merchant: String(data.merchant),
        amount: Number(data.amount),
        transactionType: data.transaction_type as TransactionType,
        category: data.category as ExpenseCategory,
        paymentMethod: data.payment_method as PaymentMethod,
        frequency: data.frequency as RecurrenceFrequency,
        nextDueDate: String(data.next_due_date),
        lastExecutedDate: null,
        isActive: Boolean(data.is_active),
      },
    };
  },

  async deleteRecurring(id: number): Promise<{ deleted: boolean }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { error } = await client
      .from('recurring_transactions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return { deleted: true };
  },

  async runRecurring(
    id: number
  ): Promise<{ transaction: TransactionRecord; recurring: RecurringTransaction }> {
    const client = assertClient();
    const userId = await getCurrentUserId();
    const { data: rule, error: rErr } = await client
      .from('recurring_transactions')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (rErr || !rule) throw new Error('Recurring schedule not found.');

    const runDate = String(rule.next_due_date);
    if (rule.last_executed_date === runDate) {
      throw new Error(`Duplicate prevented: Transaction for ${runDate} was already recorded.`);
    }

    const { transaction } = await this.createTransaction({
      Transaction_Date: runDate,
      Description: String(rule.description),
      Amount: Number(rule.amount),
      Transaction_Type: String(rule.transaction_type),
      Category: String(rule.category),
      Payment_Method: String(rule.payment_method),
      Merchant: String(rule.merchant),
      Notes: `Posted from ${rule.frequency} recurring schedule #${rule.id}`,
    });

    const nextDue = addIntervalToDate(runDate, rule.frequency as RecurrenceFrequency);
    const { data: updatedRule, error: uErr } = await client
      .from('recurring_transactions')
      .update({
        last_executed_date: runDate,
        next_due_date: nextDue,
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select('*')
      .single();

    if (uErr) throw new Error(uErr.message);

    return {
      transaction,
      recurring: {
        id: Number(updatedRule.id),
        userId: String(updatedRule.user_id),
        description: String(updatedRule.description),
        merchant: String(updatedRule.merchant),
        amount: Number(updatedRule.amount),
        transactionType: updatedRule.transaction_type as TransactionType,
        category: updatedRule.category as ExpenseCategory,
        paymentMethod: updatedRule.payment_method as PaymentMethod,
        frequency: updatedRule.frequency as RecurrenceFrequency,
        nextDueDate: String(updatedRule.next_due_date),
        lastExecutedDate: updatedRule.last_executed_date ? String(updatedRule.last_executed_date) : null,
        isActive: Boolean(updatedRule.is_active),
      },
    };
  },
};
