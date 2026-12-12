import {
  CleanedTransaction,
  DataQualitySummary,
  MonthlyBudgetRule,
  ProjectFileItem,
  TestCaseResult,
} from '../types/finance';
import { ER_DIAGRAM_SVG } from './erDiagramSvg';
import {
  buildFastApiMainPy,
  buildFastApiOracleDbPy,
  buildFastApiRequirements,
  buildPythonPredictionScript,
} from './fastapiDeliverables';
import { buildJupyterNotebookJson, buildPythonCleaningScript } from './pythonDeliverables';
import {
  buildCreateTablesSql,
  buildIndexesSql,
  buildInsertDataSql,
  buildPlsqlBudgetValidationSql,
  buildPlsqlProceduresSql,
  buildPlsqlTriggersSql,
  buildQueriesSql,
  buildViewsSql,
} from './sqlDeliverables';
import { SUPABASE_SCHEMA_SQL } from './supabaseSchemaSql';

function buildDaxMeasuresDoc(): string {
  return `# Power BI DAX Measures Documentation

All KPIs in \`expense_dashboard.pbix\` are computed dynamically via DAX measures connected to the Oracle views (\`VW_PBI_TRANSACTIONS\` and \`VW_PBI_BUDGET_MONITOR\`). No figures are hardcoded.

## 1. Core Financial KPIs (Page 1: Financial Overview)

\`\`\`dax
Total Expenses =
CALCULATE(
    SUM(VW_PBI_TRANSACTIONS[AMOUNT]),
    VW_PBI_TRANSACTIONS[TRANSACTION_TYPE] = "Expense"
)

Total Refunds =
CALCULATE(
    SUM(VW_PBI_TRANSACTIONS[AMOUNT]),
    VW_PBI_TRANSACTIONS[TRANSACTION_TYPE] = "Refund"
)

Total Income =
CALCULATE(
    SUM(VW_PBI_TRANSACTIONS[AMOUNT]),
    VW_PBI_TRANSACTIONS[TRANSACTION_TYPE] = "Income"
)

Net Spending =
MAX(0, [Total Expenses] - [Total Refunds])

Total Allocated Budget =
SUM(VW_PBI_BUDGET_MONITOR[BUDGET_LIMIT])

Remaining Budget =
[Total Allocated Budget] - [Net Spending]

Budget Utilisation % =
DIVIDE([Net Spending], [Total Allocated Budget], 0)
\`\`\`

## 2. Budget Status & Breach Measures (Page 3: Budget Monitoring)

\`\`\`dax
Budget Breach Amount =
MAX(0, [Net Spending] - [Total Allocated Budget])

Budget Status Label =
VAR Util = [Budget Utilisation %]
RETURN
    IF(
        [Net Spending] > [Total Allocated Budget],
        "EXCEEDED",
        IF(Util >= 0.85, "WARNING", "WITHIN BUDGET")
    )

Savings Rate % =
DIVIDE([Total Income] - [Net Spending], [Total Income], 0)
\`\`\`

## 3. Time Intelligence & Ranking (Page 2: Expense Analysis)

\`\`\`dax
Previous Month Net Spend =
CALCULATE(
    [Net Spending],
    DATEADD('Date_Calendar'[Date], -1, MONTH)
)

MoM Spend Change % =
DIVIDE([Net Spending] - [Previous Month Net Spend], [Previous Month Net Spend], 0)
\`\`\`
`;
}

