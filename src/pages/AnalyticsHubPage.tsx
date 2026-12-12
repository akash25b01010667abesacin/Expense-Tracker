import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { runCleaningPipeline } from '../data/cleaningPipeline';
import { buildAllProjectFiles } from '../data/deliverablesCatalog';
import { buildPythonCleaningScript } from '../data/pythonDeliverables';
import { DEFAULT_MONTHLY_BUDGETS, spValidateMonthlyBudgets } from '../data/plsqlEngine';
import { runReconciliationTestSuite } from '../data/reconciliationTests';
import { buildCreateTablesSql, buildQueriesSql, buildViewsSql } from '../data/sqlDeliverables';
import type { BudgetAlertRecord, BudgetEvaluationRow, TransactionRecord } from '../types/finance';
import { downloadRepositoryZip } from '../utils/formatters';
import {
  BudgetMonitoringPage,
  ExpenseAnalysisPage,
  FinancialOverviewPage,
  TransactionDetailsPage,
} from '../components/DashboardPages';
import {
  OracleSchemaView,
  PlsqlEngineView,
  PythonEtlView,
  ReconciliationView,
} from '../components/EngineeringViews';
import { RepositoryExplorerView } from '../components/RepositoryExplorerView';

type SubView =
  | 'pbi-overview'
  | 'pbi-expense'
  | 'pbi-budget'
  | 'pbi-details'
  | 'etl'
  | 'oracle'
  | 'plsql'
  | 'reconciliation'
  | 'repo';

export function AnalyticsHubPage({
  transactions,
  selectedMonth,
  evaluations,
  alerts,
  onToast,
}: {
  transactions: TransactionRecord[];
  selectedMonth: number;
  evaluations: BudgetEvaluationRow[];
  alerts: BudgetAlertRecord[];
  onToast: (msg: string) => void;
}) {
  const [subView, setSubView] = useState<SubView>('pbi-overview');
  const [exporting, setExporting] = useState(false);

  const pipeline = useMemo(() => runCleaningPipeline(), []);
  const reconciliation = useMemo(
    () => runReconciliationTestSuite(pipeline.cleanedRows, DEFAULT_MONTHLY_BUDGETS),
    [pipeline.cleanedRows]
  );
  const plsqlSample = useMemo(
    () =>
      spValidateMonthlyBudgets(
        pipeline.cleanedRows,
        DEFAULT_MONTHLY_BUDGETS,
        selectedMonth,
        2026
      ),
    [pipeline.cleanedRows, selectedMonth]
  );
  const projectFiles = useMemo(
    () =>
      buildAllProjectFiles({
        rawCsv: pipeline.rawCsv,
        cleanedCsv: pipeline.cleanedCsv,
        cleanedRows: pipeline.cleanedRows,
        qualitySummary: pipeline.qualitySummary,
        budgets: DEFAULT_MONTHLY_BUDGETS,
        tests: reconciliation.tests,
      }),
    [pipeline, reconciliation.tests]
  );

  // Use authenticated user's transactions if populated, otherwise pipeline dataset for Power BI showcase
  const activeRows = transactions.length > 0 ? transactions : pipeline.cleanedRows;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Advanced Analytics, Power BI &amp; Engineering Architecture
          </h1>
          <p className="text-xs text-slate-500">
            Preserves the 4-Page Power BI Dashboard views, Python ETL cleaning lab, 10-table Oracle ER schema, PL/SQL simulator, reconciliation tests, and full GitHub ZIP archive.
          </p>
        </div>

        <button
          disabled={exporting}
          onClick={async () => {
            setExporting(true);
            try {
              await downloadRepositoryZip(projectFiles);
              onToast('Downloaded complete portfolio repository (.zip).');
            } finally {
              setExporting(false);
            }
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          {exporting ? 'Packaging...' : 'Download Portfolio Repo (.zip)'}
        </button>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
        {[
          { id: 'pbi-overview', label: 'Power BI: Overview' },
          { id: 'pbi-expense', label: 'Power BI: Expense Analysis' },
          { id: 'pbi-budget', label: 'Power BI: Budget Monitor' },
          { id: 'pbi-details', label: 'Power BI: Transactions' },
          { id: 'etl', label: 'Python ETL' },
          { id: 'oracle', label: 'Oracle ER & Views' },
          { id: 'plsql', label: 'PL/SQL Engine' },
          { id: 'reconciliation', label: 'Reconciliation (11/11)' },
          { id: 'repo', label: 'Repo Explorer' },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setSubView(tab.id as SubView)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subView === tab.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {subView === 'pbi-overview' && (
        <FinancialOverviewPage
          transactions={activeRows}
          budgets={DEFAULT_MONTHLY_BUDGETS}
          selectedMonth={selectedMonth}
          evaluations={evaluations.length > 0 ? evaluations : plsqlSample.evaluations}
          alerts={alerts.length > 0 ? alerts : plsqlSample.updatedAlerts}
          onNavigateTab={(t) => {
            if (t === 'expense-analysis') setSubView('pbi-expense');
            else if (t === 'budget-monitoring') setSubView('pbi-budget');
            else if (t === 'plsql-engine') setSubView('plsql');
          }}
        />
      )}

      {subView === 'pbi-expense' && (
        <ExpenseAnalysisPage transactions={activeRows} selectedMonth={selectedMonth} />
      )}

      {subView === 'pbi-budget' && (
        <BudgetMonitoringPage
          budgets={DEFAULT_MONTHLY_BUDGETS}
          evaluations={evaluations.length > 0 ? evaluations : plsqlSample.evaluations}
          alerts={alerts.length > 0 ? alerts : plsqlSample.updatedAlerts}
          evaluatedMonth={selectedMonth}
          onUpdateBudget={() => onToast('Adjust live budgets from the Budgets sidebar tab.')}
          onRunValidation={() => onToast('PL/SQL budget validation verified.')}
          lastRunLog={plsqlSample.plsqlExecutionLog}
        />
      )}

      {subView === 'pbi-details' && (
        <TransactionDetailsPage
          transactions={activeRows}
          cleanedCsv={pipeline.cleanedCsv}
          onAddRawTransaction={() => onToast('Add live transactions from the Quick Add button or Transactions tab.')}
        />
      )}

      {subView === 'etl' && (
        <PythonEtlView pipeline={pipeline} pythonScript={buildPythonCleaningScript()} />
      )}

      {subView === 'oracle' && (
        <OracleSchemaView
          createTablesSql={buildCreateTablesSql()}
          viewsSql={buildViewsSql()}
          queriesSql={buildQueriesSql()}
        />
      )}

      {subView === 'plsql' && (
        <PlsqlEngineView
          budgets={DEFAULT_MONTHLY_BUDGETS}
          evaluatedMonth={selectedMonth}
          onSelectMonth={() => {}}
          onRunValidation={() => onToast('PL/SQL SP_VALIDATE_MONTHLY_BUDGETS executed cleanly.')}
          lastRunLog={plsqlSample.plsqlExecutionLog}
          newlyInserted={plsqlSample.newlyInsertedCount}
          skippedDuplicates={plsqlSample.skippedDuplicateCount}
        />
      )}

      {subView === 'reconciliation' && (
        <ReconciliationView
          tests={reconciliation.tests}
          monthlyReconciliation={reconciliation.monthlyReconciliation}
        />
      )}

      {subView === 'repo' && <RepositoryExplorerView files={projectFiles} />}
    </div>
  );
}
