import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runCleaningPipeline } from '../src/data/cleaningPipeline';
import { DEFAULT_MONTHLY_BUDGETS } from '../src/data/plsqlEngine';
import type {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  BudgetStatus,
  MonthlyBudgetRule,
  RecurringTransaction,
  SavingsGoal,
  TransactionRecord,
  UserProfile,
} from '../src/types/finance';
import { hashPassword } from './auth';

export interface StoredUser extends Omit<UserProfile, 'userId'> {
  userId: number;
  passwordHash: string;
}

export interface StoredBudget extends MonthlyBudgetRule {
  id: number;
  userId: string | number;
  month: number;
  year: number;
}

export interface DatabaseState {
  users: StoredUser[];
  transactions: TransactionRecord[];
  budgets: StoredBudget[];
  alerts: BudgetAlertRecord[];
  savingsGoals: SavingsGoal[];
  recurringTransactions: RecurringTransaction[];
  nextIds: {
    userId: number;
    budgetId: number;
    alertId: number;
    goalId: number;
    contributionId: number;
    recurringId: number;
    txnSeq: number;
  };
}

const IS_SERVERLESS = Boolean(
  process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.LAMBDA_TASK_ROOT
);
const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'finledger_data')
  : path.resolve(process.cwd(), '.data');
const DB_PATH = path.join(DATA_DIR, 'finledger_db.json');
let memoryFallbackState: DatabaseState | null = null;

export const DEMO_EMAIL = 'aarav.sharma@finledger.edu';
export const DEMO_PASSWORD = 'FinLedger@2026';

function createInitialSeedDatabase(): DatabaseState {
  const demoUserId = 101;
  const demoUser: StoredUser = {
    userId: demoUserId,
    fullName: 'Aarav Sharma',
    email: DEMO_EMAIL,
    currencyCode: 'INR',
    createdAt: '2026-01-01T09:00:00.000Z',
    passwordHash: hashPassword(DEMO_PASSWORD),
  };

  const pipeline = runCleaningPipeline();
  const transactions: TransactionRecord[] = pipeline.cleanedRows.map((row) => ({
    ...row,
    User_ID: demoUserId,
    Notes: row.wasAutoCategorised ? 'Auto-categorised via keyword rule' : '',
  }));

  let budgetId = 1;
  const budgets: StoredBudget[] = [];
  // Seed budgets across all 12 months of 2026 for User 101
  for (let m = 1; m <= 12; m++) {
    for (const rule of DEFAULT_MONTHLY_BUDGETS) {
      budgets.push({
        id: budgetId++,
        userId: demoUserId,
        category: rule.category,
        monthlyLimit: rule.monthlyLimit,
        month: m,
        year: 2026,
      });
    }
  }

  const savingsGoals: SavingsGoal[] = [
    {
      id: 1,
      userId: demoUserId,
      title: 'Buy a Laptop',
      targetAmount: 70000,
      currentAmount: 48500,
      targetDate: '2027-03-31',
      createdAt: '2026-02-01T10:00:00.000Z',
      contributions: [
        { id: 1, goalId: 1, amount: 25000, note: 'Initial savings transfer', date: '2026-02-05' },
        { id: 2, goalId: 1, amount: 12500, note: 'Freelance bonus allocation', date: '2026-06-15' },
        { id: 3, goalId: 1, amount: 11000, note: 'Monthly surplus sweep', date: '2026-10-20' },
      ],
    },
    {
      id: 2,
      userId: demoUserId,
      title: 'Emergency Fund',
      targetAmount: 50000,
      currentAmount: 38000,
      targetDate: '2027-01-31',
      createdAt: '2026-01-15T10:00:00.000Z',
      contributions: [
        { id: 4, goalId: 2, amount: 20000, note: 'Core reserve deposit', date: '2026-01-20' },
        { id: 5, goalId: 2, amount: 18000, note: 'Q3 savings top-up', date: '2026-09-10' },
      ],
    },
    {
      id: 3,
      userId: demoUserId,
      title: 'Vacation',
      targetAmount: 30000,
      currentAmount: 14500,
      targetDate: '2027-05-15',
      createdAt: '2026-04-01T10:00:00.000Z',
      contributions: [
        { id: 6, goalId: 3, amount: 8500, note: 'Travel jar start', date: '2026-04-12' },
        { id: 7, goalId: 3, amount: 6000, note: 'Refund cashback saved', date: '2026-11-08' },
      ],
    },
  ];

  const recurringTransactions: RecurringTransaction[] = [
    {
      id: 1,
      userId: demoUserId,
      description: 'Monthly Apartment Rent Transfer',
      merchant: 'Prestige Homes',
      amount: 14500,
      transactionType: 'Expense',
      category: 'Rent',
      paymentMethod: 'Net Banking',
      frequency: 'Monthly',
      nextDueDate: '2027-01-03',
      lastExecutedDate: '2026-12-03',
      isActive: true,
    },
    {
      id: 2,
      userId: demoUserId,
      description: 'Tata Power Electricity Bill',
      merchant: 'Tata Power',
      amount: 2150,
      transactionType: 'Expense',
      category: 'Electricity',
      paymentMethod: 'UPI',
      frequency: 'Monthly',
      nextDueDate: '2027-01-10',
      lastExecutedDate: '2026-12-10',
      isActive: true,
    },
    {
      id: 3,
      userId: demoUserId,
      description: 'Airtel Fiber Broadband Plan',
      merchant: 'Airtel',
      amount: 999,
      transactionType: 'Expense',
      category: 'Others',
      paymentMethod: 'UPI',
      frequency: 'Monthly',
      nextDueDate: '2027-01-15',
      lastExecutedDate: '2026-12-15',
      isActive: true,
    },
    {
      id: 4,
      userId: demoUserId,
      description: 'Netflix Monthly Subscription',
      merchant: 'Netflix',
      amount: 649,
      transactionType: 'Expense',
      category: 'Entertainment',
      paymentMethod: 'Credit Card',
      frequency: 'Monthly',
      nextDueDate: '2027-01-18',
      lastExecutedDate: '2026-12-18',
      isActive: true,
    },
  ];

  const state: DatabaseState = {
    users: [demoUser],
    transactions,
    budgets,
    alerts: [],
    savingsGoals,
    recurringTransactions,
    nextIds: {
      userId: 102,
      budgetId,
      alertId: 5001,
      goalId: 4,
      contributionId: 8,
      recurringId: 5,
      txnSeq: 9001,
    },
  };

  // Run initial smart budget evaluation for Dec 2026 so notifications are immediately populated
  evaluateSmartBudgetsForUser(state, demoUserId, 12, 2026);
  return state;
}

