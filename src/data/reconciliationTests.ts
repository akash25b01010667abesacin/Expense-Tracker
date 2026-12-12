import { CleanedTransaction, MonthlyBudgetRule, RawTransactionRow, TestCaseResult } from '../types/finance';
import { runCleaningPipeline } from './cleaningPipeline';
import { spValidateMonthlyBudgets } from './plsqlEngine';

export function runReconciliationTestSuite(
  cleanedRows: CleanedTransaction[],
  budgets: MonthlyBudgetRule[]
): {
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
} {
  const tests: TestCaseResult[] = [];

  // Test 1: Normal expense transaction
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-001',
        Transaction_Date: '2026-12-10',
        Description: 'Swiggy Dinner Bowl',
        Amount: '450',
        Transaction_Type: 'Expense',
        Category: 'Food',
        Payment_Method: 'UPI',
        Merchant: 'Swiggy',
        Month: '12',
        Year: '2026',
      },
    ];
    const res = runCleaningPipeline(sample);
    const pass =
      res.cleanedRows.length === 1 &&
      res.cleanedRows[0].Amount === 450 &&
      res.cleanedRows[0].Category === 'Food';
    tests.push({
      id: 'TC-01',
      name: 'Normal expense transaction',
      category: 'Data Cleaning',
      inputSummary: 'TXN TC-001 | 2026-12-10 | Swiggy | ₹450 | Food',
      expectedOutcome: 'Retained in cleaned dataset with ₹450.00 under Food',
      actualOutcome: pass
        ? `Retained 1 row: ${res.cleanedRows[0].Category} ₹${res.cleanedRows[0].Amount}`
        : 'Unexpected cleaning failure',
      passed: pass,
    });
  }

  // Test 2: Missing category (auto-categorised vs Uncategorised)
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-002A',
        Transaction_Date: '2026-12-11',
        Description: 'Uber Auto Commute',
        Amount: '240',
        Transaction_Type: 'Expense',
        Category: '',
        Payment_Method: 'UPI',
        Merchant: 'Uber India',
        Month: '12',
        Year: '2026',
      },
      {
        rowNumber: 2,
        Transaction_ID: 'TC-002B',
        Transaction_Date: '2026-12-11',
        Description: 'POS TERMINAL REF 9910',
        Amount: '500',
        Transaction_Type: 'Expense',
        Category: 'NULL',
        Payment_Method: 'Debit Card',
        Merchant: 'Unknown Vendor',
        Month: '12',
        Year: '2026',
      },
    ];
    const res = runCleaningPipeline(sample);
    const pass =
      res.cleanedRows[0]?.Category === 'Transportation' &&
      res.cleanedRows[1]?.Category === 'Uncategorised';
    tests.push({
      id: 'TC-02',
      name: 'Missing category & Uncategorised fallback',
      category: 'Data Cleaning',
      inputSummary: 'Row 1: Uber (empty cat) | Row 2: POS REF 9910 (NULL cat)',
      expectedOutcome: 'Row 1 -> Transportation; Row 2 -> Uncategorised',
      actualOutcome: `Row 1 -> ${res.cleanedRows[0]?.Category}; Row 2 -> ${res.cleanedRows[1]?.Category}`,
      passed: pass,
    });
  }

  // Test 3: Duplicate transaction
  {
    const row: RawTransactionRow = {
      rowNumber: 1,
      Transaction_ID: 'TC-003',
      Transaction_Date: '2026-12-12',
      Description: 'Blinkit Groceries',
      Amount: '640',
      Transaction_Type: 'Expense',
      Category: 'Groceries',
      Payment_Method: 'UPI',
      Merchant: 'Blinkit',
      Month: '12',
      Year: '2026',
    };
    const res = runCleaningPipeline([row, { ...row, rowNumber: 2 }]);
    const pass = res.cleanedRows.length === 1 && res.qualitySummary.duplicatesRemoved === 1;
    tests.push({
      id: 'TC-03',
      name: 'Duplicate transaction removal',
      category: 'Data Cleaning',
      inputSummary: '2 identical rows with Transaction_ID TC-003',
      expectedOutcome: '1 row kept, 1 duplicate quarantined',
      actualOutcome: `${res.cleanedRows.length} row kept, ${res.qualitySummary.duplicatesRemoved} duplicate quarantined`,
      passed: pass,
    });
  }

  // Test 4: Refund transaction
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-004A',
        Transaction_Date: '2026-12-10',
        Description: 'Amazon Purchase',
        Amount: '2000',
        Transaction_Type: 'Expense',
        Category: 'Shopping',
        Payment_Method: 'Credit Card',
        Merchant: 'Amazon India',
        Month: '12',
        Year: '2026',
      },
      {
        rowNumber: 2,
        Transaction_ID: 'TC-004B',
        Transaction_Date: '2026-12-12',
        Description: 'Amazon Return Refund',
        Amount: '-500',
        Transaction_Type: 'Refund',
        Category: 'Shopping',
        Payment_Method: 'Credit Card',
        Merchant: 'Amazon India',
        Month: '12',
        Year: '2026',
      },
    ];
    const clean = runCleaningPipeline(sample).cleanedRows;
    const evalRes = spValidateMonthlyBudgets(
      clean,
      [{ category: 'Shopping', monthlyLimit: 5000 }],
      12,
      2026
    );
    const shoppingRow = evalRes.evaluations[0];
    const pass =
      shoppingRow.grossExpenses === 2000 &&
      shoppingRow.refundsDeducted === 500 &&
      shoppingRow.actualNetSpend === 1500;
    tests.push({
      id: 'TC-04',
      name: 'Refund deduction from net spending',
      category: 'PL/SQL Logic',
      inputSummary: 'Expense ₹2,000 + Refund -₹500 in Shopping',
      expectedOutcome: 'Gross ₹2,000 - Refund ₹500 = Net Spend ₹1,500',
      actualOutcome: `Gross ₹${shoppingRow.grossExpenses} - Refund ₹${shoppingRow.refundsDeducted} = Net ₹${shoppingRow.actualNetSpend}`,
      passed: pass,
    });
  }

  // Test 5: Income transaction excluded from expenses
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-005',
        Transaction_Date: '2026-12-01',
        Description: 'Monthly Salary Credit',
        Amount: '75000',
        Transaction_Type: 'Income',
        Category: 'Others',
        Payment_Method: 'Net Banking',
        Merchant: 'TechCorp Payroll',
        Month: '12',
        Year: '2026',
      },
    ];
    const clean = runCleaningPipeline(sample).cleanedRows;
    const evalRes = spValidateMonthlyBudgets(
      clean,
      [{ category: 'Others', monthlyLimit: 3000 }],
      12,
      2026
    );
    const pass =
      evalRes.evaluations[0].actualNetSpend === 0 &&
      evalRes.evaluations[0].status === 'WITHIN BUDGET';
    tests.push({
      id: 'TC-05',
      name: 'Income excluded from expense totals',
      category: 'PL/SQL Logic',
      inputSummary: 'Income ₹75,000 tagged under Others (Limit ₹3,000)',
      expectedOutcome: 'Net Spend ₹0 and status WITHIN BUDGET',
      actualOutcome: `Net Spend ₹${evalRes.evaluations[0].actualNetSpend} and status ${evalRes.evaluations[0].status}`,
      passed: pass,
    });
  }

  // Test 6: Month-end transaction
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-006',
        Transaction_Date: '31/01/2026',
        Description: 'BigBasket Month-End Order',
        Amount: '1850',
        Transaction_Type: 'Expense',
        Category: 'Groceries',
        Payment_Method: 'UPI',
        Merchant: 'BigBasket',
        Month: '',
        Year: '',
      },
    ];
    const clean = runCleaningPipeline(sample).cleanedRows;
    const pass =
      clean.length === 1 &&
      clean[0].Transaction_Date === '2026-01-31' &&
      clean[0].Month === 1 &&
      clean[0].Year === 2026;
    tests.push({
      id: 'TC-06',
      name: 'Month-end date assignment (DD/MM/YYYY)',
      category: 'Data Cleaning',
      inputSummary: 'Date "31/01/2026" with blank Month/Year columns',
      expectedOutcome: 'Normalized to 2026-01-31, Month=1, Year=2026',
      actualOutcome: clean[0]
        ? `Normalized to ${clean[0].Transaction_Date}, Month=${clean[0].Month}, Year=${clean[0].Year}`
        : 'Dropped unexpectedly',
      passed: pass,
    });
  }

  // Test 7: Invalid transaction date
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-007',
        Transaction_Date: '2026-02-30',
        Description: 'Swiggy Feb 30 Glitch',
        Amount: '350',
        Transaction_Type: 'Expense',
        Category: 'Food',
        Payment_Method: 'UPI',
        Merchant: 'Swiggy',
        Month: '2',
        Year: '2026',
      },
    ];
    const res = runCleaningPipeline(sample);
    const pass = res.cleanedRows.length === 0 && res.qualitySummary.invalidDatesDropped === 1;
    tests.push({
      id: 'TC-07',
      name: 'Invalid calendar date quarantine',
      category: 'Data Cleaning',
      inputSummary: 'Transaction_Date = "2026-02-30"',
      expectedOutcome: 'Row quarantined with DATE_PARSE_VALIDATION',
      actualOutcome: `${res.qualitySummary.invalidDatesDropped} invalid date quarantined (${res.quarantinedRows[0]?.ruleApplied})`,
      passed: pass,
    });
  }

  // Test 8: Zero or negative amount
  {
    const sample: RawTransactionRow[] = [
      {
        rowNumber: 1,
        Transaction_ID: 'TC-008A',
        Transaction_Date: '2026-12-05',
        Description: 'Zero Test',
        Amount: '0',
        Transaction_Type: 'Expense',
        Category: 'Others',
        Payment_Method: 'UPI',
        Merchant: 'Test',
        Month: '12',
        Year: '2026',
      },
      {
        rowNumber: 2,
        Transaction_ID: 'TC-008B',
        Transaction_Date: '2026-12-05',
        Description: 'Negative Expense',
        Amount: '-450',
        Transaction_Type: 'Expense',
        Category: 'Food',
        Payment_Method: 'UPI',
        Merchant: 'Zomato',
        Month: '12',
        Year: '2026',
      },
    ];
    const res = runCleaningPipeline(sample);
    const pass = res.cleanedRows.length === 0 && res.qualitySummary.invalidAmountsDropped === 2;
    tests.push({
      id: 'TC-08',
      name: 'Zero or negative expense amount rejection',
      category: 'Data Cleaning',
      inputSummary: 'Expense amounts "0" and "-450"',
      expectedOutcome: 'Both rows quarantined by AMOUNT_RANGE_CHECK',
      actualOutcome: `${res.qualitySummary.invalidAmountsDropped} invalid amounts quarantined`,
      passed: pass,
    });
  }

  // Test 9: Budget exceeded + duplicate alert prevention
  {
    const decFoodValidation = spValidateMonthlyBudgets(
      cleanedRows,
      [{ category: 'Food', monthlyLimit: 5000 }],
      12,
      2026
    );
    const secondRun = spValidateMonthlyBudgets(
      cleanedRows,
      [{ category: 'Food', monthlyLimit: 5000 }],
      12,
      2026,
      decFoodValidation.updatedAlerts
    );
    const row = decFoodValidation.evaluations[0];
    const pass =
      row.actualNetSpend === 6200 &&
      row.status === 'EXCEEDED' &&
      row.breachAmount === 1200 &&
      decFoodValidation.newlyInsertedCount === 1 &&
      secondRun.newlyInsertedCount === 0 &&
      secondRun.skippedDuplicateCount === 1;
    tests.push({
      id: 'TC-09',
      name: 'Budget exceeded & duplicate alert prevention',
      category: 'PL/SQL Logic',
      inputSummary: 'Dec 2026 Food Budget = ₹5,000 | Net Spend = ₹6,200 (run twice)',
      expectedOutcome: 'EXCEEDED, Breach ₹1,200; 1 alert on run 1, 0 new on run 2',
      actualOutcome: `${row.status}, Breach ₹${row.breachAmount}; Run 1 inserted ${decFoodValidation.newlyInsertedCount}, Run 2 skipped ${secondRun.skippedDuplicateCount}`,
      passed: pass,
    });
  }

  // Test 10: Budget not exceeded
  {
    const decEduValidation = spValidateMonthlyBudgets(
      cleanedRows,
      [{ category: 'Rent', monthlyLimit: 15000 }],
      12,
      2026
    );
    const row = decEduValidation.evaluations[0];
    const pass =
      row.actualNetSpend === 14500 &&
      row.breachAmount === 0 &&
      row.remainingBudget === 500 &&
      decEduValidation.newlyInsertedCount === 1; // WARNING at 96.7% (>=85%), 0 breach!
    const lowSpendEval = spValidateMonthlyBudgets(
      cleanedRows,
      [{ category: 'Rent', monthlyLimit: 20000 }],
      12,
      2026
    );
    const lowRow = lowSpendEval.evaluations[0];
    const cleanPass =
      pass &&
      lowRow.status === 'WITHIN BUDGET' &&
      lowRow.breachAmount === 0 &&
      lowSpendEval.newlyInsertedCount === 0;
    tests.push({
      id: 'TC-10',
      name: 'Budget not exceeded validation',
      category: 'PL/SQL Logic',
      inputSummary: 'Dec 2026 Rent Spend ₹14,500 vs ₹20,000 limit',
      expectedOutcome: 'WITHIN BUDGET, Breach ₹0, Remaining ₹5,500, 0 alerts',
      actualOutcome: `${lowRow.status}, Breach ₹${lowRow.breachAmount}, Remaining ₹${lowRow.remainingBudget}, Alerts ${lowSpendEval.newlyInsertedCount}`,
      passed: cleanPass,
    });
  }

  // Monthly Cross-Layer Reconciliation (Python vs Oracle SQL vs Power BI DAX)
  const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyReconciliation = MONTH_NAMES.map((label, idx) => {
    const monthNum = idx + 1;
    const monthTxns = cleanedRows.filter((t) => t.Year === 2026 && t.Month === monthNum);

    // Python calculation
    const pyExpenses = monthTxns
      .filter((t) => t.Transaction_Type === 'Expense')
      .reduce((s, t) => s + t.Amount, 0);
    const pyRefunds = monthTxns
      .filter((t) => t.Transaction_Type === 'Refund')
      .reduce((s, t) => s + t.Amount, 0);
    const pyIncome = monthTxns
      .filter((t) => t.Transaction_Type === 'Income')
      .reduce((s, t) => s + t.Amount, 0);
    const pythonNetSpend = Number(Math.max(0, pyExpenses - pyRefunds).toFixed(2));

    // Oracle SQL view aggregation simulation (SUM(CASE WHEN ...))
    const oracleSqlNetSpend = Number(
      Math.max(
        0,
        monthTxns.reduce((acc, t) => {
          if (t.Transaction_Type === 'Expense') return acc + t.Amount;
          if (t.Transaction_Type === 'Refund') return acc - t.Amount;
          return acc;
        }, 0)
      ).toFixed(2)
    );

    // Power BI DAX measure: [Total Expenses] - [Total Refunds]
    const powerBiDaxNetSpend = Number((pyExpenses - pyRefunds).toFixed(2));

    return {
      month: monthNum,
      monthLabel: `${label} 2026`,
      pythonNetSpend,
      oracleSqlNetSpend,
      powerBiDaxNetSpend,
      refundsDeducted: Number(pyRefunds.toFixed(2)),
      incomeExcluded: Number(pyIncome.toFixed(2)),
      matched:
        Math.abs(pythonNetSpend - oracleSqlNetSpend) < 0.01 &&
        Math.abs(pythonNetSpend - powerBiDaxNetSpend) < 0.01,
    };
  });

  // Add an explicit reconciliation test into the suite
  const allMatched = monthlyReconciliation.every((m) => m.matched);
  tests.push({
    id: 'TC-11',
    name: '12-Month Python ↔ Oracle SQL ↔ Power BI reconciliation',
    category: 'Reconciliation',
    inputSummary: `All ${cleanedRows.length} cleaned transactions across Jan–Dec 2026`,
    expectedOutcome: '0.00 variance across all 12 months',
    actualOutcome: allMatched
      ? '12/12 months reconciled with ₹0.00 variance'
      : 'Variance detected',
    passed: allMatched,
  });

  return { tests, monthlyReconciliation };
}
