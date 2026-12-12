import { useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type { BudgetEvaluationRow } from '../types/finance';
import { downloadTextFile, formatInr } from '../utils/formatters';

interface MonthlyReportData {
  periodLabel: string;
  income: number;
  grossExpenses: number;
  refunds: number;
  netSpending: number;
  netSavings: number;
  categories: Array<{ category: string; net: number }>;
  budgetEvaluations: BudgetEvaluationRow[];
  transactionCount: number;
}

export function ReportsPage({ defaultMonth }: { defaultMonth: number }) {
  const { user } = useAuth();
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [month, setMonth] = useState<number>(defaultMonth);
  const [year] = useState<number>(2026);
  const [report, setReport] = useState<MonthlyReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMonthlyReport(scope === 'month' ? month : null, year)
      .then((data) => {
        if (active) setReport(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scope, month, year]);

  const handleDownloadCsv = async () => {
    const csv = await api.exportReportCsv(scope === 'month' ? month : null, year);
    downloadTextFile(
      `finledger_report_${scope === 'month' ? `M${month}_` : ''}${year}.csv`,
      csv,
      'text/csv;charset=utf-8'
    );
  };

  const handleDownloadPdf = () => {
    if (!report) return;
    const doc = new jsPDF();
    let y = 18;

    doc.setFontSize(16);
    doc.text('FinLedger Financial Summary Report', 14, y);
    y += 7;
    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.text(
      `Account Holder: ${user?.fullName || 'User'} | Period: ${report.periodLabel} | Records: ${report.transactionCount}`,
      14,
      y
    );
    y += 10;

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(12);
    doc.text('1. Income, Expenses & Savings Summary', 14, y);
    y += 7;
    doc.setFontSize(10);
    const summaryLines = [
      `Total Income:       INR ${report.income.toLocaleString('en-IN')}`,
      `Gross Expenses:     INR ${report.grossExpenses.toLocaleString('en-IN')}`,
      `Refunds Deducted:   INR ${report.refunds.toLocaleString('en-IN')}`,
      `Net Spending:       INR ${report.netSpending.toLocaleString('en-IN')}`,
      `Net Savings:        INR ${report.netSavings.toLocaleString('en-IN')}`,
    ];
    for (const line of summaryLines) {
      doc.text(line, 18, y);
      y += 6;
    }

    y += 4;
    doc.setFontSize(12);
    doc.text('2. Highest Spending Categories (Net of Refunds)', 14, y);
    y += 7;
    doc.setFontSize(10);
    for (const c of report.categories.slice(0, 10)) {
      const share =
        report.netSpending > 0
          ? ((c.net / report.netSpending) * 100).toFixed(1)
          : '0.0';
      doc.text(
        `- ${c.category}: INR ${c.net.toLocaleString('en-IN')} (${share}%)`,
        18,
        y
      );
      y += 5.5;
    }

    y += 4;
    if (y > 235) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(12);
    doc.text('3. Budget Utilisation Snapshot', 14, y);
    y += 7;
    doc.setFontSize(9.5);
    for (const b of report.budgetEvaluations.slice(0, 10)) {
      doc.text(
        `- ${b.category}: Net INR ${b.actualNetSpend.toLocaleString('en-IN')} / Limit INR ${b.budgetLimit.toLocaleString('en-IN')} (${b.utilisationPct}% - ${b.status})`,
        18,
        y
      );
      y += 5.5;
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
    }

    doc.save(`finledger_${scope === 'month' ? `month_${month}_` : ''}${year}_report.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Financial Reports (PDF &amp; CSV)
          </h1>
          <p className="text-xs text-slate-500">
            Generate monthly or annual statements with income, expenses, refunds, category breakdown, and budget performance.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as 'month' | 'year')}
            aria-label="Report period scope"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="month">Monthly Report</option>
            <option value="year">Annual Report (2026)</option>
          </select>

          {scope === 'month' && (
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              aria-label="Report month"
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
            >
              {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => (
                <option key={m} value={i + 1}>{m} 2026</option>
              ))}
            </select>
          )}

          <button
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>

          <button
            onClick={handleDownloadPdf}
            disabled={!report}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Download PDF Report
          </button>
        </div>
      </div>

      {loading || !report ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
          Compiling report...
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Total Income</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600">
                {formatInr(report.income)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Gross Expenses</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900">
                {formatInr(report.grossExpenses)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Refunds Deducted</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-600">
                {formatInr(report.refunds)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Net Spending</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-red-600">
                {formatInr(report.netSpending)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Net Savings</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-blue-700">
                {formatInr(report.netSavings)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Category-Wise Spending ({report.periodLabel})
              </h2>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 text-left font-medium">Category</th>
                    <th className="py-2 text-right font-medium">Net Spend</th>
                    <th className="py-2 text-right font-medium">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {report.categories.map((c) => (
                    <tr key={c.category}>
                      <td className="py-2 font-sans font-medium text-slate-900">{c.category}</td>
                      <td className="py-2 text-right text-slate-900">{formatInr(c.net)}</td>
                      <td className="py-2 text-right text-slate-600">
                        {report.netSpending > 0
                          ? ((c.net / report.netSpending) * 100).toFixed(1)
                          : '0.0'}
                        %
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Key Financial Insights ({report.periodLabel})
              </h2>
              <ul className="space-y-2 text-xs text-slate-700 list-disc pl-4">
                <li>
                  <strong>Highest Spending Category:</strong>{' '}
                  {report.categories[0]
                    ? `${report.categories[0].category} (${formatInr(report.categories[0].net)})`
                    : 'No expenses recorded'}
                </li>
                <li>
                  <strong>Savings Rate:</strong>{' '}
                  {report.income > 0
                    ? `${((report.netSavings / report.income) * 100).toFixed(1)}% of income retained`
                    : 'No income recorded in this period'}
                </li>
                <li>
                  <strong>Refund Recovery:</strong> {formatInr(report.refunds)} deducted from gross expenses.
                </li>
                <li>
                  <strong>Exceeded Budgets:</strong>{' '}
                  {report.budgetEvaluations.filter((b) => b.status === 'EXCEEDED').length} category limit(s) breached.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