export function loadDb(): DatabaseState {
  if (IS_SERVERLESS && memoryFallbackState) {
    return memoryFallbackState;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
      const initial = createInitialSeedDatabase();
      saveDb(initial);
      return initial;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw) as DatabaseState;
    memoryFallbackState = parsed;
    return parsed;
  } catch {
    if (memoryFallbackState) return memoryFallbackState;
    const fallback = createInitialSeedDatabase();
    memoryFallbackState = fallback;
    saveDb(fallback);
    return fallback;
  }
}

export function saveDb(state: DatabaseState): void {
  memoryFallbackState = state;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DB_PATH, JSON.stringify(state, null, 2), 'utf8');
  } catch {
    // Serverless read-only fallback uses memoryFallbackState safely
  }
}

/**
 * Smart Budget Monitoring Engine (PL/SQL Equivalent):
 * - 50%: Normal progress (status NORMAL, no alert row)
 * - 75%: Warning (WARNING alert)
 * - 85%: Alert (ALERT alert)
 * - 100%: Budget Limit Reached (LIMIT REACHED alert)
 * - >100%: Budget Exceeded (EXCEEDED alert with breach amount)
 * Prevents duplicate alerts for the same (userId, category, month, year, thresholdPct).
 */
export function evaluateSmartBudgetsForUser(
  state: DatabaseState,
  userId: string | number,
  month: number,
  year: number
): {
  evaluations: BudgetEvaluationRow[];
  newlyInsertedCount: number;
  skippedDuplicateCount: number;
} {
  const userBudgets = state.budgets.filter(
    (b) => b.userId === userId && b.month === month && b.year === year
  );
  const userTxns = state.transactions.filter(
    (t) => t.User_ID === userId && t.Month === month && t.Year === year
  );

  const evaluations: BudgetEvaluationRow[] = [];
  let newlyInsertedCount = 0;
  let skippedDuplicateCount = 0;

  for (const b of userBudgets) {
    let grossExpenses = 0;
    let refundsDeducted = 0;

    for (const t of userTxns) {
      if (t.Category !== b.category) continue;
      if (t.Transaction_Type === 'Expense') grossExpenses += t.Amount;
      else if (t.Transaction_Type === 'Refund') refundsDeducted += t.Amount;
      // Income strictly excluded
    }

    const actualNetSpend = Math.max(0, Number((grossExpenses - refundsDeducted).toFixed(2)));
    const budgetLimit = b.monthlyLimit;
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
      budgetId: b.id,
      category: b.category,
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
      const exists = state.alerts.some(
        (a) =>
          a.userId === userId &&
          a.category === b.category &&
          a.month === month &&
          a.year === year &&
          a.thresholdPct === thresholdToEmit!.pct
      );
      if (exists) {
        skippedDuplicateCount++;
      } else {
        state.alerts.unshift({
          alertId: state.nextIds.alertId++,
          userId,
          category: b.category,
          month,
          year,
          budgetLimit,
          actualNetSpend,
          breachAmount,
          utilisationPct,
          thresholdPct: thresholdToEmit.pct,
          alertStatus: thresholdToEmit.label,
          alertMessage: thresholdToEmit.msg,
          isRead: false,
          createdAt: new Date().toISOString(),
        });
        newlyInsertedCount++;
      }
    }
  }

  evaluations.sort((a, b) => b.utilisationPct - a.utilisationPct);
  return { evaluations, newlyInsertedCount, skippedDuplicateCount };
}
