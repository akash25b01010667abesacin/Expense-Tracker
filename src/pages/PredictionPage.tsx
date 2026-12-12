import { useEffect, useState } from 'react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import type { PredictionReport } from '../types/finance';
import { formatInr } from '../utils/formatters';

export function PredictionPage({ refreshTrigger }: { refreshTrigger: number }) {
  const [report, setReport] = useState<PredictionReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getMonthlyPredictions()
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load predictions.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-xs text-slate-500">
        Computing walk-forward baseline and Linear Regression forecasts...
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-xs text-red-700">
        {error || 'Unable to compute predictions.'}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          ML Expense Prediction &amp; Forecasting
        </h1>
        <p className="text-xs text-slate-500">
          Walk-forward backtesting comparing a 3-Month Moving Average baseline against OLS Linear Regression on your historical monthly spending.
        </p>
      </div>

      {!report.sufficientData ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-6">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-amber-700 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-semibold text-amber-900">
                Insufficient Historical Data for Forecasting
              </h2>
              <p className="mt-1 text-xs text-amber-800">
                You currently have <strong>{report.monthsAvailable}</strong> month(s) of recorded transactions. At least <strong>{report.minimumMonthsRequired} distinct months</strong> of history are required to train and validate prediction accuracy without fabricating metrics.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Forecast Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">
                ML Predicted Spend ({report.nextMonthLabel})
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-blue-700">
                {formatInr(report.mlNextMonth)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">OLS Linear Regression</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">
                Baseline Forecast ({report.nextMonthLabel})
              </div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatInr(report.baselineNextMonth)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">3-Month Moving Average</div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Estimated Future Savings</div>
              <div
                className={`mt-1.5 text-xl font-bold font-mono tabular-nums ${
                  report.estimatedFutureSavings >= 0 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                {formatInr(report.estimatedFutureSavings)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Based on {formatInr(report.estimatedNextMonthIncome)} avg income
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="text-xs text-slate-500">Walk-Forward Accuracy (ML MAE)</div>
              <div className="mt-1.5 text-xl font-bold font-mono tabular-nums text-slate-900">
                {formatInr(report.metrics?.mlMae ?? 0)}
              </div>
              <div className="mt-1 text-[11px] text-slate-500 font-mono tabular-nums">
                Tested across {report.metrics?.evaluationWindowMonths ?? 0} months · R² {report.metrics?.mlR2 ?? 0}
              </div>
            </div>
          </div>

          {/* Actual vs Predicted Chart */}
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">
                  Actual vs Predicted Monthly Net Spending
                </h2>
                <p className="text-xs text-slate-500">
                  Compares actual monthly net expenses against walk-forward Baseline and Linear Regression predictions.
                </p>
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={report.series}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 10, fill: '#64748B' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748B' }} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v) => formatInr(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="actualNetSpend"
                    name="Actual Net Spend"
                    stroke="#0F172A"
                    strokeWidth={2.4}
                    dot={{ r: 3.5 }}
                    connectNulls={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="baselinePredicted"
                    name="Baseline (3M Avg)"
                    stroke="#D97706"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="mlPredicted"
                    name="Linear Regression (ML)"
                    stroke="#2563EB"
                    strokeWidth={2.2}
                    dot={{ r: 3 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Model Comparison + Category Forecast */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5 space-y-4">
              <h2 className="text-sm font-semibold text-slate-900">
                Historical Backtest Metrics &amp; Patterns
              </h2>

              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 text-left font-medium">Model</th>
                    <th className="py-2 text-right font-medium">MAE</th>
                    <th className="py-2 text-right font-medium">RMSE</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  <tr>
                    <td className="py-2.5 font-sans font-medium text-slate-800">
                      3-Month Moving Average (Baseline)
                    </td>
                    <td className="py-2.5 text-right text-slate-900">
                      {formatInr(report.metrics?.baselineMae ?? 0)}
                    </td>
                    <td className="py-2.5 text-right text-slate-900">
                      {formatInr(report.metrics?.baselineRmse ?? 0)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 font-sans font-medium text-blue-700">
                      OLS Linear Regression (ML)
                    </td>
                    <td className="py-2.5 text-right font-semibold text-blue-700">
                      {formatInr(report.metrics?.mlMae ?? 0)}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-blue-700">
                      {formatInr(report.metrics?.mlRmse ?? 0)}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="space-y-2 border-t border-slate-100 pt-3">
                <div className="text-xs font-semibold text-slate-800">Detected Patterns</div>
                <ul className="space-y-1.5 text-xs text-slate-600 list-disc pl-4">
                  {report.patternInsights.map((insight, i) => (
                    <li key={i}>{insight}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
              <h2 className="mb-3 text-sm font-semibold text-slate-900">
                Predicted Category-Wise Spending ({report.nextMonthLabel})
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 font-medium">Category</th>
                      <th className="py-2 pr-3 font-medium text-right">Hist. Monthly Avg</th>
                      <th className="py-2 pr-3 font-medium text-right">Predicted Next Month</th>
                      <th className="py-2 pr-3 font-medium text-right">Share</th>
                      <th className="py-2 font-medium text-right">Trend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {report.categoryForecasts.map((c) => (
                      <tr key={c.category} className="hover:bg-slate-50">
                        <td className="py-2 pr-3 font-sans font-medium text-slate-900">
                          {c.category}
                        </td>
                        <td className="py-2 pr-3 text-right text-slate-600">
                          {formatInr(c.historicalAvg)}
                        </td>
                        <td className="py-2 pr-3 text-right font-semibold text-slate-900">
                          {formatInr(c.predictedNextMonth)}
                        </td>
                        <td className="py-2 pr-3 text-right text-slate-600">
                          {c.sharePct.toFixed(1)}%
                        </td>
                        <td className="py-2 text-right font-sans">
                          {c.trendDirection === 'up' ? (
                            <span className="inline-flex items-center gap-1 text-red-600 font-medium">
                              <TrendingUp className="h-3.5 w-3.5" />
                              Rising
                            </span>
                          ) : c.trendDirection === 'down' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-medium">
                              <TrendingDown className="h-3.5 w-3.5" />
                              Easing
                            </span>
                          ) : (
                            <span className="text-slate-500">Stable</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
