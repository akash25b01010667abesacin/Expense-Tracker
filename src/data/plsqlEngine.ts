import {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  BudgetStatus,
  CleanedTransaction,
  MonthlyBudgetRule,
} from '../types/finance';

export const DEFAULT_MONTHLY_BUDGETS: MonthlyBudgetRule[] = [
  { category: 'Rent', monthlyLimit: 15000 },
  { category: 'Groceries', monthlyLimit: 7500 },
  { category: 'Food', monthlyLimit: 5000 },
  { category: 'Shopping', monthlyLimit: 6000 },
  { category: 'Transportation', monthlyLimit: 3500 },
  { category: 'Electricity', monthlyLimit: 2500 },
  { category: 'Healthcare', monthlyLimit: 3000 },
  { category: 'Education', monthlyLimit: 3500 },
  { category: 'Entertainment', monthlyLimit: 2500 },
  { category: 'Travel', monthlyLimit: 6500 },
  { category: 'Others', monthlyLimit: 3000 },
  { category: 'Uncategorised', monthlyLimit: 1500 },
];

/**
 * Mirrors Oracle PL/SQL function: FN_GET_NET_CATEGORY_SPEND
 * Refunds reduce net spending; Income is strictly excluded from expenses.
 */
export function fnGetNetCategorySpend(
  transactions: CleanedTransaction[],
  category: string,
  month: number,
  year: number
): { grossExpenses: number; refundsDeducted: number; netSpend: number } {
  let grossExpenses = 0;
  let refundsDeducted = 0;

  for (const txn of transactions) {
    if (txn.Month !== month || txn.Year !== year || txn.Category !== category) {
      continue;
    }
    if (txn.Transaction_Type === 'Expense') {
      grossExpenses += txn.Amount;
    } else if (txn.Transaction_Type === 'Refund') {
      refundsDeducted += txn.Amount;
    }
    // Transaction_Type === 'Income' is explicitly excluded!
  }

  const netSpend = Math.max(0, Number((grossExpenses - refundsDeducted).toFixed(2)));
  return {
    grossExpenses: Number(grossExpenses.toFixed(2)),
    refundsDeducted: Number(refundsDeducted.toFixed(2)),
    netSpend,
  };
}

/**
 * Mirrors Oracle PL/SQL procedure: SP_VALIDATE_MONTHLY_BUDGETS
 * Evaluates every budgeted category for a given month/year, returns detailed status,
 * and emits deduplicated alerts into BUDGET_ALERTS.
 */