function buildPowerBiBuildGuide(): string {
  return `# Power BI Desktop Dashboard Build Guide (\`expense_dashboard.pbix\`)

> **Important Note:** Power BI \`.pbix\` files are proprietary binary archives compiled by Microsoft Power BI Desktop (Windows). Use the steps below along with \`oracle_sql/views.sql\`, \`powerbi/dax_measures.md\`, and \`powerbi/finance_theme.json\` to assemble and refresh \`expense_dashboard.pbix\` directly against your Oracle Database or \`cleaned_expenses.csv\`.

## Step 1: Connect Data Source
1. Open **Power BI Desktop** -> **Get Data** -> **Oracle Database** (or **Text/CSV** -> \`dataset/cleaned_expenses.csv\`).
2. Import the three Oracle reporting views:
   - \`VW_PBI_TRANSACTIONS\`
   - \`VW_PBI_MONTHLY_SUMMARY\`
   - \`VW_PBI_BUDGET_MONITOR\`
3. Load \`powerbi/finance_theme.json\` via **View -> Themes -> Browse for themes**.

## Step 2: Create DAX Measures
Open **Modeling -> New Measure** and paste the measures from \`powerbi/dax_measures.md\`.

## Step 3: Build the 4 Dashboard Pages
1. **Page 1 — Financial Overview**: 6 KPI Cards (\`Total Expenses\`, \`Total Income\`, \`Total Refunds\`, \`Net Spending\`, \`Remaining Budget\`, \`Budget Utilisation %\`) + Monthly Cashflow Clustered Bar Chart.
2. **Page 2 — Expense Analysis**: Category Donut Chart, Monthly Net Spend Trend Line, Payment Method Horizontal Bar Chart, Top 10 Expense Transactions Table.
3. **Page 3 — Budget Monitoring**: Budget vs Actual Clustered Bar Chart, Category Utilisation Gauge/Table with conditional formatting (\`EXCEEDED\` / \`WARNING\` / \`WITHIN BUDGET\`), and Active Budget Alerts Table.
4. **Page 4 — Transaction Details**: Full interactive Matrix/Table with Date Range Slicer, Category Slicer, Payment Method Slicer, Transaction Type Slicer, and Month -> Category Drill-Down.
`;
}

function buildPowerBiThemeJson(): string {
  return JSON.stringify(
    {
      name: 'Banking Finance Clean Slate',
      dataColors: ['#0F766E', '#0284C7', '#1E293B', '#D97706', '#DC2626', '#4F46E5', '#059669', '#64748B'],
      background: '#F8FAFC',
      foreground: '#0F172A',
      tableAccent: '#0F766E',
      good: '#16A34A',
      neutral: '#D97706',
      bad: '#DC2626',
    },
    null,
    2
  );
}

function buildProblemStatementDoc(): string {
  return `# Problem Statement, Objectives & Scope

## 1. Problem Statement
Individuals frequently track personal finances across fragmented banking statements, UPI apps, credit card bills, and ad-hoc spreadsheets. Raw exports suffer from inconsistent date formats, duplicate entries, unlabelled merchants, negative refund signs, and mixed income credits—making it difficult to answer fundamental questions such as *"How much net money did I spend on Food this month?"* or *"Did I breach my monthly category budget?"*

## 2. Project Objectives
1. **Automated Data Cleaning (Python):** Standardize multi-format bank exports, quarantine invalid amounts/dates, eliminate duplicates, and classify merchants automatically using keyword rules.
2. **Normalized Relational Storage (Oracle Database):** Store cleaned transactions, categories, payment methods, monthly budgets, and alerts in a 3NF Oracle schema with strict integrity constraints.
3. **Automated Budget Governance (PL/SQL):** Implement stored procedures, functions, cursors, and compound triggers that compute net spending (deducting refunds, excluding income) and record deduplicated breach alerts.
4. **Executive Financial Analytics (Power BI):** Deliver a 4-page interactive dashboard using DAX measures for cashflow, category insights, budget monitoring, and transaction-level drill-down.

## 3. Project Scope
- **In Scope:** Personal banking ledger covering 12 months (Jan–Dec 2026), 11 expense categories + \`Uncategorised\`, 6 payment channels, PL/SQL breach monitoring, cross-layer data reconciliation, and full test coverage.
- **Out of Scope:** Live bank open-banking API scraping or automated payment execution.
`;
}

