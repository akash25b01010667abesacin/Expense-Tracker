import { useState } from 'react';
import { CheckCircle2, Download, Play, XCircle } from 'lucide-react';
import {
  CleaningPipelineResult,
  MonthlyBudgetRule,
  TestCaseResult,
} from '../types/finance';
import { CATEGORY_KEYWORDS, classifyExpenseKeyword } from '../data/cleaningPipeline';
import { ER_DIAGRAM_SVG } from '../data/erDiagramSvg';
import { downloadTextFile, formatInr } from '../utils/formatters';
import { buildPlsqlProceduresSql, buildPlsqlTriggersSql } from '../data/sqlDeliverables';

/* ============================================================================
   05. PYTHON CLEANING & ETL LAB
   ============================================================================ */
export function PythonEtlView({
  pipeline,
  pythonScript,
}: {
  pipeline: CleaningPipelineResult;
  pythonScript: string;
}) {
  const [subTab, setSubTab] = useState<'audit' | 'quarantine' | 'classifier' | 'code'>('audit');
  const [testDesc, setTestDesc] = useState('Swiggy Instamart Late Snack');
  const [testMerchant, setTestMerchant] = useState('Swiggy');

  const summary = pipeline.qualitySummary;
  const predictedCat = classifyExpenseKeyword(testDesc, testMerchant);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Python Data Cleaning &amp; Keyword Categorisation
          </h1>
          <p className="text-sm text-slate-600">
            Inspects {summary.totalRawRows} raw rows, removes duplicates &amp; invalid records, normalizes dates, and exports {summary.totalCleanedRows} verified records.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadTextFile('raw_expenses.csv', pipeline.rawCsv, 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            raw_expenses.csv
          </button>
          <button
            onClick={() => downloadTextFile('cleaned_expenses.csv', pipeline.cleanedCsv, 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            cleaned_expenses.csv
          </button>
        </div>
      </div>

      {/* Audit Metrics Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Raw Input Rows</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {summary.totalRawRows}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Cleaned Output Rows</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-teal-700">
            {summary.totalCleanedRows}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Duplicates Removed</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-amber-700">
            {summary.duplicatesRemoved}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Invalid Amounts / Dates</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
            {summary.invalidAmountsDropped + summary.invalidDatesDropped}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Auto-Categorised</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-sky-700">
            {summary.missingCategoriesFixed}
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {[
          { id: 'audit', label: 'Data Quality Breakdown' },
          { id: 'quarantine', label: `Quarantined Rows (${pipeline.quarantinedRows.length})` },
          { id: 'classifier', label: 'Keyword Classifier Tester' },
          { id: 'code', label: 'expense_cleaning.py' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSubTab(t.id as typeof subTab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subTab === t.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {subTab === 'audit' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Transformation &amp; Anomaly Resolution Counts
            </h2>
            <table className="w-full text-xs">
              <tbody className="divide-y divide-slate-100">
                {[
                  ['Duplicates dropped (ID or composite key)', summary.duplicatesRemoved],
                  ['Invalid amounts dropped (<= 0, NULL, NaN, text)', summary.invalidAmountsDropped],
                  ['Invalid calendar dates dropped (e.g. 2026-02-30)', summary.invalidDatesDropped],
                  ['Mixed date formats normalized to YYYY-MM-DD', summary.dateFormatsNormalized],
                  ['Currency formatted strings cleaned (₹ / commas)', summary.currencyStringsCleaned],
                  ['Missing categories auto-classified by keywords', summary.missingCategoriesFixed],
                  ['Ambiguous merchants kept as Uncategorised', summary.uncategorisedRetained],
                  ['Month-end boundary records verified', summary.monthEndTransactionsVerified],
                ].map(([label, val]) => (
                  <tr key={String(label)}>
                    <td className="py-2.5 text-slate-700">{label}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {val}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">
              Cleaned Record Type Distribution
            </h2>
            <div className="space-y-4">
              {[
                { label: 'Expense Transactions', count: summary.expenseRowsProcessed, color: 'bg-slate-800' },
                { label: 'Refund Transactions (deducted from Net Spend)', count: summary.refundRowsProcessed, color: 'bg-emerald-600' },
                { label: 'Income Credits (excluded from Expenses)', count: summary.incomeRowsProcessed, color: 'bg-sky-600' },
              ].map((item) => (
                <div key={item.label} className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {item.count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${item.color}`}
                      style={{
                        width: `${(item.count / Math.max(1, summary.totalCleanedRows)) * 100}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {subTab === 'quarantine' && (
        <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
          <div className="max-h-[460px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Raw Row</th>
                  <th className="py-2.5 px-3 font-medium">Txn ID</th>
                  <th className="py-2.5 px-3 font-medium">Raw Date</th>
                  <th className="py-2.5 px-3 font-medium">Raw Amount</th>
                  <th className="py-2.5 px-3 font-medium">Rule Applied</th>
                  <th className="py-2.5 px-4 font-medium">Quarantine Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pipeline.quarantinedRows.map((q) => (
                  <tr key={`${q.rowNumber}-${q.Transaction_ID}`} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500">#{q.rowNumber}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-900">{q.Transaction_ID}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{q.Transaction_Date}</td>
                    <td className="py-2 px-3 font-mono text-red-700">{q.Amount}</td>
                    <td className="py-2 px-3 font-mono text-slate-700">{q.ruleApplied}</td>
                    <td className="py-2 px-4 text-slate-600">{q.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'classifier' && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Interactive Keyword Classifier Sandbox
            </h2>
            <p className="text-xs text-slate-500">
              Test how `categorise_transaction()` classifies missing-category bank lines. Unknown patterns safely fall back to Uncategorised.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <label className="text-xs">
              <span className="font-medium text-slate-700">Transaction Description</span>
              <input
                type="text"
                value={testDesc}
                onChange={(e) => setTestDesc(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <label className="text-xs">
              <span className="font-medium text-slate-700">Merchant Name</span>
              <input
                type="text"
                value={testMerchant}
                onChange={(e) => setTestMerchant(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-200 px-3 py-2 text-xs text-slate-900"
              />
            </label>
            <div className="rounded-md border border-slate-200 bg-slate-50 px-4 py-2.5 flex flex-col justify-center">
              <span className="text-[11px] text-slate-500">Predicted Category</span>
              <span className="text-base font-bold text-teal-700">{predictedCat}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-2 border-t border-slate-100">
            {Object.entries(CATEGORY_KEYWORDS).map(([cat, kws]) => (
              <div key={cat} className="text-xs">
                <div className="font-semibold text-slate-800">{cat}</div>
                <div className="mt-0.5 text-slate-500">{kws.join(', ')}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'code' && (
        <div className="rounded-lg border border-slate-200 bg-slate-900 p-5 text-slate-100">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-xs text-slate-300">python/expense_cleaning.py</span>
            <button
              onClick={() => downloadTextFile('expense_cleaning.py', pythonScript)}
              className="rounded border border-slate-700 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
            >
              Download .py
            </button>
          </div>
          <pre className="max-h-[500px] overflow-auto font-mono text-xs leading-relaxed text-slate-200">
            {pythonScript}
          </pre>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   06. ORACLE SCHEMA & ER DIAGRAM
   ============================================================================ */
export function OracleSchemaView({
  createTablesSql,
  viewsSql,
  queriesSql,
}: {
  createTablesSql: string;
  viewsSql: string;
  queriesSql: string;
}) {
  const [sqlTab, setSqlTab] = useState<'er' | 'ddl' | 'views' | 'queries'>('er');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Oracle Relational Schema &amp; Power BI Views
          </h1>
          <p className="text-sm text-slate-600">
            3NF normalized 6-table Oracle Database schema with PK, FK, UNIQUE, CHECK constraints, and reporting views.
          </p>
        </div>
        <button
          onClick={() => downloadTextFile('er_diagram.svg', ER_DIAGRAM_SVG, 'image/svg+xml')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Download ER Diagram (.svg)
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
        {[
          { id: 'er', label: 'Entity-Relationship Diagram' },
          { id: 'ddl', label: 'create_tables.sql' },
          { id: 'views', label: 'views.sql (Power BI)' },
          { id: 'queries', label: 'queries.sql (Analytics)' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setSqlTab(t.id as typeof sqlTab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sqlTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {sqlTab === 'er' && (
        <div className="rounded-lg border border-slate-200 bg-white p-4 overflow-x-auto">
          <div
            className="min-w-[780px]"
            dangerouslySetInnerHTML={{ __html: ER_DIAGRAM_SVG }}
          />
        </div>
      )}

      {sqlTab !== 'er' && (
        <div className="rounded-lg border border-slate-200 bg-slate-900 p-5 text-slate-100">
          <pre className="max-h-[560px] overflow-auto font-mono text-xs leading-relaxed text-slate-200">
            {sqlTab === 'ddl' ? createTablesSql : sqlTab === 'views' ? viewsSql : queriesSql}
          </pre>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   07. PL/SQL BUDGET ENGINE
   ============================================================================ */
export function PlsqlEngineView({
  budgets,
  evaluatedMonth,
  onSelectMonth,
  onRunValidation,
  lastRunLog,
  newlyInserted,
  skippedDuplicates,
}: {
  budgets: MonthlyBudgetRule[];
  evaluatedMonth: number;
  onSelectMonth: (m: number) => void;
  onRunValidation: () => void;
  lastRunLog: string[];
  newlyInserted: number;
  skippedDuplicates: number;
}) {
  const [codeTab, setCodeTab] = useState<'procedures' | 'triggers'>('procedures');

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            PL/SQL Budget Validation &amp; Alert Simulator
          </h1>
          <p className="text-sm text-slate-600">
            Execute SP_VALIDATE_MONTHLY_BUDGETS repeatedly to verify refund deductions, income exclusion, and duplicate-alert prevention.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={evaluatedMonth}
            onChange={(e) => onSelectMonth(Number(e.target.value))}
            aria-label="Select month for PL/SQL evaluation"
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            {['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].map((m, i) => (
              <option key={m} value={i + 1}>{m} 2026</option>
            ))}
          </select>
          <button
            onClick={onRunValidation}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="h-3.5 w-3.5" />
            Execute Procedure
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Configured Category Rules</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-slate-900">
            {budgets.length}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Alerts Inserted (Last Run)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-red-700">
            {newlyInserted}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Duplicates Prevented (Last Run)</div>
          <div className="mt-1 text-xl font-bold font-mono tabular-nums text-emerald-700">
            {skippedDuplicates}
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 bg-slate-900 p-5 text-slate-100">
        <div className="mb-2 text-xs font-semibold text-white">
          DBMS_OUTPUT &amp; Transaction Commit Log
        </div>
        <pre className="max-h-52 overflow-auto font-mono text-xs leading-relaxed text-emerald-300 whitespace-pre-wrap">
          {lastRunLog.join('\n')}
        </pre>
      </div>

      <div className="space-y-3">
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit">
          <button
            onClick={() => setCodeTab('procedures')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              codeTab === 'procedures' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            plsql/procedures.sql
          </button>
          <button
            onClick={() => setCodeTab('triggers')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
              codeTab === 'triggers' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            plsql/triggers.sql
          </button>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-900 p-5 text-slate-100">
          <pre className="max-h-[460px] overflow-auto font-mono text-xs leading-relaxed text-slate-200">
            {codeTab === 'procedures' ? buildPlsqlProceduresSql() : buildPlsqlTriggersSql()}
          </pre>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   08. RECONCILIATION & TEST SUITE
   ============================================================================ */
export function ReconciliationView({
  tests,
  monthlyReconciliation,
}: {
  tests: TestCaseResult[];
  monthlyReconciliation: Array<{
    month: number;
    monthLabel: string;
    pythonNetSpend: number;
    oracleSqlNetSpend: number;
    powerBiDaxNetSpend: number;
    refundsDeducted: number;
    incomeExcluded: number;
    matched: boolean;
  }>;
}) {
  const passedCount = tests.filter((t) => t.passed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Data Reconciliation &amp; Automated Testing
          </h1>
          <p className="text-sm text-slate-600">
            Live verification of all 10 domain test cases plus 12-month Python, Oracle SQL, and Power BI DAX balance reconciliation.
          </p>
        </div>
        <div className="font-mono text-sm font-bold text-emerald-700 tabular-nums">
          {passedCount} / {tests.length} Tests Passed
        </div>
      </div>

      {/* Automated Test Cases Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            Verification Test Cases Matrix
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium">ID</th>
                <th className="py-2.5 px-3 font-medium">Test Case</th>
                <th className="py-2.5 px-3 font-medium">Layer</th>
                <th className="py-2.5 px-3 font-medium">Expected Outcome</th>
                <th className="py-2.5 px-3 font-medium">Actual Verified Result</th>
                <th className="py-2.5 px-4 font-medium">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tests.map((tc) => (
                <tr key={tc.id} className="hover:bg-slate-50">
                  <td className="py-2.5 px-4 font-mono tabular-nums font-medium text-slate-700">
                    {tc.id}
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-medium text-slate-900">{tc.name}</div>
                    <div className="text-[11px] text-slate-500">{tc.inputSummary}</div>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">{tc.category}</td>
                  <td className="py-2.5 px-3 text-slate-700">{tc.expectedOutcome}</td>
                  <td className="py-2.5 px-3 font-mono text-[11px] text-slate-800">{tc.actualOutcome}</td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {tc.passed ? (
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-mono font-semibold text-red-700">
                        <XCircle className="h-3.5 w-3.5" />
                        FAIL
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* 12-Month Cross-Layer Reconciliation Table */}
      <div className="rounded-lg border border-slate-200 bg-white overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-900">
            12-Month Cross-Engine Reconciliation (Python vs Oracle SQL vs Power BI DAX)
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">
                <th className="py-2.5 px-4 font-medium">Month</th>
                <th className="py-2.5 px-3 font-medium text-right">Python Net Spend</th>
                <th className="py-2.5 px-3 font-medium text-right">Oracle SQL Net</th>
                <th className="py-2.5 px-3 font-medium text-right">Power BI DAX Net</th>
                <th className="py-2.5 px-3 font-medium text-right">Refunds Deducted</th>
                <th className="py-2.5 px-3 font-medium text-right">Income Excluded</th>
                <th className="py-2.5 px-4 font-medium">Parity</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {monthlyReconciliation.map((r) => (
                <tr key={r.month} className="hover:bg-slate-50">
                  <td className="py-2 px-4 font-sans font-medium text-slate-900">{r.monthLabel}</td>
                  <td className="py-2 px-3 text-right text-slate-800">{formatInr(r.pythonNetSpend, true)}</td>
                  <td className="py-2 px-3 text-right text-slate-800">{formatInr(r.oracleSqlNetSpend, true)}</td>
                  <td className="py-2 px-3 text-right text-slate-800">{formatInr(r.powerBiDaxNetSpend, true)}</td>
                  <td className="py-2 px-3 text-right text-emerald-700">-{formatInr(r.refundsDeducted, true)}</td>
                  <td className="py-2 px-3 text-right text-sky-700">{formatInr(r.incomeExcluded, true)}</td>
                  <td className="py-2 px-4 font-semibold text-emerald-700">
                    {r.matched ? 'MATCHED (₹0.00 diff)' : 'MISMATCH'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