export function spValidateMonthlyBudgets(
  transactions: CleanedTransaction[],
  budgets: MonthlyBudgetRule[],
  month: number,
  year: number,
  existingAlerts: BudgetAlertRecord[] = [],
  userId = 101
): {
  evaluations: BudgetEvaluationRow[];
  updatedAlerts: BudgetAlertRecord[];
  newlyInsertedCount: number;
  skippedDuplicateCount: number;
  plsqlExecutionLog: string[];
} {
  const evaluations: BudgetEvaluationRow[] = [];
  const updatedAlerts = [...existingAlerts];
  let newlyInsertedCount = 0;
  let skippedDuplicateCount = 0;
  const plsqlExecutionLog: string[] = [];

  plsqlExecutionLog.push(
    `EXEC SP_VALIDATE_MONTHLY_BUDGETS(p_user_id => ${userId}, p_month => ${month}, p_year => ${year});`
  );

  let nextAlertId =
    updatedAlerts.reduce((max, a) => Math.max(max, a.alertId), 5000) + 1;

  for (const rule of budgets) {
    const { grossExpenses, refundsDeducted, netSpend } = fnGetNetCategorySpend(
      transactions,
      rule.category,
      month,
      year
    );

    const budgetLimit = rule.monthlyLimit;
    const utilisationPct =
      budgetLimit > 0 ? Number(((netSpend / budgetLimit) * 100).toFixed(1)) : 0;
    const breachAmount =
      netSpend > budgetLimit ? Number((netSpend - budgetLimit).toFixed(2)) : 0;
    const remainingBudget =
      budgetLimit >= netSpend ? Number((budgetLimit - netSpend).toFixed(2)) : 0;

    let status: BudgetStatus = 'WITHIN BUDGET';
    if (netSpend > budgetLimit) {
      status = 'EXCEEDED';
    } else if (utilisationPct >= 85) {
      status = 'WARNING';
    }

    evaluations.push({
      category: rule.category,
      budgetLimit,
      grossExpenses,
      refundsDeducted,
      actualNetSpend: netSpend,
      remainingBudget,
      breachAmount,
      utilisationPct,
      status,
    });

    if (status === 'EXCEEDED' || status === 'WARNING') {
      const duplicateExists = updatedAlerts.some(
        (a) =>
          a.userId === userId &&
          a.category === rule.category &&
          a.month === month &&
          a.year === year &&
          a.alertStatus === status
      );

      if (duplicateExists) {
        skippedDuplicateCount++;
        plsqlExecutionLog.push(
          `[DEDUP] Alert already exists for (${rule.category}, ${month}/${year}, ${status}) — skipped insert.`
        );
      } else {
        const msg =
          status === 'EXCEEDED'
            ? `Budget exceeded for ${rule.category}: Net ₹${netSpend.toLocaleString('en-IN')} vs Limit ₹${budgetLimit.toLocaleString('en-IN')} (Breach ₹${breachAmount.toLocaleString('en-IN')}).`
            : `Approaching budget limit for ${rule.category}: ${utilisationPct}% utilised (₹${netSpend.toLocaleString('en-IN')} of ₹${budgetLimit.toLocaleString('en-IN')}).`;

        updatedAlerts.unshift({
          alertId: nextAlertId++,
          userId,
          category: rule.category,
          month,
          year,
          budgetLimit,
          actualNetSpend: netSpend,
          breachAmount,
          utilisationPct,
          thresholdPct: status === 'EXCEEDED' ? 101 : 85,
          alertStatus: status === 'EXCEEDED' ? 'EXCEEDED' : 'ALERT',
          alertMessage: msg,
          isRead: false,
          createdAt: `${year}-${String(month).padStart(2, '0')}-28 18:30:00`,
        });
        newlyInsertedCount++;
        plsqlExecutionLog.push(
          `[INSERT BUDGET_ALERTS] ${rule.category} | Status=${status} | Net=₹${netSpend} | Breach=₹${breachAmount}`
        );
      }
    }
  }

  plsqlExecutionLog.push(
    `COMMIT; -- Inserted ${newlyInsertedCount} new alert(s), skipped ${skippedDuplicateCount} duplicate(s).`
  );

  return {
    evaluations: evaluations.sort((a, b) => b.utilisationPct - a.utilisationPct),
    updatedAlerts,
    newlyInsertedCount,
    skippedDuplicateCount,
    plsqlExecutionLog,
  };
}

export function computeKpisForSelection(
  transactions: CleanedTransaction[],
  budgets: MonthlyBudgetRule[],
  selectedMonth: number | 'ALL',
  selectedYear: number
) {
  const filtered = transactions.filter((t) => {
    if (t.Year !== selectedYear) return false;
    if (selectedMonth !== 'ALL' && t.Month !== selectedMonth) return false;
    return true;
  });

  let totalExpenses = 0;
  let totalRefunds = 0;
  let totalIncome = 0;

  for (const t of filtered) {
    if (t.Transaction_Type === 'Expense') totalExpenses += t.Amount;
    else if (t.Transaction_Type === 'Refund') totalRefunds += t.Amount;
    else if (t.Transaction_Type === 'Income') totalIncome += t.Amount;
  }

  const netSpending = Math.max(0, totalExpenses - totalRefunds);
  const monthlyBudgetSum = budgets.reduce((sum, b) => sum + b.monthlyLimit, 0);
  const effectiveBudget =
    selectedMonth === 'ALL' ? monthlyBudgetSum * 12 : monthlyBudgetSum;
  const remainingBudget = effectiveBudget - netSpending;
  const utilisationPct =
    effectiveBudget > 0 ? (netSpending / effectiveBudget) * 100 : 0;

  return {
    totalExpenses: Number(totalExpenses.toFixed(2)),
    totalRefunds: Number(totalRefunds.toFixed(2)),
    totalIncome: Number(totalIncome.toFixed(2)),
    netSpending: Number(netSpending.toFixed(2)),
    effectiveBudget: Number(effectiveBudget.toFixed(2)),
    remainingBudget: Number(remainingBudget.toFixed(2)),
    utilisationPct: Number(utilisationPct.toFixed(1)),
    transactionCount: filtered.length,
  };
}
