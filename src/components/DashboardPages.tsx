import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Download,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
} from 'lucide-react';
import {
  BudgetAlertRecord,
  BudgetEvaluationRow,
  CleanedTransaction,
  ExpenseCategory,
  MonthlyBudgetRule,
  PaymentMethod,
  RawTransactionRow,
  TransactionType,
} from '../types/finance';
import { computeKpisForSelection } from '../data/plsqlEngine';
import { downloadTextFile, formatInr } from '../utils/formatters';
import { CategoryDonutChart, MonthlyPoint, MonthlyTrendChart } from './Charts';

const ALL_CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Groceries',
  'Shopping',
  'Transportation',
  'Rent',
  'Electricity',
  'Healthcare',
  'Education',
  'Entertainment',
  'Travel',
  'Others',
  'Uncategorised',
];

const ALL_PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Cash',
  'Wallet',
];

function StatusText({ status }: { status: import('../types/finance').BudgetStatus }) {
  if (status === 'EXCEEDED' || status === 'LIMIT REACHED') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-red-700">
        <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  if (status === 'WARNING' || status === 'ALERT') {
    return (
      <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-amber-700">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-700">
      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
      {status}
    </span>
  );
}

/* ============================================================================
   PAGE 1: FINANCIAL OVERVIEW
   ============================================================================ */
export function FinancialOverviewPage({
  transactions,
  budgets,
  selectedMonth,
  evaluations,
  alerts,
  onNavigateTab,
}: {
  transactions: CleanedTransaction[];
  budgets: MonthlyBudgetRule[];
  selectedMonth: number | 'ALL';
  evaluations: BudgetEvaluationRow[];
  alerts: BudgetAlertRecord[];
  onNavigateTab: (tab: string) => void;
}) {
  const kpis = useMemo(
    () => computeKpisForSelection(transactions, budgets, selectedMonth, 2026),
    [transactions, budgets, selectedMonth]
  );

  const monthlySeries: MonthlyPoint[] = useMemo(() => {
    const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return labels.map((lbl, idx) => {
      const m = idx + 1;
      const rows = transactions.filter((t) => t.Year === 2026 && t.Month === m);
      const expenses = rows.filter((r) => r.Transaction_Type === 'Expense').reduce((s, r) => s + r.Amount, 0);
      const refunds = rows.filter((r) => r.Transaction_Type === 'Refund').reduce((s, r) => s + r.Amount, 0);
      const income = rows.filter((r) => r.Transaction_Type === 'Income').reduce((s, r) => s + r.Amount, 0);
      return {
        month: m,
        label: `${lbl} 2026`,
        expenses,
        refunds,
        netSpend: Math.max(0, expenses - refunds),
        income,
      };
    });
  }, [transactions]);

  const monthlyBudgetBaseline = useMemo(
    () => budgets.reduce((s, b) => s + b.monthlyLimit, 0),
    [budgets]
  );

  const categoryTop6 = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      if (t.Year !== 2026) continue;
      if (selectedMonth !== 'ALL' && t.Month !== selectedMonth) continue;
      if (t.Transaction_Type === 'Income') continue;
      const delta = t.Transaction_Type === 'Refund' ? -t.Amount : t.Amount;
      map.set(t.Category, (map.get(t.Category) ?? 0) + delta);
    }
    return [...map.entries()]
      .map(([category, amount]) => ({ category, amount: Math.max(0, Number(amount.toFixed(2))) }))
      .filter((x) => x.amount > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [transactions, selectedMonth]);

  const savingsRate =
    kpis.totalIncome > 0
      ? (((kpis.totalIncome - kpis.netSpending) / kpis.totalIncome) * 100).toFixed(1)
      : '0.0';

  const exceededItems = evaluations.filter((e) => e.status === 'EXCEEDED');

  return (
    <div className="space-y-6">
      {/* Header summary strip */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Financial Overview
          </h1>
          <p className="text-sm text-slate-600">
            Net spending deducts refunds from gross expenses and excludes income credits.
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-500 font-mono tabular-nums">
          <span>{kpis.transactionCount} verified transactions</span>
          <span aria-hidden="true">·</span>
          <span>Savings Rate {savingsRate}%</span>
        </div>
      </div>

      {/* 6 Required KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatInr(kpis.totalExpenses)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Gross debits before refunds</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Income</div>
          <div className="mt-1.5 text-xl font-bold text-sky-700 font-mono tabular-nums">
            {formatInr(kpis.totalIncome)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Salary &amp; freelance credits</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Refunds</div>
          <div className="mt-1.5 text-xl font-bold text-emerald-700 font-mono tabular-nums">
            {formatInr(kpis.totalRefunds)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Credited back to spend</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Net Spending</div>
          <div className="mt-1.5 text-xl font-bold text-teal-700 font-mono tabular-nums">
            {formatInr(kpis.netSpending)}
          </div>
          <div className="mt-1 text-xs text-slate-500">Expenses minus refunds</div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Remaining Budget</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              kpis.remainingBudget < 0 ? 'text-red-700' : 'text-slate-900'
            }`}
          >
            {formatInr(kpis.remainingBudget)}
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            of {formatInr(kpis.effectiveBudget)} allocated
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Budget Utilisation</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              kpis.utilisationPct > 100
                ? 'text-red-700'
                : kpis.utilisationPct >= 85
                  ? 'text-amber-700'
                  : 'text-emerald-700'
            }`}
          >
            {kpis.utilisationPct.toFixed(1)}%
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full ${
                kpis.utilisationPct > 100
                  ? 'bg-red-600'
                  : kpis.utilisationPct >= 85
                    ? 'bg-amber-500'
                    : 'bg-teal-600'
              }`}
              style={{ width: `${Math.min(100, kpis.utilisationPct)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Analytics Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Monthly Net Spending Trend (2026)
              </h2>
              <p className="text-xs text-slate-500">
                Tracks monthly net expenditure against total monthly budget baseline
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('expense-analysis')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Analysis
            </button>
          </div>
          <MonthlyTrendChart data={monthlySeries} monthlyBudgetLine={monthlyBudgetBaseline} />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Category Net Spend Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                {selectedMonth === 'ALL' ? 'Full Year 2026' : `Month ${selectedMonth} / 2026`}
              </p>
            </div>
            <button
              onClick={() => onNavigateTab('budget-monitoring')}
              className="text-xs font-medium text-teal-700 hover:text-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Check Budgets
            </button>
          </div>
          <CategoryDonutChart items={categoryTop6} />
        </div>
      </div>

      {/* Active Budget Breach Snapshot */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Active PL/SQL Budget Alerts ({exceededItems.length} Breaches in Evaluated Month)
            </h2>
            <p className="text-xs text-slate-500">
              Real-time alerts populated by SP_VALIDATE_MONTHLY_BUDGETS and TRG_TXN_BUDGET_CHECK
            </p>
          </div>
          <button
            onClick={() => onNavigateTab('plsql-engine')}
            className="rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Inspect PL/SQL Engine
          </button>
        </div>

        {alerts.length === 0 ? (
          <p className="text-sm text-slate-500">No budget breaches recorded for the evaluated period.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">Category</th>
                  <th className="py-2 pr-4 font-medium">Period</th>
                  <th className="py-2 pr-4 font-medium text-right">Budget Limit</th>
                  <th className="py-2 pr-4 font-medium text-right">Actual Net</th>
                  <th className="py-2 pr-4 font-medium text-right">Breach</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                  <th className="py-2 font-medium">Alert Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {alerts.slice(0, 5).map((a) => (
                  <tr key={a.alertId} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{a.category}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-600">
                      {String(a.month).padStart(2, '0')}/{a.year}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700">
                      {formatInr(a.budgetLimit)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(a.actualNetSpend)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-red-700 font-semibold">
                      {a.breachAmount > 0 ? formatInr(a.breachAmount) : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <StatusText status={a.alertStatus} />
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-md truncate">{a.alertMessage}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   PAGE 2: EXPENSE ANALYSIS
   ============================================================================ */
export function ExpenseAnalysisPage({
  transactions,
  selectedMonth,
}: {
  transactions: CleanedTransaction[];
  selectedMonth: number | 'ALL';
}) {
  const filtered = useMemo(
    () =>
      transactions.filter(
        (t) => t.Year === 2026 && (selectedMonth === 'ALL' || t.Month === selectedMonth)
      ),
    [transactions, selectedMonth]
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { gross: number; refunds: number; count: number }>();
    for (const t of filtered) {
      if (t.Transaction_Type === 'Income') continue;
      const entry = map.get(t.Category) ?? { gross: 0, refunds: 0, count: 0 };
      if (t.Transaction_Type === 'Expense') {
        entry.gross += t.Amount;
        entry.count += 1;
      } else if (t.Transaction_Type === 'Refund') {
        entry.refunds += t.Amount;
      }
      map.set(t.Category, entry);
    }
    return [...map.entries()]
      .map(([category, v]) => ({
        category,
        gross: Number(v.gross.toFixed(2)),
        refunds: Number(v.refunds.toFixed(2)),
        net: Math.max(0, Number((v.gross - v.refunds).toFixed(2))),
        count: v.count,
      }))
      .sort((a, b) => b.net - a.net);
  }, [filtered]);

  const paymentBreakdown = useMemo(() => {
    const map = new Map<string, { volume: number; count: number }>();
    for (const t of filtered) {
      if (t.Transaction_Type !== 'Expense') continue;
      const entry = map.get(t.Payment_Method) ?? { volume: 0, count: 0 };
      entry.volume += t.Amount;
      entry.count += 1;
      map.set(t.Payment_Method, entry);
    }
    const list = [...map.entries()]
      .map(([method, v]) => ({
        method,
        volume: Number(v.volume.toFixed(2)),
        count: v.count,
        avg: v.count > 0 ? v.volume / v.count : 0,
      }))
      .sort((a, b) => b.volume - a.volume);
    const maxVol = Math.max(...list.map((x) => x.volume), 1);
    return { list, maxVol };
  }, [filtered]);

  const top10Expenses = useMemo(
    () =>
      filtered
        .filter((t) => t.Transaction_Type === 'Expense')
        .sort((a, b) => b.Amount - a.Amount)
        .slice(0, 10),
    [filtered]
  );

  const monthlySeries: MonthlyPoint[] = useMemo(() => {
    const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return labels.map((lbl, idx) => {
      const m = idx + 1;
      const rows = transactions.filter((t) => t.Year === 2026 && t.Month === m);
      const expenses = rows.filter((r) => r.Transaction_Type === 'Expense').reduce((s, r) => s + r.Amount, 0);
      const refunds = rows.filter((r) => r.Transaction_Type === 'Refund').reduce((s, r) => s + r.Amount, 0);
      const income = rows.filter((r) => r.Transaction_Type === 'Income').reduce((s, r) => s + r.Amount, 0);
      return {
        month: m,
        label: `${lbl} 2026`,
        expenses,
        refunds,
        netSpend: Math.max(0, expenses - refunds),
        income,
      };
    });
  }, [transactions]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">Expense Analysis</h1>
        <p className="text-sm text-slate-600">
          Category distribution, monthly expenditure trend, payment channel split, and top 10 expenses.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Category-Wise Net Expense Share
          </h2>
          <CategoryDonutChart
            items={categoryBreakdown.map((c) => ({ category: c.category, amount: c.net }))}
          />
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-4 text-sm font-semibold text-slate-900">
            Payment Method Volume Analysis
          </h2>
          <div className="space-y-3.5">
            {paymentBreakdown.list.map((pm) => (
              <div key={pm.method} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{pm.method}</span>
                  <div className="flex items-center gap-3 font-mono tabular-nums text-slate-600">
                    <span>{pm.count} txns</span>
                    <span>Avg {formatInr(pm.avg)}</span>
                    <span className="font-semibold text-slate-900 w-24 text-right">
                      {formatInr(pm.volume)}
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-sky-600"
                    style={{ width: `${(pm.volume / paymentBreakdown.maxVol) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">
          Monthly Expense Trend Line (Jan–Dec 2026)
        </h2>
        <MonthlyTrendChart data={monthlySeries} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Category-wise Spending Comparison */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Category-Wise Spending Comparison
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium text-right">Txns</th>
                  <th className="py-2 pr-3 font-medium text-right">Gross</th>
                  <th className="py-2 pr-3 font-medium text-right">Refunds</th>
                  <th className="py-2 font-medium text-right">Net Spend</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {categoryBreakdown.map((row) => (
                  <tr key={row.category} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                      {row.category}
                    </td>
                    <td className="py-2 pr-3 text-right text-slate-600">{row.count}</td>
                    <td className="py-2 pr-3 text-right text-slate-700">{formatInr(row.gross)}</td>
                    <td className="py-2 pr-3 text-right text-emerald-700">
                      {row.refunds > 0 ? `-${formatInr(row.refunds)}` : '—'}
                    </td>
                    <td className="py-2 text-right font-semibold text-slate-900">
                      {formatInr(row.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Top 10 Expense Transactions */}
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-6">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Top 10 Expense Transactions
          </h2>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Merchant</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Method</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {top10Expenses.map((t) => (
                  <tr key={t.Transaction_ID} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {t.Transaction_Date}
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-900">{t.Merchant}</td>
                    <td className="py-2 pr-3 text-slate-600">{t.Category}</td>
                    <td className="py-2 pr-3 text-slate-600">{t.Payment_Method}</td>
                    <td className="py-2 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(t.Amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   PAGE 3: BUDGET MONITORING
   ============================================================================ */
export function BudgetMonitoringPage({
  budgets,
  evaluations,
  alerts,
  evaluatedMonth,
  onUpdateBudget,
  onRunValidation,
  lastRunLog,
}: {
  budgets: MonthlyBudgetRule[];
  evaluations: BudgetEvaluationRow[];
  alerts: BudgetAlertRecord[];
  evaluatedMonth: number;
  onUpdateBudget: (category: MonthlyBudgetRule['category'], newLimit: number) => void;
  onRunValidation: () => void;
  lastRunLog: string[];
}) {
  const totalBudget = evaluations.reduce((s, e) => s + e.budgetLimit, 0);
  const totalNet = evaluations.reduce((s, e) => s + e.actualNetSpend, 0);
  const totalBreach = evaluations.reduce((s, e) => s + e.breachAmount, 0);
  const totalRemaining = Math.max(0, totalBudget - totalNet);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Budget Monitoring (Month {evaluatedMonth} / 2026)
          </h1>
          <p className="text-sm text-slate-600">
            Live comparison of allocated monthly budgets vs actual net spending with PL/SQL breach alerts.
          </p>
        </div>
        <button
          onClick={onRunValidation}
          className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Run PL/SQL Budget Check
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Allocated Monthly Budget</div>
          <div className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatInr(totalBudget)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Actual Net Spending</div>
          <div className="mt-1 text-xl font-bold text-teal-700 font-mono tabular-nums">
            {formatInr(totalNet)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Remaining Budget</div>
          <div className="mt-1 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatInr(totalRemaining)}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total Budget Breach</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${totalBreach > 0 ? 'text-red-700' : 'text-emerald-700'}`}>
            {formatInr(totalBreach)}
          </div>
        </div>
      </div>

      {/* Budget vs Actual Table + Inline Budget Adjuster */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Budget vs Actual Spending by Category
            </h2>
            <p className="text-xs text-slate-500">
              Adjust any category limit below to test real-time PL/SQL threshold evaluation.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Category</th>
                <th className="py-2.5 pr-4 font-medium">Monthly Limit (₹)</th>
                <th className="py-2.5 pr-4 font-medium text-right">Gross Exp.</th>
                <th className="py-2.5 pr-4 font-medium text-right">Refunds</th>
                <th className="py-2.5 pr-4 font-medium text-right">Actual Net</th>
                <th className="py-2.5 pr-4 font-medium text-right">Remaining</th>
                <th className="py-2.5 pr-4 font-medium text-right">Breach</th>
                <th className="py-2.5 pr-4 font-medium w-44">Utilisation</th>
                <th className="py-2.5 font-medium">Budget Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluations.map((row) => {
                const matchingRule = budgets.find((b) => b.category === row.category);
                return (
                  <tr key={row.category} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-medium text-slate-900">{row.category}</td>
                    <td className="py-2.5 pr-4">
                      <input
                        type="number"
                        min={0}
                        step={500}
                        value={matchingRule?.monthlyLimit ?? row.budgetLimit}
                        onChange={(e) => {
                          const val = Math.max(0, Number(e.target.value) || 0);
                          onUpdateBudget(row.category as MonthlyBudgetRule['category'], val);
                        }}
                        aria-label={`Monthly budget for ${row.category}`}
                        className="w-24 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs tabular-nums text-slate-900 focus:border-teal-600 focus:outline-none"
                      />
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700">
                      {formatInr(row.grossExpenses)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-emerald-700">
                      {row.refundsDeducted > 0 ? `-${formatInr(row.refundsDeducted)}` : '—'}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(row.actualNetSpend)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700">
                      {formatInr(row.remainingBudget)}
                    </td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-red-700">
                      {row.breachAmount > 0 ? formatInr(row.breachAmount) : '—'}
                    </td>
                    <td className="py-2.5 pr-4">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              row.status === 'EXCEEDED'
                                ? 'bg-red-600'
                                : row.status === 'WARNING'
                                  ? 'bg-amber-500'
                                  : 'bg-teal-600'
                            }`}
                            style={{ width: `${Math.min(100, row.utilisationPct)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono tabular-nums text-slate-700">
                          {row.utilisationPct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5">
                      <StatusText status={row.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* PL/SQL Execution Output & Deduplicated Alerts Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">
            Overspending Alerts Log (`BUDGET_ALERTS` Table)
          </h2>
          {alerts.length === 0 ? (
            <p className="text-xs text-slate-500">No alerts triggered.</p>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {alerts.map((a) => (
                <div
                  key={a.alertId}
                  className="rounded-md border border-slate-200 bg-slate-50/70 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-500">#{a.alertId}</span>
                      <span className="font-semibold text-slate-900">{a.category}</span>
                      <span className="text-slate-500">
                        · {String(a.month).padStart(2, '0')}/{a.year}
                      </span>
                    </div>
                    <StatusText status={a.alertStatus} />
                  </div>
                  <p className="mt-1 text-slate-700">{a.alertMessage}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-900 p-5 text-slate-100 lg:col-span-5">
          <h2 className="mb-2 text-sm font-semibold text-white">
            PL/SQL Procedure Execution Log
          </h2>
          <p className="mb-3 text-xs text-slate-400">
            Re-running validation skips duplicate alerts already present in BUDGET_ALERTS.
          </p>
          <pre className="max-h-64 overflow-auto font-mono text-[11px] leading-relaxed text-emerald-300 whitespace-pre-wrap">
            {lastRunLog.join('\n')}
          </pre>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   PAGE 4: TRANSACTION DETAILS + ADD TRANSACTION SIMULATOR
   ============================================================================ */
export function TransactionDetailsPage({
  transactions,
  cleanedCsv,
  onAddRawTransaction,
}: {
  transactions: CleanedTransaction[];
  cleanedCsv: string;
  onAddRawTransaction: (raw: Omit<RawTransactionRow, 'rowNumber'>) => void;
}) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [methodFilter, setMethodFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [sortDesc, setSortDesc] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);

  // Add transaction state
  const [newDate, setNewDate] = useState('2026-12-30');
  const [newMerchant, setNewMerchant] = useState('Swiggy');
  const [newDesc, setNewDesc] = useState('Swiggy Late Dinner Order');
  const [newAmount, setNewAmount] = useState('450');
  const [newType, setNewType] = useState<TransactionType>('Expense');
  const [newCategory, setNewCategory] = useState<string>('');
  const [newMethod, setNewMethod] = useState<PaymentMethod>('UPI');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions
      .filter((t) => {
        if (catFilter !== 'ALL' && t.Category !== catFilter) return false;
        if (methodFilter !== 'ALL' && t.Payment_Method !== methodFilter) return false;
        if (typeFilter !== 'ALL' && t.Transaction_Type !== typeFilter) return false;
        if (monthFilter !== 'ALL' && String(t.Month) !== monthFilter) return false;
        if (
          q &&
          !t.Description.toLowerCase().includes(q) &&
          !t.Merchant.toLowerCase().includes(q) &&
          !t.Transaction_ID.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) =>
        sortDesc
          ? b.Transaction_Date.localeCompare(a.Transaction_Date)
          : a.Transaction_Date.localeCompare(b.Transaction_Date)
      );
  }, [transactions, search, catFilter, methodFilter, typeFilter, monthFilter, sortDesc]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const id = `TXN-${Math.floor(9000 + Math.random() * 999)}`;
    onAddRawTransaction({
      Transaction_ID: id,
      Transaction_Date: newDate,
      Description: newDesc,
      Amount: newAmount,
      Transaction_Type: newType,
      Category: newCategory,
      Payment_Method: newMethod,
      Merchant: newMerchant,
      Month: '',
      Year: '',
    });
    setShowAddForm(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Transaction Details
          </h1>
          <p className="text-sm text-slate-600">
            Full cleaned ledger ({filtered.length} matching records) with Power BI-style slicers.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Record Transaction
          </button>
          <button
            onClick={() => downloadTextFile('cleaned_expenses.csv', cleanedCsv, 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Download CSV
          </button>
        </div>
      </div>

      {/* Add Transaction Drawer */}
      {showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Record Raw Transaction (Live Python ETL + PL/SQL Trigger Test)
              </h2>
              <p className="text-xs text-slate-500">
                Leave Category blank to test keyword-based auto-categorisation, or enter an invalid date/amount to verify quarantine rules.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Date (YYYY-MM-DD or DD/MM/YYYY)</span>
              <input
                type="text"
                value={newDate}
                onChange={(e) => setNewDate(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Merchant</span>
              <input
                type="text"
                value={newMerchant}
                onChange={(e) => setNewMerchant(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Description</span>
              <input
                type="text"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Amount (₹)</span>
              <input
                type="text"
                value={newAmount}
                onChange={(e) => setNewAmount(e.target.value)}
                required
                className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 font-mono text-xs text-slate-900"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Transaction Type</span>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as TransactionType)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="Expense">Expense</option>
                <option value="Refund">Refund</option>
                <option value="Income">Income</option>
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Category (Optional — auto-classified if empty)</span>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                <option value="">Auto-detect via Python keywords</option>
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Payment Method</span>
              <select
                value={newMethod}
                onChange={(e) => setNewMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              >
                {ALL_PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="submit"
                className="w-full rounded-md bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800 cursor-pointer"
              >
                Ingest &amp; Run Pipeline
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Slicers Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, merchant, or description..."
            className="w-full rounded-md border border-slate-200 pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
          />
        </div>

        <select
          value={monthFilter}
          onChange={(e) => setMonthFilter(e.target.value)}
          aria-label="Filter by month"
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Months</option>
          {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => (
            <option key={m} value={String(i + 1)}>{m} 2026</option>
          ))}
        </select>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Categories</option>
          {ALL_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          aria-label="Filter by payment method"
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Payment Methods</option>
          {ALL_PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by transaction type"
          className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Types</option>
          <option value="Expense">Expense</option>
          <option value="Refund">Refund</option>
          <option value="Income">Income</option>
        </select>
      </div>

      {/* Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="max-h-[540px] overflow-auto">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-medium">ID</th>
                <th className="py-2.5 px-3 font-medium">
                  <button
                    onClick={() => setSortDesc((v) => !v)}
                    className="inline-flex items-center gap-1 hover:text-slate-900 cursor-pointer"
                  >
                    Date
                    <ArrowDownUp className="h-3 w-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 font-medium">Merchant &amp; Description</th>
                <th className="py-2.5 px-3 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Payment</th>
                <th className="py-2.5 px-3 font-medium">Type</th>
                <th className="py-2.5 px-4 font-medium text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.slice(0, 120).map((t) => (
                <tr key={t.Transaction_ID} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {t.Transaction_ID}
                  </td>
                  <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {t.Transaction_Date}
                  </td>
                  <td className="py-2 px-3">
                    <div className="font-medium text-slate-900">{t.Merchant}</div>
                    <div className="text-[11px] text-slate-500">{t.Description}</div>
                  </td>
                  <td className="py-2 px-3 text-slate-700 whitespace-nowrap">
                    {t.Category}
                    {t.wasAutoCategorised && (
                      <span className="ml-1.5 text-[10px] text-teal-700 font-medium">
                        (Auto)
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{t.Payment_Method}</td>
                  <td className="py-2 px-3 whitespace-nowrap">
                    <span
                      className={`font-medium ${
                        t.Transaction_Type === 'Refund'
                          ? 'text-emerald-700'
                          : t.Transaction_Type === 'Income'
                            ? 'text-sky-700'
                            : 'text-slate-700'
                      }`}
                    >
                      {t.Transaction_Type}
                    </span>
                  </td>
                  <td
                    className={`py-2 px-4 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                      t.Transaction_Type === 'Refund'
                        ? 'text-emerald-700'
                        : t.Transaction_Type === 'Income'
                          ? 'text-sky-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {t.Transaction_Type === 'Refund' ? '-' : t.Transaction_Type === 'Income' ? '+' : ''}
                    {formatInr(t.Amount, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length > 120 && (
          <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
            Showing first 120 of {filtered.length} matching records. Use filters or Download CSV for full export.
          </div>
        )}
      </div>
    </div>
  );
}
