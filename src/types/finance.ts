export type TransactionType = 'Expense' | 'Refund' | 'Income';

export type ExpenseCategory =
  | 'Food'
  | 'Shopping'
  | 'Transportation'
  | 'Rent'
  | 'Electricity'
  | 'Healthcare'
  | 'Education'
  | 'Entertainment'
  | 'Groceries'
  | 'Travel'
  | 'Others'
  | 'Uncategorised';

export type PaymentMethod =
  | 'UPI'
  | 'Credit Card'
  | 'Debit Card'
  | 'Net Banking'
  | 'Cash'
  | 'Wallet';

export interface UserProfile {
  userId: string | number;
  fullName: string;
  email: string;
  currencyCode: 'INR' | 'USD' | 'EUR' | 'GBP';
  createdAt: string;
  authProvider?: 'supabase' | 'demo';
}

export interface TransactionRecord {
  Transaction_ID: string;
  User_ID: string | number;
  Transaction_Date: string; // YYYY-MM-DD
  Description: string;
  Amount: number;
  Transaction_Type: TransactionType;
  Category: ExpenseCategory;
  Payment_Method: PaymentMethod;
  Merchant: string;
  Notes: string;
  Month: number;
  Year: number;
  MonthLabel: string;
  wasAutoCategorised?: boolean;
  wasDateNormalized?: boolean;
  originalDateFormat?: string;
}

// Alias kept for compatibility with Power BI / ETL views
export type CleanedTransaction = TransactionRecord;

export interface RawTransactionRow {
  rowNumber: number;
  Transaction_ID: string;
  Transaction_Date: string;
  Description: string;
  Amount: string;
  Transaction_Type: string;
  Category: string;
  Payment_Method: string;
  Merchant: string;
  Month: string;
  Year: string;
  anomalyTag?: string;
}

export interface QuarantinedRow {
  rowNumber: number;
  Transaction_ID: string;
  Transaction_Date: string;
  Description: string;
  Amount: string;
  Transaction_Type: string;
  reason: string;
  ruleApplied: string;
}

export interface DataQualitySummary {
  totalRawRows: number;
  totalCleanedRows: number;
  duplicatesRemoved: number;
  invalidAmountsDropped: number;
  invalidDatesDropped: number;
  missingCategoriesFixed: number;
  uncategorisedRetained: number;
  dateFormatsNormalized: number;
  currencyStringsCleaned: number;
  monthEndTransactionsVerified: number;
  refundRowsProcessed: number;
  incomeRowsProcessed: number;
  expenseRowsProcessed: number;
}

export interface CleaningPipelineResult {
  rawRows: RawTransactionRow[];
  cleanedRows: CleanedTransaction[];
  quarantinedRows: QuarantinedRow[];
  qualitySummary: DataQualitySummary;
  rawCsv: string;
  cleanedCsv: string;
}

export interface MonthlyBudgetRule {
  id?: number;
  category: Exclude<ExpenseCategory, 'Uncategorised'> | 'Uncategorised';
  monthlyLimit: number;
  month?: number;
  year?: number;
}

export type BudgetStatus =
  | 'EXCEEDED'
  | 'LIMIT REACHED'
  | 'ALERT'
  | 'WARNING'
  | 'NORMAL'
  | 'WITHIN BUDGET';

export interface BudgetAlertRecord {
  alertId: number;
  userId: string | number;
  category: string;
  month: number;
  year: number;
  budgetLimit: number;
  actualNetSpend: number;
  breachAmount: number;
  utilisationPct: number;
  thresholdPct: 50 | 75 | 85 | 100 | 101;
  alertStatus: 'EXCEEDED' | 'LIMIT REACHED' | 'ALERT' | 'WARNING';
  alertMessage: string;
  isRead: boolean;
  createdAt: string;
}

export interface BudgetEvaluationRow {
  budgetId?: number;
  category: string;
  budgetLimit: number;
  grossExpenses: number;
  refundsDeducted: number;
  actualNetSpend: number;
  remainingBudget: number;
  breachAmount: number;
  utilisationPct: number;
  status: BudgetStatus;
}

export interface SavingsContribution {
  id: number;
  goalId: number;
  amount: number;
  note: string;
  date: string;
}

export interface SavingsGoal {
  id: number;
  userId: string | number;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate: string;
  createdAt: string;
  contributions: SavingsContribution[];
}

export type RecurrenceFrequency = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';

export interface RecurringTransaction {
  id: number;
  userId: string | number;
  description: string;
  merchant: string;
  amount: number;
  transactionType: TransactionType;
  category: ExpenseCategory;
  paymentMethod: PaymentMethod;
  frequency: RecurrenceFrequency;
  nextDueDate: string; // YYYY-MM-DD
  lastExecutedDate: string | null;
  isActive: boolean;
}

export interface MonthlyForecastPoint {
  monthLabel: string;
  year: number;
  month: number;
  actualNetSpend: number | null;
  baselinePredicted: number | null;
  mlPredicted: number | null;
}

export interface CategoryForecast {
  category: string;
  historicalAvg: number;
  predictedNextMonth: number;
  trendDirection: 'up' | 'down' | 'stable';
  sharePct: number;
}

export interface PredictionReport {
  sufficientData: boolean;
  monthsAvailable: number;
  minimumMonthsRequired: number;
  nextMonthLabel: string;
  baselineNextMonth: number;
  mlNextMonth: number;
  estimatedNextMonthIncome: number;
  estimatedFutureSavings: number;
  metrics: {
    baselineMae: number;
    baselineRmse: number;
    mlMae: number;
    mlRmse: number;
    mlR2: number;
    evaluationWindowMonths: number;
  } | null;
  series: MonthlyForecastPoint[];
  categoryForecasts: CategoryForecast[];
  patternInsights: string[];
}

export interface ReceiptScanResult {
  merchant: string;
  transactionDate: string;
  totalAmount: number;
  taxAmount: number | null;
  category: ExpenseCategory;
  items: string[];
  notes: string;
}

export interface TestCaseResult {
  id: string;
  name: string;
  category: 'Data Cleaning' | 'PL/SQL Logic' | 'Reconciliation';
  inputSummary: string;
  expectedOutcome: string;
  actualOutcome: string;
  passed: boolean;
}

export interface ProjectFileItem {
  path: string;
  folder: string;
  name: string;
  language: 'python' | 'json' | 'sql' | 'csv' | 'markdown' | 'svg';
  description: string;
  content: string;
}