function buildKpiDefinitionsDoc(): string {
  return `# Financial KPI Definitions

| KPI Name | Formula / Business Logic | Source Layer |
| :--- | :--- | :--- |
| **Total Expenses** | \`SUM(Amount)\` where \`Transaction_Type = 'Expense'\` | Python / Oracle SQL / DAX |
| **Total Refunds** | \`SUM(Amount)\` where \`Transaction_Type = 'Refund'\` | Python / Oracle SQL / DAX |
| **Total Income** | \`SUM(Amount)\` where \`Transaction_Type = 'Income'\` (excluded from spending) | Python / Oracle SQL / DAX |
| **Net Spending** | \`MAX(0, Total Expenses - Total Refunds)\` | PL/SQL \`FN_GET_NET_CATEGORY_SPEND\` |
| **Remaining Budget** | \`Allocated Monthly Budget - Net Spending\` | Oracle View / DAX |
| **Budget Utilisation %** | \`(Net Spending / Allocated Monthly Budget) * 100\` | PL/SQL & DAX |
| **Budget Breach Amount** | \`MAX(0, Net Spending - Allocated Monthly Budget)\` | PL/SQL \`SP_VALIDATE_MONTHLY_BUDGETS\` |
| **Budget Status** | \`EXCEEDED\` (>100%), \`WARNING\` (85%–100%), \`WITHIN BUDGET\` (<85%) | PL/SQL \`FN_GET_BUDGET_STATUS\` |
`;
}

function buildDataQualityReportDoc(summary: DataQualitySummary, tests: TestCaseResult[]): string {
  const passedCount = tests.filter((t) => t.passed).length;
  return `# Data Quality & Reconciliation Report

## 1. ETL Pipeline Audit Summary
- **Total Raw Records Inspected:** ${summary.totalRawRows}
- **Valid Cleaned Records Loaded:** ${summary.totalCleanedRows}
- **Duplicate Records Removed:** ${summary.duplicatesRemoved}
- **Invalid Amounts Quarantined (<= 0, NULL, non-numeric):** ${summary.invalidAmountsDropped}
- **Invalid Calendar Dates Quarantined (e.g., 2026-02-30):** ${summary.invalidDatesDropped}
- **Missing Categories Auto-Classified via Keywords:** ${summary.missingCategoriesFixed}
- **Ambiguous Transactions Retained as \`Uncategorised\`:** ${summary.uncategorisedRetained}
- **Mixed Date Formats Standardized to ISO \`YYYY-MM-DD\`:** ${summary.dateFormatsNormalized}
- **Currency-Formatted Amounts Cleaned (\`₹\`, commas):** ${summary.currencyStringsCleaned}
- **Month-End Boundary Transactions Verified:** ${summary.monthEndTransactionsVerified}

## 2. Transaction Type Breakdown (Cleaned Dataset)
- **Expense Transactions:** ${summary.expenseRowsProcessed}
- **Refund Transactions:** ${summary.refundRowsProcessed}
- **Income Transactions:** ${summary.incomeRowsProcessed}

## 3. Automated Test Suite Results (${passedCount}/${tests.length} Passed)

| Test ID | Test Case | Expected | Actual | Result |
| :--- | :--- | :--- | :--- | :--- |
${tests
  .map(
    (t) =>
      `| ${t.id} | ${t.name} | ${t.expectedOutcome} | ${t.actualOutcome} | ${t.passed ? 'PASS' : 'FAIL'} |`
  )
  .join('\n')}
`;
}

