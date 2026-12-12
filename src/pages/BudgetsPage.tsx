import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { api } from '../services/api';
import type { BudgetAlertRecord, BudgetEvaluationRow } from '../types/finance';
import { formatInr } from '../utils/formatters';

export function BudgetsPage({
  month,
  year,
  evaluations,
  notifications,
  onRefreshBudgets,
  onToast,
}: {
  month: number;
  year: number;
  evaluations: BudgetEvaluationRow[];
  notifications: BudgetAlertRecord[];
  onRefreshBudgets: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [editingDrafts, setEditingDrafts] = useState<Record<string, string>>({});
  const [savingCat, setSavingCat] = useState<string | null>(null);

  const totalBudget = evaluations.reduce((s, e) => s + e.budgetLimit, 0);
  const totalNetSpend = evaluations.reduce((s, e) => s + e.actualNetSpend, 0);
  const totalBreach = evaluations.reduce((s, e) => s + e.breachAmount, 0);

  const handleSaveLimit = async (category: string, currentLimit: number) => {
    const raw = editingDrafts[category] ?? String(currentLimit);
    const num = Number(raw);
    if (!Number.isFinite(num) || num < 0) {
      onToast('Budget limit must be 0 or greater.');
      return;
    }
    setSavingCat(category);
    try {
      const res = await api.upsertBudget({
        category,
        monthlyLimit: num,
        month,
        year,
      });
      await onRefreshBudgets();
      onToast(
        `Saved ${category} budget (₹${num.toLocaleString('en-IN')}). New alerts: ${res.newlyInsertedCount}, Duplicates prevented: ${res.skippedDuplicateCount}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update budget.');
    } finally {
      setSavingCat(null);
    }
  };

  const chartData = evaluations.slice(0, 8).map((e) => ({
    category: e.category,
    Budget: Math.round(e.budgetLimit),
    Actual: Math.round(e.actualNetSpend),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Smart Budgets &amp; Threshold Alerts ({String(month).padStart(2, '0')}/{year})
          </h1>
          <p className="text-xs text-slate-500">
            50% Normal · 75% Warning · 85% Alert · 100% Limit Reached · &gt;100% Budget Exceeded (duplicate-safe).
          </p>
        </div>

        <button
          onClick={onRefreshBudgets}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Validate All Budgets
        </button>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Allocated Monthly Budget</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {formatInr(totalBudget)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Actual Net Spending</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-blue-700">
            {formatInr(totalNetSpend)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Remaining Headroom</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-600">
            {formatInr(Math.max(0, totalBudget - totalNetSpend))}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Total Breach Amount</div>
          <div className={`mt-1 text-xl font-bold font-mono tabular-nums ${totalBreach > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
            {formatInr(totalBreach)}
          </div>
        </div>
      </div>

      {/* Budget vs Actual Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">
          Budget vs Actual Net Spending
        </h2>
        <div className="h-64 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
              <Tooltip formatter={(v) => formatInr(Number(v))} />
              <Bar dataKey="Budget" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              <Bar dataKey="Actual" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Category Budget Table */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="py-2.5 px-4 font-medium">Category</th>
                <th className="py-2.5 px-3 font-medium">Monthly Limit (₹)</th>
                <th className="py-2.5 px-3 font-medium text-right">Net Spend</th>
                <th className="py-2.5 px-3 font-medium text-right">Refunds</th>
                <th className="py-2.5 px-3 font-medium text-right">Breach</th>
                <th className="py-2.5 px-3 font-medium w-44">Utilisation</th>
                <th className="py-2.5 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluations.map((row) => {
                const draftVal = editingDrafts[row.category] ?? String(row.budgetLimit);
                const isDirty = Number(draftVal) !== row.budgetLimit;
                return (
                  <tr key={row.category} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{row.category}</td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={draftVal}
                          onChange={(e) =>
                            setEditingDrafts((prev) => ({
                              ...prev,
                              [row.category]: e.target.value,
                            }))
                          }
                          aria-label={`Limit for ${row.category}`}
                          className="w-24 rounded border border-slate-200 px-2 py-1 font-mono text-xs tabular-nums"
                        />
                        {isDirty && (
                          <button
                            onClick={() => handleSaveLimit(row.category, row.budgetLimit)}
                            disabled={savingCat === row.category}
                            className="rounded bg-blue-700 px-2 py-1 text-[11px] font-medium text-white hover:bg-blue-800 cursor-pointer"
                          >
                            {savingCat === row.category ? '...' : 'Save'}
                          </button>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(row.actualNetSpend)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600">
                      {row.refundsDeducted > 0 ? `-${formatInr(row.refundsDeducted)}` : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-red-600">
                      {row.breachAmount > 0 ? formatInr(row.breachAmount) : '—'}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full ${
                              row.status === 'EXCEEDED' || row.status === 'LIMIT REACHED'
                                ? 'bg-red-600'
                                : row.status === 'ALERT' || row.status === 'WARNING'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600'
                            }`}
                            style={{ width: `${Math.min(100, row.utilisationPct)}%` }}
                          />
                        </div>
                        <span className="w-12 text-right font-mono tabular-nums text-slate-700">
                          {row.utilisationPct.toFixed(1)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold whitespace-nowrap">
                      <span
                        className={
                          row.status === 'EXCEEDED' || row.status === 'LIMIT REACHED'
                            ? 'text-red-600'
                            : row.status === 'ALERT' || row.status === 'WARNING'
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                        }
                      >
                        {row.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deduplicated Smart Notifications Log */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-slate-700" />
            <h2 className="text-sm font-semibold text-slate-900">
              Deduplicated Budget Alerts &amp; Notifications ({notifications.length})
            </h2>
          </div>
          {notifications.some((n) => !n.isRead) && (
            <button
              onClick={async () => {
                await api.markAllNotificationsRead();
                await onRefreshBudgets();
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:text-blue-800 cursor-pointer"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark all read
            </button>
          )}
        </div>
        {notifications.length === 0 ? (
          <p className="text-xs text-slate-500">No threshold alerts triggered for your budgets yet.</p>
        ) : (
          <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
            {notifications.map((n) => (
              <div
                key={n.alertId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900">
                    {n.category} · {String(n.month).padStart(2, '0')}/{n.year} · Threshold {n.thresholdPct}%
                  </div>
                  <div className="text-slate-600">{n.alertMessage}</div>
                </div>
                <span
                  className={`font-mono font-semibold shrink-0 ${
                    n.alertStatus === 'EXCEEDED' || n.alertStatus === 'LIMIT REACHED'
                      ? 'text-red-600'
                      : 'text-amber-600'
                  }`}
                >
                  {n.alertStatus}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
