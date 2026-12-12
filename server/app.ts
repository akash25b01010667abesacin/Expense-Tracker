import express from 'express';
import {
  classifyExpenseKeyword,
  parseTransactionDate,
  runCleaningPipeline,
} from '../src/data/cleaningPipeline';
import { DEFAULT_MONTHLY_BUDGETS } from '../src/data/plsqlEngine';
import type {
  ExpenseCategory,
  PaymentMethod,
  RecurrenceFrequency,
  TransactionRecord,
  TransactionType,
} from '../src/types/finance';
import {
  hashPassword,
  requireAuth,
  signJwt,
  verifyPassword,
  type AuthenticatedRequest,
} from './auth';
import {
  DEMO_EMAIL,
  evaluateSmartBudgetsForUser,
  loadDb,
  saveDb,
} from './db';
import { buildMonthlyPredictions } from './mlForecast';
import {
  extractReceiptWithGemini,
  runFinancialAssistantChat,
} from './aiService';
import { fetchSupabaseUserSnapshot } from './supabaseRest';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const VALID_TYPES = new Set<TransactionType>(['Expense', 'Refund', 'Income']);
const VALID_CATEGORIES = new Set<ExpenseCategory>([
  'Food',
  'Shopping',
  'Transportation',
  'Rent',
  'Electricity',
  'Healthcare',
  'Education',
  'Entertainment',
  'Groceries',
  'Travel',
  'Others',
  'Uncategorised',
]);
const VALID_METHODS = new Set<PaymentMethod>([
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Cash',
  'Wallet',
]);