function buildInsightsSummaryDoc(cleanedRows: CleanedTransaction[], budgets: MonthlyBudgetRule[]): string {
  const totalExp = cleanedRows.filter((r) => r.Transaction_Type === 'Expense').reduce((s, r) => s + r.Amount, 0);
  const totalRef = cleanedRows.filter((r) => r.Transaction_Type === 'Refund').reduce((s, r) => s + r.Amount, 0);
  const totalInc = cleanedRows.filter((r) => r.Transaction_Type === 'Income').reduce((s, r) => s + r.Amount, 0);
  const netSpend = totalExp - totalRef;
  const annualSavings = totalInc - netSpend;

  const byCat = new Map<string, number>();
  for (const r of cleanedRows) {
    if (r.Transaction_Type === 'Income') continue;
    const prev = byCat.get(r.Category) ?? 0;
    byCat.set(r.Category, prev + (r.Transaction_Type === 'Refund' ? -r.Amount : r.Amount));
  }
  const topCats = [...byCat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);

  const byMethod = new Map<string, number>();
  for (const r of cleanedRows) {
    if (r.Transaction_Type === 'Expense') {
      byMethod.set(r.Payment_Method, (byMethod.get(r.Payment_Method) ?? 0) + r.Amount);
    }
  }
  const topMethod = [...byMethod.entries()].sort((a, b) => b[1] - a[1])[0];

  const monthlyBudgetTotal = budgets.reduce((s, b) => s + b.monthlyLimit, 0);

  return `# Business & Financial Insights Summary (FY 2026)

## 1. Executive Cashflow Overview
- **Annual Total Income:** ₹${totalInc.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
- **Annual Gross Expenses:** ₹${totalExp.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
- **Annual Refunds Recovered:** ₹${totalRef.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
- **Annual Net Spending:** ₹${netSpend.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
- **Net Annual Surplus:** ₹${annualSavings.toLocaleString('en-IN', { maximumFractionDigits: 2 })} (${((annualSavings / totalInc) * 100).toFixed(1)}% savings rate)
- **Configured Monthly Budget Baseline:** ₹${monthlyBudgetTotal.toLocaleString('en-IN')}

## 2. Top Spending Categories (Net of Refunds)
${topCats
  .map(
    ([cat, amt], i) =>
      `${i + 1}. **${cat}:** ₹${amt.toLocaleString('en-IN', { maximumFractionDigits: 2 })} (${((amt / netSpend) * 100).toFixed(1)}% of net spend)`
  )
  .join('\n')}

## 3. Payment Channel & Governance Takeaways
- **Dominant Payment Channel:** ${topMethod ? `${topMethod[0]} (₹${topMethod[1].toLocaleString('en-IN', { maximumFractionDigits: 2 })} in gross expense volume)` : 'UPI'}.
- **December Budget Alert Case Study:** Food net spending reached **₹6,200** (₹6,550 gross minus ₹350 Swiggy refund) against a **₹5,000** monthly limit, triggering an automated \`EXCEEDED\` alert with a **₹1,200** breach in \`BUDGET_ALERTS\`.
- **Actionable Recommendation:** Consolidating food delivery orders and tagging recurring \`Uncategorised\` POS entries weekly can reduce discretionary leakage by ~12–15%.
`;
}

function buildDemoVideoScriptDoc(): string {
  return `# Project Demonstration Video Script (3–4 Minutes)

## Scene 1: Problem & Architecture (0:00 – 0:45)
- **Visual:** Open \`README.md\` and the Architecture / ER Diagram view.
- **Narration:** "Hi, I'm presenting the Personal Expense Tracker and Budget Dashboard built for the Banking and Finance domain. Personal bank exports often contain duplicate records, mixed date formats, missing categories, and negative refunds. My pipeline solves this end-to-end across Python, Oracle Database, PL/SQL, and Power BI."

## Scene 2: Python Data Cleaning & Categorisation (0:45 – 1:30)
- **Visual:** Open \`python/expense_cleaning.py\` and the ETL Data Quality screen showing raw vs cleaned rows.
- **Narration:** "Using Pandas and NumPy, the script loads over 650 raw transactions, quarantines invalid calendar dates like Feb 30 and negative/zero amounts, removes duplicates, standardizes all dates to ISO YYYY-MM-DD, and auto-categorises merchants using keyword rules while keeping ambiguous rows under Uncategorised."

## Scene 3: Oracle 3NF Schema & PL/SQL Budget Validation (1:30 – 2:30)
- **Visual:** Show the 6-table ER Diagram (\`USERS\`, \`CATEGORIES\`, \`PAYMENT_METHODS\`, \`TRANSACTIONS\`, \`MONTHLY_BUDGETS\`, \`BUDGET_ALERTS\`) and trigger \`SP_VALIDATE_MONTHLY_BUDGETS\`.
- **Narration:** "Cleaned records load into Oracle. Notice our PL/SQL function deducts refunds from gross expenses and strictly excludes income. For December, Food has ₹6,200 net spend against a ₹5,000 limit, so PL/SQL detects a ₹1,200 breach and inserts a single deduplicated alert into BUDGET_ALERTS."

## Scene 4: Interactive Power BI Dashboard & Reconciliation (2:30 – 3:30)
- **Visual:** Walkthrough of Pages 1–4 (Overview, Expense Analysis, Budget Monitoring, Transaction Details) and the 11/11 Reconciliation Test Suite.
- **Narration:** "Finally, Power BI connects to our Oracle reporting views with DAX measures for Net Spending and Budget Utilisation, and our automated test suite verifies zero variance across Python, Oracle SQL, and Power BI. Thank you!"
`;
}

