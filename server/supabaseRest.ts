import type {
  BudgetEvaluationRow,
  BudgetStatus,
  ExpenseCategory,
  PaymentMethod,
  SavingsGoal,
  TransactionRecord,
  TransactionType,
} from '../src/types/finance';

const SUPABASE_URL = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = (
  process.env.SUPABASE_ANON_KEY ||
  process.env.VITE_SUPABASE_ANON_KEY ||
  ''
).trim();
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function restGet<T>(pathWithQuery: string, accessToken: string): Promise<T> {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    throw new Error('Supabase server environment variables are not configured.');
  }
  const resp = await fetch(`${SUPABASE_URL}/rest/v1/${pathWithQuery}`, {
    method: 'GET',
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/json',
    },
  });
  if (!resp.ok) {
    const errText = await resp.text();
    if (errText.includes('PGRST205') || resp.status === 404) {
      return [] as unknown as T;
    }
    throw new Error(`Supabase query failed (${resp.status}): ${errText}`);
  }
  return (await resp.json()) as T;
}

export async function fetchSupabaseUserSnapshot(
  userId: string,
  accessToken: string,
  budgetMonth = 12,
  budgetYear = 2026
): Promise<{
  transactions: TransactionRecord[];
  savingsGoals: SavingsGoal[];
  evaluations: BudgetEvaluationRow[];
}> {
  const [txnRows, goalRows, budgetRows] = await Promise.all([
    restGet<Array<Record<string, unknown>>>(
      `transactions?user_id=eq.${encodeURIComponent(userId)}&order=transaction_date.desc&limit=2000`,
      accessToken
    ),
    restGet<Array<Record<string, unknown>>>(
      `savings_goals?user_id=eq.${encodeURIComponent(userId)}&order=created_at.desc`,
      accessToken
    ),
    restGet<Array<Record<string, unknown>>>(
      `monthly_budgets?user_id=eq.${encodeURIComponent(userId)}&month=eq.${budgetMonth}&year=eq.${budgetYear}`,
      accessToken
    ),
  ]);

  const transactions: TransactionRecord[] = txnRows.map((row) => {
    const m = Number(row.month);
    const y = Number(row.year);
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
      Month: m,
      Year: y,
      MonthLabel: String(row.month_label || `${MONTH_NAMES[m - 1]} ${y}`),
      wasAutoCategorised: Boolean(row.was_auto_categorised),
      wasDateNormalized: Boolean(row.was_date_normalized),
      originalDateFormat: row.original_date_format ? String(row.original_date_format) : undefined,
    };
  });

  const savingsGoals: SavingsGoal[] = goalRows.map((g) => ({
    id: Number(g.id),
    userId: String(g.user_id),
    title: String(g.title),
    targetAmount: Number(g.target_amount),
    currentAmount: Number(g.current_amount),
    targetDate: String(g.target_date),
    createdAt: String(g.created_at),
    contributions: [],
  }));

  const monthTxns = transactions.filter((t) => t.Month === budgetMonth && t.Year === budgetYear);
  const evaluations: BudgetEvaluationRow[] = budgetRows.map((b) => {
    let gross = 0;
    let refunds = 0;
    for (const t of monthTxns) {
      if (t.Category !== b.category) continue;
      if (t.Transaction_Type === 'Expense') gross += t.Amount;
      else if (t.Transaction_Type === 'Refund') refunds += t.Amount;
    }
    const actualNetSpend = Math.max(0, Number((gross - refunds).toFixed(2)));
    const budgetLimit = Number(b.monthly_limit);
    const utilisationPct =
      budgetLimit > 0 ? Number(((actualNetSpend / budgetLimit) * 100).toFixed(1)) : 0;
    const breachAmount =
      actualNetSpend > budgetLimit ? Number((actualNetSpend - budgetLimit).toFixed(2)) : 0;
    const remainingBudget =
      budgetLimit >= actualNetSpend ? Number((budgetLimit - actualNetSpend).toFixed(2)) : 0;

    let status: BudgetStatus = 'WITHIN BUDGET';
    if (actualNetSpend > budgetLimit && budgetLimit > 0) status = 'EXCEEDED';
    else if (utilisationPct === 100 && budgetLimit > 0) status = 'LIMIT REACHED';
    else if (utilisationPct >= 85 && budgetLimit > 0) status = 'ALERT';
    else if (utilisationPct >= 75 && budgetLimit > 0) status = 'WARNING';
    else if (utilisationPct >= 50) status = 'NORMAL';

    return {
      budgetId: Number(b.id),
      category: String(b.category),
      budgetLimit,
      grossExpenses: Number(gross.toFixed(2)),
      refundsDeducted: Number(refunds.toFixed(2)),
      actualNetSpend,
      remainingBudget,
      breachAmount,
      utilisationPct,
      status,
    };
  });

  evaluations.sort((a, b) => b.utilisationPct - a.utilisationPct);
  return { transactions, savingsGoals, evaluations };
}