function addIntervalToDate(isoDate: string, freq: RecurrenceFrequency): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (freq === 'Daily') dt.setUTCDate(dt.getUTCDate() + 1);
  else if (freq === 'Weekly') dt.setUTCDate(dt.getUTCDate() + 7);
  else if (freq === 'Monthly') dt.setUTCMonth(dt.getUTCMonth() + 1);
  else if (freq === 'Yearly') dt.setUTCFullYear(dt.getUTCFullYear() + 1);
  return dt.toISOString().slice(0, 10);
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const router = express.Router();

  // Health endpoint
  router.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  /* ==========================================================================
     1. AUTHENTICATION ENDPOINTS
     ========================================================================== */
  router.post('/auth/register', (req, res) => {
    const { fullName, email, password, currencyCode } = req.body ?? {};
    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const db = loadDb();
    const normalizedEmail = email.trim().toLowerCase();
    if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = db.nextIds.userId++;
    const safeCurrency = ['INR', 'USD', 'EUR', 'GBP'].includes(currencyCode)
      ? currencyCode
      : 'INR';

    const newUser = {
      userId,
      fullName: fullName.trim(),
      email: normalizedEmail,
      currencyCode: safeCurrency as 'INR' | 'USD' | 'EUR' | 'GBP',
      createdAt: new Date().toISOString(),
      passwordHash: hashPassword(password),
    };
    db.users.push(newUser);

    const now = new Date();
    const curMonth = now.getMonth() + 1;
    const curYear = now.getFullYear();
    for (const rule of DEFAULT_MONTHLY_BUDGETS) {
      db.budgets.push({
        id: db.nextIds.budgetId++,
        userId,
        category: rule.category,
        monthlyLimit: rule.monthlyLimit,
        month: curMonth,
        year: curYear,
      });
    }

    saveDb(db);
    const token = signJwt(userId, newUser.email);
    res.status(201).json({
      token,
      user: {
        userId: newUser.userId,
        fullName: newUser.fullName,
        email: newUser.email,
        currencyCode: newUser.currencyCode,
        createdAt: newUser.createdAt,
      },
    });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    const token = signJwt(user.userId, user.email);
    res.json({
      token,
      user: {
        userId: user.userId,
        fullName: user.fullName,
        email: user.email,
        currencyCode: user.currencyCode,
        createdAt: user.createdAt,
      },
    });
  });

  router.post('/auth/demo', (_req, res) => {
    const db = loadDb();
    const demoUser = db.users.find((u) => u.email === DEMO_EMAIL);
    if (!demoUser) {
      res.status(404).json({ error: 'Demo user unavailable.' });
      return;
    }
    const token = signJwt(demoUser.userId, demoUser.email);
    res.json({
      token,
      user: {
        userId: demoUser.userId,
        fullName: demoUser.fullName,
        email: demoUser.email,
        currencyCode: demoUser.currencyCode,
        createdAt: demoUser.createdAt,
      },
    });
  });

  router.post('/auth/forgot-password', (req, res) => {
    const { email, newPassword } = req.body ?? {};
    if (typeof email !== 'string' || typeof newPassword !== 'string' || newPassword.length < 6) {
      res.status(400).json({ error: 'Provide a valid email and a new password (min 6 chars).' });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
    if (!user) {
      res.status(404).json({ error: 'No account found with that email address.' });
      return;
    }
    if (user.email === DEMO_EMAIL) {
      res.status(403).json({ error: 'Demo account password cannot be modified.' });
      return;
    }
    user.passwordHash = hashPassword(newPassword);
    saveDb(db);
    res.json({ message: 'Password updated successfully. You can now sign in.' });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser!.authProvider === 'supabase') {
      res.json({
        userId: req.authUser!.userId,
        fullName: req.authUser!.fullName || req.authUser!.email.split('@')[0],
        email: req.authUser!.email,
        currencyCode: req.authUser!.currencyCode || 'INR',
        createdAt: req.authUser!.createdAt || new Date().toISOString(),
        authProvider: 'supabase',
      });
      return;
    }
    const db = loadDb();
    const user = db.users.find((u) => u.userId === req.authUser!.userId);
    if (!user) {
      res.status(404).json({ error: 'User profile not found.' });
      return;
    }
    res.json({
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      currencyCode: user.currencyCode,
      createdAt: user.createdAt,
      authProvider: 'demo',
    });
  });

  router.put('/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const { fullName, currencyCode } = req.body ?? {};
    const db = loadDb();
    const user = db.users.find((u) => u.userId === req.authUser!.userId);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (typeof fullName === 'string' && fullName.trim().length >= 2) {
      user.fullName = fullName.trim();
    }
    if (['INR', 'USD', 'EUR', 'GBP'].includes(currencyCode)) {
      user.currencyCode = currencyCode;
    }
    saveDb(db);
    res.json({
      userId: user.userId,
      fullName: user.fullName,
      email: user.email,
      currencyCode: user.currencyCode,
      createdAt: user.createdAt,
    });
  });

  /* ==========================================================================
     2. TRANSACTIONS CRUD & SAMPLE LOADER
     ========================================================================== */
  router.get('/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDb();
    const userId = req.authUser!.userId;
    const txns = db.transactions
      .filter((t) => t.User_ID === userId)
      .sort((a, b) => b.Transaction_Date.localeCompare(a.Transaction_Date));
    res.json({ transactions: txns });
  });

  router.post('/transactions', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const {
      Transaction_Date,
      Description,
      Amount,
      Transaction_Type,
      Category,
      Payment_Method,
      Merchant,
      Notes,
    } = req.body ?? {};

    if (typeof Description !== 'string' || !Description.trim()) {
      res.status(400).json({ error: 'Transaction description is required.' });
      return;
    }

    const parsedDate = parseTransactionDate(String(Transaction_Date || ''));
    if (!parsedDate) {
      res.status(400).json({ error: 'Invalid transaction date. Use YYYY-MM-DD or DD/MM/YYYY.' });
      return;
    }

    const numericAmount = Number(Amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      res.status(400).json({ error: 'Amount must be a positive number greater than 0.' });
      return;
    }

    const txType: TransactionType = VALID_TYPES.has(Transaction_Type)
      ? Transaction_Type
      : 'Expense';
    const merchantStr = typeof Merchant === 'string' && Merchant.trim() ? Merchant.trim() : 'General Merchant';
    const paymentMethod: PaymentMethod = VALID_METHODS.has(Payment_Method) ? Payment_Method : 'UPI';

    const requestedCat = typeof Category === 'string' ? Category.trim() : '';
    let finalCategory: ExpenseCategory;
    let wasAutoCategorised = false;
    if (!requestedCat || !VALID_CATEGORIES.has(requestedCat as ExpenseCategory)) {
      finalCategory = classifyExpenseKeyword(Description.trim(), merchantStr);
      wasAutoCategorised = finalCategory !== 'Uncategorised';
    } else {
      finalCategory = requestedCat as ExpenseCategory;
    }

    const db = loadDb();
    const duplicate = db.transactions.some(
      (t) =>
        t.User_ID === userId &&
        t.Transaction_Date === parsedDate.iso &&
        t.Description.toLowerCase() === Description.trim().toLowerCase() &&
        Math.abs(t.Amount - Number(numericAmount.toFixed(2))) < 0.01 &&
        t.Merchant.toLowerCase() === merchantStr.toLowerCase()
    );
    if (duplicate) {
      res.status(409).json({
        error: 'Duplicate transaction detected (same date, description, merchant, and amount).',
      });
      return;
    }

    const newTxn: TransactionRecord = {
      Transaction_ID: `TXN-${db.nextIds.txnSeq++}`,
      User_ID: userId,
      Transaction_Date: parsedDate.iso,
      Description: Description.trim(),
      Amount: Number(numericAmount.toFixed(2)),
      Transaction_Type: txType,
      Category: finalCategory,
      Payment_Method: paymentMethod,
      Merchant: merchantStr,
      Notes: typeof Notes === 'string' ? Notes.trim() : '',
      Month: parsedDate.month,
      Year: parsedDate.year,
      MonthLabel: `${MONTH_NAMES[parsedDate.month - 1]} ${parsedDate.year}`,
      wasAutoCategorised,
      wasDateNormalized: parsedDate.format !== 'YYYY-MM-DD',
      originalDateFormat: parsedDate.format,
    };

    db.transactions.unshift(newTxn);

    if (txType !== 'Income') {
      evaluateSmartBudgetsForUser(db, userId, parsedDate.month, parsedDate.year);
    }

    saveDb(db);
    res.status(201).json({ transaction: newTxn });
  });

  router.put('/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const txnId = req.params.id;
    const db = loadDb();
    const idx = db.transactions.findIndex(
      (t) => t.Transaction_ID === txnId && t.User_ID === userId
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }

    const existing = db.transactions[idx];
    const {
      Transaction_Date,
      Description,
      Amount,
      Transaction_Type,
      Category,
      Payment_Method,
      Merchant,
      Notes,
    } = req.body ?? {};

    let nextDate = existing.Transaction_Date;
    let nextMonth = existing.Month;
    let nextYear = existing.Year;
    if (Transaction_Date !== undefined) {
      const parsed = parseTransactionDate(String(Transaction_Date));
      if (!parsed) {
        res.status(400).json({ error: 'Invalid transaction date.' });
        return;
      }
      nextDate = parsed.iso;
      nextMonth = parsed.month;
      nextYear = parsed.year;
    }

    let nextAmount = existing.Amount;
    if (Amount !== undefined) {
      const num = Number(Amount);
      if (!Number.isFinite(num) || num <= 0) {
        res.status(400).json({ error: 'Amount must be greater than 0.' });
        return;
      }
      nextAmount = Number(num.toFixed(2));
    }

    const nextDesc =
      typeof Description === 'string' && Description.trim()
        ? Description.trim()
        : existing.Description;
    const nextMerch =
      typeof Merchant === 'string' && Merchant.trim() ? Merchant.trim() : existing.Merchant;

    const updated: TransactionRecord = {
      ...existing,
      Transaction_Date: nextDate,
      Month: nextMonth,
      Year: nextYear,
      MonthLabel: `${MONTH_NAMES[nextMonth - 1]} ${nextYear}`,
      Description: nextDesc,
      Amount: nextAmount,
      Transaction_Type: VALID_TYPES.has(Transaction_Type)
        ? Transaction_Type
        : existing.Transaction_Type,
      Category: VALID_CATEGORIES.has(Category) ? Category : existing.Category,
      Payment_Method: VALID_METHODS.has(Payment_Method)
        ? Payment_Method
        : existing.Payment_Method,
      Merchant: nextMerch,
      Notes: typeof Notes === 'string' ? Notes.trim() : existing.Notes,
    };

    db.transactions[idx] = updated;
    evaluateSmartBudgetsForUser(db, userId, nextMonth, nextYear);
    saveDb(db);
    res.json({ transaction: updated });
  });

  router.delete('/transactions/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const txnId = req.params.id;
    const db = loadDb();
    const idx = db.transactions.findIndex(
      (t) => t.Transaction_ID === txnId && t.User_ID === userId
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const [removed] = db.transactions.splice(idx, 1);
    evaluateSmartBudgetsForUser(db, userId, removed.Month, removed.Year);
    saveDb(db);
    res.json({ deleted: true, transactionId: txnId });
  });

  router.post('/transactions/seed-sample', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const db = loadDb();
    const existingCount = db.transactions.filter((t) => t.User_ID === userId).length;
    if (existingCount > 0) {
      res.status(400).json({ error: 'Your account already contains transactions.' });
      return;
    }
    const pipeline = runCleaningPipeline();
    for (const row of pipeline.cleanedRows) {
      db.transactions.push({
        ...row,
        Transaction_ID: `U${userId}-${row.Transaction_ID}`,
        User_ID: userId,
        Notes: 'Imported 2026 sample ledger',
      });
    }
    for (let m = 1; m <= 12; m++) {
      for (const rule of DEFAULT_MONTHLY_BUDGETS) {
        const hasBudget = db.budgets.some(
          (b) => b.userId === userId && b.category === rule.category && b.month === m && b.year === 2026
        );
        if (!hasBudget) {
          db.budgets.push({
            id: db.nextIds.budgetId++,
            userId,
            category: rule.category,
            monthlyLimit: rule.monthlyLimit,
            month: m,
            year: 2026,
          });
        }
      }
    }
    evaluateSmartBudgetsForUser(db, userId, 12, 2026);
    saveDb(db);
    res.status(201).json({ importedCount: pipeline.cleanedRows.length });
  });

  /* ==========================================================================
     3. BUDGETS & SMART NOTIFICATIONS
     ========================================================================== */
  router.get('/budgets', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const month = Number(req.query.month) || 12;
    const year = Number(req.query.year) || 2026;
    const db = loadDb();

    const hasForPeriod = db.budgets.some(
      (b) => b.userId === userId && b.month === month && b.year === year
    );
    if (!hasForPeriod) {
      for (const rule of DEFAULT_MONTHLY_BUDGETS) {
        db.budgets.push({
          id: db.nextIds.budgetId++,
          userId,
          category: rule.category,
          monthlyLimit: rule.monthlyLimit,
          month,
          year,
        });
      }
      saveDb(db);
    }

    const result = evaluateSmartBudgetsForUser(db, userId, month, year);
    saveDb(db);
    const budgets = db.budgets.filter(
      (b) => b.userId === userId && b.month === month && b.year === year
    );
    res.json({ budgets, ...result });
  });

  router.post('/budgets', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const { category, monthlyLimit, month, year } = req.body ?? {};
    if (!VALID_CATEGORIES.has(category)) {
      res.status(400).json({ error: 'Invalid budget category.' });
      return;
    }
    const limitNum = Number(monthlyLimit);
    const mNum = Number(month) || 12;
    const yNum = Number(year) || 2026;
    if (!Number.isFinite(limitNum) || limitNum < 0) {
      res.status(400).json({ error: 'Monthly limit must be 0 or greater.' });
      return;
    }

    const db = loadDb();
    let target = db.budgets.find(
      (b) =>
        b.userId === userId &&
        b.category === category &&
        b.month === mNum &&
        b.year === yNum
    );
    if (target) {
      target.monthlyLimit = Number(limitNum.toFixed(2));
    } else {
      target = {
        id: db.nextIds.budgetId++,
        userId,
        category,
        monthlyLimit: Number(limitNum.toFixed(2)),
        month: mNum,
        year: yNum,
      };
      db.budgets.push(target);
    }

    const evalRes = evaluateSmartBudgetsForUser(db, userId, mNum, yNum);
    saveDb(db);
    res.status(201).json({ budget: target, ...evalRes });
  });

  router.put('/budgets/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const limitNum = Number(req.body?.monthlyLimit);
    if (!Number.isFinite(limitNum) || limitNum < 0) {
      res.status(400).json({ error: 'Monthly limit must be >= 0.' });
      return;
    }
    const db = loadDb();
    const target = db.budgets.find((b) => b.id === id && b.userId === userId);
    if (!target) {
      res.status(404).json({ error: 'Budget rule not found.' });
      return;
    }
    target.monthlyLimit = Number(limitNum.toFixed(2));
    const evalRes = evaluateSmartBudgetsForUser(db, userId, target.month, target.year);
    saveDb(db);
    res.json({ budget: target, ...evalRes });
  });

  router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const db = loadDb();
    const notifications = db.alerts.filter((a) => a.userId === userId);
    res.json({ notifications });
  });

  router.post('/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const db = loadDb();
    for (const a of db.alerts) {
      if (a.userId === userId) a.isRead = true;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  /* ==========================================================================
     4. ANALYTICS ENDPOINTS
     ========================================================================== */
  router.get('/analytics/overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const monthParam = req.query.month ? Number(req.query.month) : null;
    const yearParam = Number(req.query.year) || 2026;
    const db = loadDb();

    const userTxns = db.transactions.filter((t) => t.User_ID === userId);
    const scoped = userTxns.filter(
      (t) => t.Year === yearParam && (!monthParam || t.Month === monthParam)
    );

    const totalExpenses = scoped
      .filter((t) => t.Transaction_Type === 'Expense')
      .reduce((s, t) => s + t.Amount, 0);
    const totalRefunds = scoped
      .filter((t) => t.Transaction_Type === 'Refund')
      .reduce((s, t) => s + t.Amount, 0);
    const totalIncome = scoped
      .filter((t) => t.Transaction_Type === 'Income')
      .reduce((s, t) => s + t.Amount, 0);
    const netSpending = Math.max(0, totalExpenses - totalRefunds);

    const budgetMonth = monthParam || 12;
    const monthBudgets = db.budgets.filter(
      (b) => b.userId === userId && b.month === budgetMonth && b.year === yearParam
    );
    const monthlyBudget = monthBudgets.reduce((s, b) => s + b.monthlyLimit, 0);

    res.json({
      totalIncome: Number(totalIncome.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalRefunds: Number(totalRefunds.toFixed(2)),
      netSpending: Number(netSpending.toFixed(2)),
      netSavings: Number((totalIncome - netSpending).toFixed(2)),
      monthlyBudget: Number(monthlyBudget.toFixed(2)),
      remainingBudget: Number((monthlyBudget - netSpending).toFixed(2)),
      transactionCount: scoped.length,
    });
  });

  router.get('/analytics/monthly', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const yearParam = Number(req.query.year) || 2026;
    const db = loadDb();
    const userTxns = db.transactions.filter(
      (t) => t.User_ID === userId && t.Year === yearParam
    );

    const months = MONTH_NAMES.map((lbl, idx) => {
      const m = idx + 1;
      const rows = userTxns.filter((t) => t.Month === m);
      const expenses = rows
        .filter((r) => r.Transaction_Type === 'Expense')
        .reduce((s, r) => s + r.Amount, 0);
      const refunds = rows
        .filter((r) => r.Transaction_Type === 'Refund')
        .reduce((s, r) => s + r.Amount, 0);
      const income = rows
        .filter((r) => r.Transaction_Type === 'Income')
        .reduce((s, r) => s + r.Amount, 0);
      const netSpending = Math.max(0, expenses - refunds);
      return {
        month: m,
        monthLabel: `${lbl} ${yearParam}`,
        expenses: Number(expenses.toFixed(2)),
        refunds: Number(refunds.toFixed(2)),
        netSpending: Number(netSpending.toFixed(2)),
        income: Number(income.toFixed(2)),
        savings: Number((income - netSpending).toFixed(2)),
      };
    });

    res.json({ year: yearParam, months });
  });

  router.get('/analytics/categories', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const monthParam = req.query.month ? Number(req.query.month) : null;
    const yearParam = Number(req.query.year) || 2026;
    const db = loadDb();
    const scoped = db.transactions.filter(
      (t) =>
        t.User_ID === userId &&
        t.Year === yearParam &&
        (!monthParam || t.Month === monthParam) &&
        t.Transaction_Type !== 'Income'
    );

    const map = new Map<string, { gross: number; refunds: number; count: number }>();
    for (const t of scoped) {
      const cur = map.get(t.Category) ?? { gross: 0, refunds: 0, count: 0 };
      if (t.Transaction_Type === 'Expense') {
        cur.gross += t.Amount;
        cur.count += 1;
      } else if (t.Transaction_Type === 'Refund') {
        cur.refunds += t.Amount;
      }
      map.set(t.Category, cur);
    }

    const categories = [...map.entries()]
      .map(([category, v]) => ({
        category,
        grossExpenses: Number(v.gross.toFixed(2)),
        refunds: Number(v.refunds.toFixed(2)),
        netSpending: Math.max(0, Number((v.gross - v.refunds).toFixed(2))),
        count: v.count,
      }))
      .sort((a, b) => b.netSpending - a.netSpending);

    res.json({ categories });
  });

  /* ==========================================================================
     5. ML PREDICTIONS
     ========================================================================== */
  router.get('/predictions/monthly', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.authProvider === 'supabase' && authUser.accessToken) {
      try {
        const snap = await fetchSupabaseUserSnapshot(String(authUser.userId), authUser.accessToken);
        res.json(buildMonthlyPredictions(snap.transactions));
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to compute predictions from Supabase.';
        res.status(502).json({ error: msg });
      }
      return;
    }
    const db = loadDb();
    const userTxns = db.transactions.filter((t) => t.User_ID === authUser.userId);
    const report = buildMonthlyPredictions(userTxns);
    res.json(report);
  });

  /* ==========================================================================
     6. SAVINGS GOALS CRUD & CONTRIBUTIONS
     ========================================================================== */
  router.get('/savings', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const db = loadDb();
    const goals = db.savingsGoals.filter((g) => g.userId === userId);
    res.json({ goals });
  });

  router.post('/savings', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const { title, targetAmount, targetDate, currentAmount } = req.body ?? {};
    if (typeof title !== 'string' || title.trim().length < 2) {
      res.status(400).json({ error: 'Goal title is required.' });
      return;
    }
    const targetNum = Number(targetAmount);
    if (!Number.isFinite(targetNum) || targetNum <= 0) {
      res.status(400).json({ error: 'Target amount must be greater than 0.' });
      return;
    }
    const initNum = Math.max(0, Number(currentAmount) || 0);
    const db = loadDb();
    const goal = {
      id: db.nextIds.goalId++,
      userId,
      title: title.trim(),
      targetAmount: Number(targetNum.toFixed(2)),
      currentAmount: Number(initNum.toFixed(2)),
      targetDate: typeof targetDate === 'string' && targetDate ? targetDate : '2027-06-30',
      createdAt: new Date().toISOString(),
      contributions:
        initNum > 0
          ? [
              {
                id: db.nextIds.contributionId++,
                goalId: db.nextIds.goalId - 1,
                amount: Number(initNum.toFixed(2)),
                note: 'Initial deposit',
                date: new Date().toISOString().slice(0, 10),
              },
            ]
          : [],
    };
    db.savingsGoals.push(goal);
    saveDb(db);
    res.status(201).json({ goal });
  });

  router.put('/savings/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const db = loadDb();
    const goal = db.savingsGoals.find((g) => g.id === id && g.userId === userId);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    const { title, targetAmount, targetDate } = req.body ?? {};
    if (typeof title === 'string' && title.trim()) goal.title = title.trim();
    if (targetAmount !== undefined && Number(targetAmount) > 0) {
      goal.targetAmount = Number(Number(targetAmount).toFixed(2));
    }
    if (typeof targetDate === 'string' && targetDate) goal.targetDate = targetDate;
    saveDb(db);
    res.json({ goal });
  });

  router.delete('/savings/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const db = loadDb();
    const idx = db.savingsGoals.findIndex((g) => g.id === id && g.userId === userId);
    if (idx === -1) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    db.savingsGoals.splice(idx, 1);
    saveDb(db);
    res.json({ deleted: true });
  });

  router.post('/savings/:id/contributions', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const { amount, note, date } = req.body ?? {};
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      res.status(400).json({ error: 'Contribution amount must be greater than 0.' });
      return;
    }
    const db = loadDb();
    const goal = db.savingsGoals.find((g) => g.id === id && g.userId === userId);
    if (!goal) {
      res.status(404).json({ error: 'Savings goal not found.' });
      return;
    }
    const contribution = {
      id: db.nextIds.contributionId++,
      goalId: id,
      amount: Number(amtNum.toFixed(2)),
      note: typeof note === 'string' && note.trim() ? note.trim() : 'Savings contribution',
      date:
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10),
    };
    goal.contributions.unshift(contribution);
    goal.currentAmount = Number((goal.currentAmount + contribution.amount).toFixed(2));
    saveDb(db);
    res.status(201).json({ goal, contribution });
  });

  /* ==========================================================================
     7. RECURRING TRANSACTIONS (WITH DUPLICATE PREVENTION)
     ========================================================================== */
  router.get('/recurring', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const db = loadDb();
    res.json({
      recurring: db.recurringTransactions.filter((r) => r.userId === userId),
    });
  });

  router.post('/recurring', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const {
      description,
      merchant,
      amount,
      transactionType,
      category,
      paymentMethod,
      frequency,
      nextDueDate,
    } = req.body ?? {};

    if (typeof description !== 'string' || !description.trim()) {
      res.status(400).json({ error: 'Description is required.' });
      return;
    }
    const amtNum = Number(amount);
    if (!Number.isFinite(amtNum) || amtNum <= 0) {
      res.status(400).json({ error: 'Amount must be greater than 0.' });
      return;
    }
    const parsedDue = parseTransactionDate(String(nextDueDate || ''));
    if (!parsedDue) {
      res.status(400).json({ error: 'Valid next due date is required.' });
      return;
    }
    const allowedFreq: RecurrenceFrequency[] = ['Daily', 'Weekly', 'Monthly', 'Yearly'];
    const safeFreq: RecurrenceFrequency = allowedFreq.includes(frequency) ? frequency : 'Monthly';

    const db = loadDb();
    const rule = {
      id: db.nextIds.recurringId++,
      userId,
      description: description.trim(),
      merchant: typeof merchant === 'string' && merchant.trim() ? merchant.trim() : 'Recurring Biller',
      amount: Number(amtNum.toFixed(2)),
      transactionType: VALID_TYPES.has(transactionType) ? transactionType : 'Expense',
      category: VALID_CATEGORIES.has(category) ? category : 'Others',
      paymentMethod: VALID_METHODS.has(paymentMethod) ? paymentMethod : 'UPI',
      frequency: safeFreq,
      nextDueDate: parsedDue.iso,
      lastExecutedDate: null,
      isActive: true,
    };
    db.recurringTransactions.push(rule);
    saveDb(db);
    res.status(201).json({ recurring: rule });
  });

  router.delete('/recurring/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const db = loadDb();
    const idx = db.recurringTransactions.findIndex((r) => r.id === id && r.userId === userId);
    if (idx === -1) {
      res.status(404).json({ error: 'Recurring schedule not found.' });
      return;
    }
    db.recurringTransactions.splice(idx, 1);
    saveDb(db);
    res.json({ deleted: true });
  });

  router.post('/recurring/:id/run', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.userId;
    const id = Number(req.params.id);
    const db = loadDb();
    const rule = db.recurringTransactions.find((r) => r.id === id && r.userId === userId);
    if (!rule) {
      res.status(404).json({ error: 'Recurring schedule not found.' });
      return;
    }

    const runDate = rule.nextDueDate;
    const alreadyPosted =
      rule.lastExecutedDate === runDate ||
      db.transactions.some(
        (t) =>
          t.User_ID === userId &&
          t.Transaction_Date === runDate &&
          t.Description.toLowerCase() === rule.description.toLowerCase() &&
          Math.abs(t.Amount - rule.amount) < 0.01
      );

    if (alreadyPosted) {
      res.status(409).json({
        error: `Duplicate prevented: Transaction for ${runDate} was already recorded.`,
      });
      return;
    }

    const parsed = parseTransactionDate(runDate)!;
    const createdTxn: TransactionRecord = {
      Transaction_ID: `TXN-${db.nextIds.txnSeq++}`,
      User_ID: userId,
      Transaction_Date: parsed.iso,
      Description: rule.description,
      Amount: rule.amount,
      Transaction_Type: rule.transactionType,
      Category: rule.category,
      Payment_Method: rule.paymentMethod,
      Merchant: rule.merchant,
      Notes: `Posted from ${rule.frequency} recurring schedule #${rule.id}`,
      Month: parsed.month,
      Year: parsed.year,
      MonthLabel: `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`,
    };

    db.transactions.unshift(createdTxn);
    rule.lastExecutedDate = runDate;
    rule.nextDueDate = addIntervalToDate(runDate, rule.frequency);
    evaluateSmartBudgetsForUser(db, userId, parsed.month, parsed.year);
    saveDb(db);

    res.status(201).json({ transaction: createdTxn, recurring: rule });
  });

  /* ==========================================================================
     8. AI FINANCIAL ASSISTANT & OCR RECEIPT SCANNER (SERVER-SIDE GEMINI)
     ========================================================================== */
  router.post('/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
    if (!question) {
      res.status(400).json({ error: 'Please enter a financial question.' });
      return;
    }

    try {
      let userName = authUser.fullName ?? 'User';
      let userTxns: TransactionRecord[] = [];
      let evaluations = [];
      let savingsGoals = [];

      if (authUser.authProvider === 'supabase' && authUser.accessToken) {
        const snap = await fetchSupabaseUserSnapshot(String(authUser.userId), authUser.accessToken);
        userTxns = snap.transactions;
        evaluations = snap.evaluations;
        savingsGoals = snap.savingsGoals;
      } else {
        const db = loadDb();
        const user = db.users.find((u) => u.userId === authUser.userId);
        userName = user?.fullName ?? 'User';
        userTxns = db.transactions.filter((t) => t.User_ID === authUser.userId);
        const latestMonth = userTxns[0]?.Month ?? 12;
        const latestYear = userTxns[0]?.Year ?? 2026;
        evaluations = evaluateSmartBudgetsForUser(db, authUser.userId, latestMonth, latestYear).evaluations;
        savingsGoals = db.savingsGoals.filter((g) => g.userId === authUser.userId);
      }

      const prediction = buildMonthlyPredictions(userTxns);
      const answer = await runFinancialAssistantChat({
        question,
        userName,
        transactions: userTxns,
        evaluations,
        savingsGoals,
        prediction,
      });
      res.json({ answer });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reach AI assistant.';
      res.status(502).json({ error: message });
    }
  });

  router.post('/receipts/scan', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { base64Data, mimeType } = req.body ?? {};
    const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/webp']);
    if (typeof mimeType !== 'string' || !allowedMimes.has(mimeType)) {
      res.status(400).json({ error: 'Supported receipt image types: PNG, JPEG, or WebP.' });
      return;
    }
    if (typeof base64Data !== 'string' || base64Data.length < 32 || base64Data.length > 6_000_000) {
      res.status(400).json({ error: 'Invalid or oversized receipt image payload.' });
      return;
    }

    try {
      const extracted = await extractReceiptWithGemini({ base64Data, mimeType });
      res.json({ extracted });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Receipt OCR extraction failed.';
      res.status(502).json({ error: message });
    }
  });

  /* ==========================================================================
     9. REPORTS ENDPOINTS
     ========================================================================== */
  router.get('/reports/monthly', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const monthParam = req.query.month ? Number(req.query.month) : null;
    const yearParam = Number(req.query.year) || 2026;

    try {
      let allUserTxns: TransactionRecord[] = [];
      let budgetEvaluations = [];

      if (authUser.authProvider === 'supabase' && authUser.accessToken) {
        const snap = await fetchSupabaseUserSnapshot(
          String(authUser.userId),
          authUser.accessToken,
          monthParam || 12,
          yearParam
        );
        allUserTxns = snap.transactions;
        budgetEvaluations = snap.evaluations;
      } else {
        const db = loadDb();
        allUserTxns = db.transactions.filter((t) => t.User_ID === authUser.userId);
        budgetEvaluations = evaluateSmartBudgetsForUser(
          db,
          authUser.userId,
          monthParam || 12,
          yearParam
        ).evaluations;
      }

      const scoped = allUserTxns.filter(
        (t) => t.Year === yearParam && (!monthParam || t.Month === monthParam)
      );
      const income = scoped.filter((t) => t.Transaction_Type === 'Income').reduce((s, t) => s + t.Amount, 0);
      const expenses = scoped.filter((t) => t.Transaction_Type === 'Expense').reduce((s, t) => s + t.Amount, 0);
      const refunds = scoped.filter((t) => t.Transaction_Type === 'Refund').reduce((s, t) => s + t.Amount, 0);
      const netSpending = Math.max(0, expenses - refunds);

      const catMap = new Map<string, number>();
      for (const t of scoped) {
        if (t.Transaction_Type === 'Income') continue;
        catMap.set(
          t.Category,
          (catMap.get(t.Category) ?? 0) + (t.Transaction_Type === 'Refund' ? -t.Amount : t.Amount)
        );
      }
      const categories = [...catMap.entries()]
        .map(([category, net]) => ({ category, net: Math.max(0, Number(net.toFixed(2))) }))
        .sort((a, b) => b.net - a.net);

      res.json({
        periodLabel: monthParam ? `${MONTH_NAMES[monthParam - 1]} ${yearParam}` : `Full Year ${yearParam}`,
        income: Number(income.toFixed(2)),
        grossExpenses: Number(expenses.toFixed(2)),
        refunds: Number(refunds.toFixed(2)),
        netSpending: Number(netSpending.toFixed(2)),
        netSavings: Number((income - netSpending).toFixed(2)),
        categories,
        budgetEvaluations,
        transactionCount: scoped.length,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to build monthly report.';
      res.status(502).json({ error: msg });
    }
  });

  router.get('/reports/export', requireAuth, async (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const monthParam = req.query.month ? Number(req.query.month) : null;
    const yearParam = Number(req.query.year) || 2026;

    try {
      let allUserTxns: TransactionRecord[] = [];
      if (authUser.authProvider === 'supabase' && authUser.accessToken) {
        const snap = await fetchSupabaseUserSnapshot(String(authUser.userId), authUser.accessToken);
        allUserTxns = snap.transactions;
      } else {
        const db = loadDb();
        allUserTxns = db.transactions.filter((t) => t.User_ID === authUser.userId);
      }

      const scoped = allUserTxns
        .filter((t) => t.Year === yearParam && (!monthParam || t.Month === monthParam))
        .sort((a, b) => a.Transaction_Date.localeCompare(b.Transaction_Date));

      const header =
        'Transaction_ID,User_ID,Transaction_Date,Description,Amount,Transaction_Type,Category,Payment_Method,Merchant,Notes,Month,Year';
      const rows = scoped.map((r) =>
        [
          r.Transaction_ID,
          r.User_ID,
          r.Transaction_Date,
          r.Description,
          r.Amount.toFixed(2),
          r.Transaction_Type,
          r.Category,
          r.Payment_Method,
          r.Merchant,
          r.Notes || '',
          r.Month,
          r.Year,
        ]
          .map((v) => {
            const s = String(v);
            return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
          })
          .join(',')
      );

      res.setHeader('Content-Type', 'text/csv;charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="finledger_report_${yearParam}.csv"`);
      res.send([header, ...rows].join('\n'));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'CSV export failed.';
      res.status(502).json({ error: msg });
    }
  });

  app.use('/api', router);
  app.use('/.netlify/functions/api', router);

  return app;
}