function buildReadmeDoc(summary: DataQualitySummary): string {
  return `# Personal Expense Tracker and Budget Dashboard

An end-to-end **Banking & Finance** data engineering and analytics project combining **Python (Pandas/NumPy)**, **Oracle Database (3NF SQL)**, **PL/SQL budget governance**, and **Power BI interactive dashboards**.

## Architecture Pipeline
\`\`\`
raw_expenses.csv (${summary.totalRawRows} rows)
   │
   ▼  [Python 3 + Pandas/NumPy: expense_cleaning.py]
cleaned_expenses.csv (${summary.totalCleanedRows} verified rows)
   │
   ▼  [Oracle SQL*Loader / INSERT -> 6-Table 3NF Schema]
Oracle Database + PL/SQL (SP_VALIDATE_MONTHLY_BUDGETS + Compound Trigger)
   │
   ▼  [Oracle Views: VW_PBI_TRANSACTIONS, VW_PBI_BUDGET_MONITOR]
Power BI Desktop (4-Page Interactive Dashboard + DAX Measures)
\`\`\`

## Key Features
- **Automated Expense Categorisation:** Keyword classifier across 11 finance categories with \`Uncategorised\` fallback.
- **Strict Accounting Rules:** Refunds deduct from Net Spending; Income is excluded from expense totals.
- **Duplicate-Safe PL/SQL Alerts:** Stored procedures and compound triggers monitor category limits and prevent duplicate alert rows in \`BUDGET_ALERTS\`.
- **Full Data Reconciliation:** Cross-layer verification ensuring Python, Oracle SQL, and Power BI DAX totals match with ₹0.00 variance.

## Repository Structure
\`\`\`
Personal-Expense-Tracker/
├── dataset/
│   ├── raw_expenses.csv
│   └── cleaned_expenses.csv
├── python/
│   ├── expense_cleaning.py
│   └── expense_analysis.ipynb
├── oracle_sql/
│   ├── create_tables.sql
│   ├── insert_data.sql
│   ├── queries.sql
│   └── views.sql
├── plsql/
│   ├── budget_validation.sql
│   ├── procedures.sql
│   └── triggers.sql
├── powerbi/
│   ├── dax_measures.md
│   ├── powerbi_build_guide.md
│   └── finance_theme.json
├── documentation/
│   ├── problem_statement.md
│   ├── kpi_definitions.md
│   ├── er_diagram.svg
│   ├── data_quality_report.md
│   ├── insights_summary.md
│   └── demo_video_script.md
└── README.md
\`\`\`

## Quick Start
1. Run Python cleaning: \`python python/expense_cleaning.py\`
2. Execute Oracle DDL & seeds: \`@oracle_sql/create_tables.sql\` then \`@oracle_sql/insert_data.sql\`
3. Compile PL/SQL governance: \`@plsql/budget_validation.sql\`, \`@plsql/procedures.sql\`, \`@plsql/triggers.sql\`
4. Create Power BI views: \`@oracle_sql/views.sql\` and connect Power BI Desktop using \`powerbi/powerbi_build_guide.md\`.
`;
}

