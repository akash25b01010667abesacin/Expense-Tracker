import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Upload } from 'lucide-react';
import type {
  BudgetEvaluationRow,
  SavingsGoal,
  TransactionRecord,
} from '../types/finance';
import { formatInr } from '../utils/formatters';

type DateRangePreset =
  | 'this_week'
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_year'
  | 'custom';

const DONUT_COLORS = [
  '#1E3A8A',
  '#2563EB',
  '#0F766E',
  '#16A34A',
  '#D97706',
  '#DC2626',
  '#4F46E5',
  '#64748B',
];

export function DashboardOverviewPage({
  transactions,
  evaluations,
  savingsGoals,
  selectedMonth,
  onQuickAdd,
  onNavigate,
  onSeedSample,
}: {
  transactions: TransactionRecord[];
  evaluations: BudgetEvaluationRow[];
  savingsGoals: SavingsGoal[];
  selectedMonth: number;
  onQuickAdd: () => void;
  onNavigate: (page: string) => void;
  onSeedSample: () => Promise<void>;
}) {
  const [datePreset, setDatePreset] = useState<DateRangePreset>('this_month');
  const [customStart, setCustomStart] = useState('2026-01-01');
  const [customEnd, setCustomEnd] = useState('2026-12-31');
  const [seeding, setSeeding] = useState(false);

  // Determine anchor latest date in user's data (or Dec 2026) so presets always stay meaningful
  const anchor = useMemo(() => {
    if (transactions.length === 0) return { year: 2026, month: selectedMonth, latestDate: '2026-12-31' };
    const sorted = [...transactions].sort((a, b) => b.Transaction_Date.localeCompare(a.Transaction_Date));
    return {
      year: sorted[0].Year,
      month: selectedMonth,
      latestDate: sorted[0].Transaction_Date,
    };
  }, [transactions, selectedMonth]);

  const filteredTransactions = useMemo(() => {
    if (transactions.length === 0) return [];
    if (datePreset === 'this_year') {
      return transactions.filter((t) => t.Year === anchor.year);
    }
    if (datePreset === 'this_month') {
      return transactions.filter((t) => t.Year === anchor.year && t.Month === anchor.month);
    }
    if (datePreset === 'last_month') {
      const lm = anchor.month === 1 ? 12 : anchor.month - 1;
      const ly = anchor.month === 1 ? anchor.year - 1 : anchor.year;
      return transactions.filter((t) => t.Year === ly && t.Month === lm);
    }
    if (datePreset === 'last_3_months') {
      const targetMonths = [0, 1, 2].map((offset) => {
        let m = anchor.month - offset;
        let y = anchor.year;
        if (m <= 0) {
          m += 12;
          y -= 1;
        }
        return `${y}-${m}`;
      });
      const set = new Set(targetMonths);
      return transactions.filter((t) => set.has(`${t.Year}-${t.Month}`));
    }
    if (datePreset === 'this_week') {
      const endDt = new Date(anchor.latestDate + 'T00:00:00Z');
      const startDt = new Date(endDt);
      startDt.setUTCDate(startDt.getUTCDate() - 6);
      const startIso = startDt.toISOString().slice(0, 10);
      return transactions.filter(
        (t) => t.Transaction_Date >= startIso && t.Transaction_Date <= anchor.latestDate
      );
    }
    // Custom
    return transactions.filter(
      (t) => t.Transaction_Date >= customStart && t.Transaction_Date <= customEnd
    );
  }, [transactions, datePreset, anchor, customStart, customEnd]);

  // All-time total balance + period KPIs
  const totalBalance = useMemo(() => {
    const inc = transactions
      .filter((t) => t.Transaction_Type === 'Income')
      .reduce((s, t) => s + t.Amount, 0);
    const exp = transactions
      .filter((t) => t.Transaction_Type === 'Expense')
      .reduce((s, t) => s + t.Amount, 0);
    const ref = transactions
      .filter((t) => t.Transaction_Type === 'Refund')
      .reduce((s, t) => s + t.Amount, 0);
    return Number((inc - Math.max(0, exp - ref)).toFixed(2));
  }, [transactions]);

  const periodStats = useMemo(() => {
    const income = filteredTransactions
      .filter((t) => t.Transaction_Type === 'Income')
      .reduce((s, t) => s + t.Amount, 0);
    const grossExp = filteredTransactions
      .filter((t) => t.Transaction_Type === 'Expense')
      .reduce((s, t) => s + t.Amount, 0);
    const refunds = filteredTransactions
      .filter((t) => t.Transaction_Type === 'Refund')
      .reduce((s, t) => s + t.Amount, 0);
    const netExpenses = Math.max(0, grossExp - refunds);
    const netSavings = income - netExpenses;
    return { income, netExpenses, refunds, netSavings };
  }, [filteredTransactions]);

  const monthlyBudgetTotal = useMemo(
    () => evaluations.reduce((s, e) => s + e.budgetLimit, 0),
    [evaluations]
  );

  const budgetMult =
    datePreset === 'this_year' ? 12 : datePreset === 'last_3_months' ? 3 : 1;
  const effectiveBudget = monthlyBudgetTotal * budgetMult;
  const remainingBudget = effectiveBudget - periodStats.netExpenses;

  // Monthly Income vs Expense + Trend series
  const monthlyChartData = useMemo(() => {
    const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return labels.map((lbl, idx) => {
      const m = idx + 1;
      const rows = transactions.filter((t) => t.Year === anchor.year && t.Month === m);
      const inc = rows.filter((r) => r.Transaction_Type === 'Income').reduce((s, r) => s + r.Amount, 0);
      const exp = rows.filter((r) => r.Transaction_Type === 'Expense').reduce((s, r) => s + r.Amount, 0);
      const ref = rows.filter((r) => r.Transaction_Type === 'Refund').reduce((s, r) => s + r.Amount, 0);
      return {
        month: lbl,
        income: Math.round(inc),
        expenses: Math.round(Math.max(0, exp - ref)),
      };
    });
  }, [transactions, anchor.year]);

  // Category Donut
  const categoryData = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of filteredTransactions) {
      if (t.Transaction_Type === 'Income') continue;
      map.set(
        t.Category,
        (map.get(t.Category) ?? 0) + (t.Transaction_Type === 'Refund' ? -t.Amount : t.Amount)
      );
    }
    return [...map.entries()]
      .map(([name, value]) => ({ name, value: Math.max(0, Math.round(value)) }))
      .filter((d) => d.value > 0)
      .sort((a, b) => b.value - a.value);
  }, [filteredTransactions]);

  const recentTxns = useMemo(
    () =>
      [...filteredTransactions]
        .sort((a, b) => b.Transaction_Date.localeCompare(a.Transaction_Date))
        .slice(0, 6),
    [filteredTransactions]
  );

  if (transactions.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center max-w-2xl mx-auto mt-8 shadow-xs">
        <h1 className="text-xl font-bold text-slate-900">Your Personal Ledger Is Ready</h1>
        <p className="mt-2 text-sm text-slate-600">
          Add your first income or expense transaction, scan a receipt, or load the 2026 sample portfolio dataset (592 transactions) to explore analytics and ML forecasting right away.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            onClick={onQuickAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            Record First Transaction
          </button>
          <button
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedSample();
              } finally {
                setSeeding(false);
              }
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Upload className="h-4 w-4" />
            {seeding ? 'Loading Sample Data...' : 'Load Sample 2026 Dataset'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Date Filter Bar */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Financial Dashboard
          </h1>
          <p className="text-xs text-slate-500">
            Live metrics computed from your database records ({filteredTransactions.length} transactions in range).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {[
              { id: 'this_week', label: 'This Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
              { id: 'last_3_months', label: 'Last 3 Months' },
              { id: 'this_year', label: 'This Year' },
              { id: 'custom', label: 'Custom' },
            ].map((p) => (
              <button
                key={p.id}
                onClick={() => setDatePreset(p.id as DateRangePreset)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  datePreset === p.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          {datePreset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 font-mono text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* 6 Required KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Total Balance</div>
          <div className="mt-1.5 text-xl font-bold text-slate-900 font-mono tabular-nums">
            {formatInr(totalBalance)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">All-time net position</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Total Income</div>
          <div className="mt-1.5 text-xl font-bold text-emerald-600 font-mono tabular-nums">
            {formatInr(periodStats.income)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Excluded from expenses</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Total Expenses</div>
          <div className="mt-1.5 text-xl font-bold text-red-600 font-mono tabular-nums">
            {formatInr(periodStats.netExpenses)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Net of {formatInr(periodStats.refunds)} refunds
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Net Savings</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              periodStats.netSavings >= 0 ? 'text-emerald-600' : 'text-red-600'
            }`}
          >
            {formatInr(periodStats.netSavings)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Income minus net spend</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Monthly Budget</div>
          <div className="mt-1.5 text-xl font-bold text-blue-700 font-mono tabular-nums">
            {formatInr(effectiveBudget)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">Configured period cap</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="text-xs font-medium text-slate-500">Remaining Budget</div>
          <div
            className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
              remainingBudget < 0 ? 'text-red-600' : 'text-slate-900'
            }`}
          >
            {formatInr(remainingBudget)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {remainingBudget < 0 ? 'Budget exceeded' : 'Available headroom'}
          </div>
        </div>
      </div>

      {/* Charts Row 1: Income vs Expense + Monthly Trend */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Income vs Expenses ({anchor.year})</h2>
              <p className="text-xs text-slate-500">Monthly comparison with refunds deducted</p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(value) => formatInr(Number(value))}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px', borderColor: '#E2E8F0' }}
                />
                <Bar dataKey="income" name="Income" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Net Expenses" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Monthly Spending Trend</h2>
              <p className="text-xs text-slate-500">Net expenditure trajectory across the year</p>
            </div>
            <button
              onClick={() => onNavigate('prediction')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              View ML Forecast
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyChartData}>
                <defs>
                  <linearGradient id="spendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip
                  formatter={(value) => formatInr(Number(value))}
                  contentStyle={{ fontSize: '12px', borderRadius: '8px', borderColor: '#E2E8F0' }}
                />
                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Net Spending"
                  stroke="#2563EB"
                  strokeWidth={2.2}
                  fill="url(#spendGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Category Donut + Budget Utilisation + Top Categories */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Category-Wise Expenses</h2>
          {categoryData.length === 0 ? (
            <p className="py-12 text-center text-xs text-slate-500">No expenses in selected range.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-4">
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {categoryData.map((entry, idx) => (
                        <Cell key={entry.name} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v) => formatInr(Number(v))} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {categoryData.slice(0, 8).map((c, idx) => (
                  <div key={c.name} className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-xs"
                        style={{ backgroundColor: DONUT_COLORS[idx % DONUT_COLORS.length] }}
                      />
                      <span className="truncate text-slate-700">{c.name}</span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(c.value)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Budget Utilisation (Month {selectedMonth}/2026)
              </h2>
              <p className="text-xs text-slate-500">
                Smart thresholds: 50% normal · 75% warning · 85% alert · 100%+ exceeded
              </p>
            </div>
            <button
              onClick={() => onNavigate('budgets')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              Manage Budgets
            </button>
          </div>
          <div className="space-y-3 max-h-56 overflow-y-auto pr-1">
            {evaluations.slice(0, 6).map((e) => (
              <div key={e.category} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-800">{e.category}</span>
                  <div className="flex items-center gap-2.5 font-mono tabular-nums">
                    <span className="text-slate-600">
                      {formatInr(e.actualNetSpend)} / {formatInr(e.budgetLimit)}
                    </span>
                    <span
                      className={`font-semibold ${
                        e.status === 'EXCEEDED' || e.status === 'LIMIT REACHED'
                          ? 'text-red-600'
                          : e.status === 'ALERT' || e.status === 'WARNING'
                            ? 'text-amber-600'
                            : 'text-emerald-600'
                      }`}
                    >
                      {e.utilisationPct}% ({e.status})
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      e.status === 'EXCEEDED' || e.status === 'LIMIT REACHED'
                        ? 'bg-red-600'
                        : e.status === 'ALERT' || e.status === 'WARNING'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600'
                    }`}
                    style={{ width: `${Math.min(100, e.utilisationPct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Row 3: Recent Transactions + Savings Progress */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Transactions</h2>
            <button
              onClick={() => onNavigate('transactions')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              View All
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Merchant</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Type</th>
                  <th className="py-2 font-medium text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentTxns.map((t) => (
                  <tr key={t.Transaction_ID} className="hover:bg-slate-50">
                    <td className="py-2 pr-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {t.Transaction_Date}
                    </td>
                    <td className="py-2 pr-3 font-medium text-slate-900">{t.Merchant}</td>
                    <td className="py-2 pr-3 text-slate-600">{t.Category}</td>
                    <td className="py-2 pr-3 text-slate-600">{t.Transaction_Type}</td>
                    <td
                      className={`py-2 text-right font-mono tabular-nums font-semibold ${
                        t.Transaction_Type === 'Income' || t.Transaction_Type === 'Refund'
                          ? 'text-emerald-600'
                          : 'text-red-600'
                      }`}
                    >
                      {t.Transaction_Type === 'Expense' ? '-' : '+'}
                      {formatInr(t.Amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Savings Goals Progress</h2>
            <button
              onClick={() => onNavigate('savings')}
              className="text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              Manage Goals
            </button>
          </div>
          {savingsGoals.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No savings goals created yet.</p>
          ) : (
            <div className="space-y-4">
              {savingsGoals.map((g) => {
                const pct = Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100));
                return (
                  <div key={g.id} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{g.title}</span>
                      <span className="font-mono tabular-nums text-slate-600">
                        {formatInr(g.currentAmount)} / {formatInr(g.targetAmount)} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-[11px] text-slate-500">Target date: {g.targetDate}</div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