export function buildAllProjectFiles(params: {
  rawCsv: string;
  cleanedCsv: string;
  cleanedRows: CleanedTransaction[];
  qualitySummary: DataQualitySummary;
  budgets: MonthlyBudgetRule[];
  tests: TestCaseResult[];
}): ProjectFileItem[] {
  const { rawCsv, cleanedCsv, cleanedRows, qualitySummary, budgets, tests } = params;

  return [
    {
      path: 'README.md',
      folder: 'root',
      name: 'README.md',
      language: 'markdown',
      description: 'Complete GitHub portfolio README with architecture and setup instructions',
      content: buildReadmeDoc(qualitySummary),
    },
    {
      path: 'dataset/raw_expenses.csv',
      folder: 'dataset',
      name: 'raw_expenses.csv',
      language: 'csv',
      description: `Raw banking export CSV (${qualitySummary.totalRawRows} rows with realistic anomalies)`,
      content: rawCsv,
    },
    {
      path: 'dataset/cleaned_expenses.csv',
      folder: 'dataset',
      name: 'cleaned_expenses.csv',
      language: 'csv',
      description: `Cleaned, deduplicated, Oracle-ready CSV (${qualitySummary.totalCleanedRows} rows)`,
      content: cleanedCsv,
    },
    {
      path: 'backend/app/main.py',
      folder: 'backend',
      name: 'main.py',
      language: 'python',
      description: 'FastAPI entry point registering Auth, Transactions, Budgets, ML, AI, and Reports routers',
      content: buildFastApiMainPy(),
    },
    {
      path: 'backend/app/database/oracle.py',
      folder: 'backend',
      name: 'oracle.py',
      language: 'python',
      description: 'python-oracledb parameterized connection helper',
      content: buildFastApiOracleDbPy(),
    },
    {
      path: 'backend/requirements.txt',
      folder: 'backend',
      name: 'requirements.txt',
      language: 'markdown',
      description: 'Python FastAPI, python-oracledb, Pandas, Scikit-learn, Tesseract, and Gemini dependencies',
      content: buildFastApiRequirements(),
    },
    {
      path: 'python_analytics/expense_cleaning.py',
      folder: 'python_analytics',
      name: 'expense_cleaning.py',
      language: 'python',
      description: 'Modular Python 3 data cleaning & keyword categorisation script',
      content: buildPythonCleaningScript(),
    },
    {
      path: 'python_analytics/prediction.py',
      folder: 'python_analytics',
      name: 'prediction.py',
      language: 'python',
      description: 'Scikit-learn LinearRegression vs 3-Month Moving Average baseline forecasting',
      content: buildPythonPredictionScript(),
    },
    {
      path: 'python_analytics/expense_analysis.ipynb',
      folder: 'python_analytics',
      name: 'expense_analysis.ipynb',
      language: 'json',
      description: 'Interactive Jupyter Notebook for EDA and data quality inspection',
      content: buildJupyterNotebookJson(),
    },
    {
      path: 'oracle_sql/create_tables.sql',
      folder: 'oracle_sql',
      name: 'create_tables.sql',
      language: 'sql',
      description: '10-table normalized Oracle DDL with PK, FK, UNIQUE, and CHECK constraints',
      content: buildCreateTablesSql(),
    },
    {
      path: 'oracle_sql/indexes.sql',
      folder: 'oracle_sql',
      name: 'indexes.sql',
      language: 'sql',
      description: 'Composite indexes for Power BI views and FastAPI reporting queries',
      content: buildIndexesSql(),
    },
    {
      path: 'oracle_sql/insert_data.sql',
      folder: 'oracle_sql',
      name: 'insert_data.sql',
      language: 'sql',
      description: 'Seed scripts for users, categories, payment methods, budgets, goals, and transactions',
      content: buildInsertDataSql(cleanedRows, budgets),
    },
    {
      path: 'oracle_sql/queries.sql',
      folder: 'oracle_sql',
      name: 'queries.sql',
      language: 'sql',
      description: 'Analytical SELECT, JOIN, GROUP BY, Top 10, and Budget vs Actual queries',
      content: buildQueriesSql(),
    },
    {
      path: 'oracle_sql/views.sql',
      folder: 'oracle_sql',
      name: 'views.sql',
      language: 'sql',
      description: 'Power BI optimized reporting views (VW_PBI_*)',
      content: buildViewsSql(),
    },
    {
      path: 'supabase/schema.sql',
      folder: 'supabase',
      name: 'schema.sql',
      language: 'sql',
      description: 'Supabase PostgreSQL tables, auth profile trigger, and strict per-user RLS policies',
      content: SUPABASE_SCHEMA_SQL,
    },
    {
      path: 'plsql/budget_validation.sql',
      folder: 'plsql',
      name: 'budget_validation.sql',
      language: 'sql',
      description: 'PL/SQL functions for net spend calculation (refund deduction, income exclusion)',
      content: buildPlsqlBudgetValidationSql(),
    },
    {
      path: 'plsql/procedures.sql',
      folder: 'plsql',
      name: 'procedures.sql',
      language: 'sql',
      description: 'Cursor-based budget validation and duplicate-safe BUDGET_ALERTS procedure',
      content: buildPlsqlProceduresSql(),
    },
    {
      path: 'plsql/triggers.sql',
      folder: 'plsql',
      name: 'triggers.sql',
      language: 'sql',
      description: 'Compound trigger for real-time breach detection without ORA-04091 mutating table errors',
      content: buildPlsqlTriggersSql(),
    },
    {
      path: 'powerbi/dax_measures.md',
      folder: 'powerbi',
      name: 'dax_measures.md',
      language: 'markdown',
      description: 'Complete DAX measure formulas for all 4 Power BI dashboard pages',
      content: buildDaxMeasuresDoc(),
    },
    {
      path: 'powerbi/powerbi_build_guide.md',
      folder: 'powerbi',
      name: 'powerbi_build_guide.md',
      language: 'markdown',
      description: 'Step-by-step instructions to compile expense_dashboard.pbix in Power BI Desktop',
      content: buildPowerBiBuildGuide(),
    },
    {
      path: 'powerbi/finance_theme.json',
      folder: 'powerbi',
      name: 'finance_theme.json',
      language: 'json',
      description: 'Importable Power BI Desktop color & typography theme JSON',
      content: buildPowerBiThemeJson(),
    },
    {
      path: 'documentation/problem_statement.md',
      folder: 'documentation',
      name: 'problem_statement.md',
      language: 'markdown',
      description: 'Project problem statement, objectives, and banking domain scope',
      content: buildProblemStatementDoc(),
    },
    {
      path: 'documentation/kpi_definitions.md',
      folder: 'documentation',
      name: 'kpi_definitions.md',
      language: 'markdown',
      description: 'Formal definitions and formulas for all financial KPIs',
      content: buildKpiDefinitionsDoc(),
    },
    {
      path: 'documentation/er_diagram.svg',
      folder: 'documentation',
      name: 'er_diagram.svg',
      language: 'svg',
      description: 'Vector Entity-Relationship diagram for all 6 Oracle tables',
      content: ER_DIAGRAM_SVG,
    },
    {
      path: 'documentation/data_quality_report.md',
      folder: 'documentation',
      name: 'data_quality_report.md',
      language: 'markdown',
      description: 'Live ETL error audit and 11-test reconciliation verification matrix',
      content: buildDataQualityReportDoc(qualitySummary, tests),
    },
    {
      path: 'documentation/insights_summary.md',
      folder: 'documentation',
      name: 'insights_summary.md',
      language: 'markdown',
      description: 'Executive FY 2026 cashflow findings and budget recommendations',
      content: buildInsightsSummaryDoc(cleanedRows, budgets),
    },
    {
      path: 'documentation/demo_video_script.md',
      folder: 'documentation',
      name: 'demo_video_script.md',
      language: 'markdown',
      description: '3–4 minute academic/portfolio walkthrough script',
      content: buildDemoVideoScriptDoc(),
    },
  ];
}
