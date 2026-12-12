import {
  CleanedTransaction,
  CleaningPipelineResult,
  DataQualitySummary,
  ExpenseCategory,
  PaymentMethod,
  QuarantinedRow,
  RawTransactionRow,
  TransactionType,
} from '../types/finance';
import { generateRawDataset, rawRowsToCsv } from './datasetGenerator';

const MONTH_ABBR: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const CATEGORY_KEYWORDS: Record<Exclude<ExpenseCategory, 'Uncategorised'>, string[]> = {
  Food: ['swiggy', 'zomato', 'starbucks', 'haldiram', 'chai point', 'restaurant', 'cafe', 'coffee', 'lunch', 'dinner', 'pizza', 'burger', 'bakery', 'food'],
  Groceries: ['blinkit', 'zepto', 'bigbasket', 'dmart', 'supermarket', 'grocery', 'groceries', 'milk', 'produce', 'ration', 'mart'],
  Shopping: ['amazon', 'flipkart', 'myntra', 'apparel', 'electronics', 'mall', 'trends', 'store', 'shopping'],
  Transportation: ['uber', 'ola', 'metro', 'petrol', 'indian oil', 'fuel', 'cab', 'auto', 'commute', 'parking', 'toll'],
  Rent: ['rent', 'prestige homes', 'landlord', 'apartment', 'lease', 'housing'],
  Electricity: ['tata power', 'electricity', 'bescom', 'power bill', 'eb bill', 'utility power'],
  Healthcare: ['apollo', '1mg', 'pharmacy', 'hospital', 'clinic', 'medicine', 'diagnostics', 'doctor', 'health'],
  Education: ['coursera', 'udemy', 'books', 'crossword', 'tuition', 'university', 'exam', 'course', 'bootcamp'],
  Entertainment: ['bookmyshow', 'pvr', 'netflix', 'spotify', 'imax', 'movie', 'cinema', 'concert', 'gaming'],
  Travel: ['irctc', 'indigo', 'makemytrip', 'flight', 'train', 'hotel', 'airlines', 'booking', 'trip'],
  Others: ['airtel', 'broadband', 'mobile', 'urban company', 'salary', 'freelance', 'dividend', 'payroll', 'remittance', 'service'],
};

const VALID_CATEGORIES = new Set<string>([
  'Food',
  'Shopping',
  'Transportation',
  'Rent',
  'Electricity',
  'Healthcare',
  'Education',
  'Entertainment',
  'Groceries',
  'Travel',
  'Others',
  'Uncategorised',
]);

const VALID_PAYMENT_METHODS = new Set<PaymentMethod>([
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Cash',
  'Wallet',
]);

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 2000 || year > 2099 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function parseTransactionDate(raw: string): { iso: string; year: number; month: number; format: string } | null {
  const s = (raw || '').trim();
  if (!s) return null;

  // 1. YYYY-MM-DD
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (!isValidCalendarDate(y, mo, d)) return null;
    return { iso: `${m[1]}-${m[2]}-${m[3]}`, year: y, month: mo, format: 'YYYY-MM-DD' };
  }

  // 2. YYYY/MM/DD
  m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(s);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (!isValidCalendarDate(y, mo, d)) return null;
    return { iso: `${m[1]}-${m[2]}-${m[3]}`, year: y, month: mo, format: 'YYYY/MM/DD' };
  }

  // 3. DD/MM/YYYY
  m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (!isValidCalendarDate(y, mo, d)) return null;
    return { iso: `${m[3]}-${m[2]}-${m[1]}`, year: y, month: mo, format: 'DD/MM/YYYY' };
  }

  // 4. DD-Mon-YYYY
  m = /^(\d{2})-([A-Za-z]{3})-(\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_ABBR[m[2].toLowerCase()];
    const y = Number(m[3]);
    if (!mo || !isValidCalendarDate(y, mo, d)) return null;
    const mm = mo < 10 ? `0${mo}` : `${mo}`;
    const dd = d < 10 ? `0${d}` : `${d}`;
    return { iso: `${y}-${mm}-${dd}`, year: y, month: mo, format: 'DD-Mon-YYYY' };
  }

  return null;
}

export function classifyExpenseKeyword(description: string, merchant: string): ExpenseCategory {
  const haystack = `${description} ${merchant}`.toLowerCase();
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    for (const kw of keywords) {
      if (haystack.includes(kw)) {
        return cat as ExpenseCategory;
      }
    }
  }
  return 'Uncategorised';
}

export function parseRawAmount(rawAmount: string, txType: TransactionType): { amount: number; cleanedCurrency: boolean } | null {
  const trimmed = (rawAmount || '').trim();
  if (!trimmed || ['NULL', 'NA', 'N/A', 'NAN', 'NONE'].includes(trimmed.toUpperCase())) {
    return null;
  }
  const hasCurrencyOrComma = /[₹$,\s]/.test(trimmed);
  const sanitized = trimmed.replace(/[₹$,\s]/g, '');
  const numeric = Number(sanitized);
  if (!Number.isFinite(numeric)) {
    return null;
  }

  // Refunds in some bank exports appear as negative numbers; normalize to positive refund value
  if (txType === 'Refund') {
    const absVal = Math.abs(numeric);
    if (absVal <= 0) return null;
    return { amount: Number(absVal.toFixed(2)), cleanedCurrency: hasCurrencyOrComma };
  }

  // Expenses and Income must be strictly > 0
  if (numeric <= 0) {
    return null;
  }

  return { amount: Number(numeric.toFixed(2)), cleanedCurrency: hasCurrencyOrComma };
}

function isMonthEndDate(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return d === lastDay;
}

export function runCleaningPipeline(customRawRows?: RawTransactionRow[]): CleaningPipelineResult {
  const rawRows = customRawRows ?? generateRawDataset();
  const seenIds = new Set<string>();
  const seenCompositeKeys = new Set<string>();

  const cleanedRows: CleanedTransaction[] = [];
  const quarantinedRows: QuarantinedRow[] = [];

  let duplicatesRemoved = 0;
  let invalidAmountsDropped = 0;
  let invalidDatesDropped = 0;
  let missingCategoriesFixed = 0;
  let uncategorisedRetained = 0;
  let dateFormatsNormalized = 0;
  let currencyStringsCleaned = 0;
  let monthEndTransactionsVerified = 0;
  let refundRowsProcessed = 0;
  let incomeRowsProcessed = 0;
  let expenseRowsProcessed = 0;

  for (const row of rawRows) {
    // 1. Validate Transaction_Date
    const parsedDate = parseTransactionDate(row.Transaction_Date);
    if (!parsedDate) {
      invalidDatesDropped++;
      quarantinedRows.push({
        rowNumber: row.rowNumber,
        Transaction_ID: row.Transaction_ID,
        Transaction_Date: row.Transaction_Date || '(empty)',
        Description: row.Description,
        Amount: row.Amount,
        Transaction_Type: row.Transaction_Type,
        reason: `Unparseable or invalid calendar date: "${row.Transaction_Date}"`,
        ruleApplied: 'DATE_PARSE_VALIDATION',
      });
      continue;
    }

    // 2. Validate Transaction_Type
    const rawType = (row.Transaction_Type || '').trim();
    const txType: TransactionType =
      rawType === 'Refund' || rawType === 'Income' ? rawType : 'Expense';

    // 3. Validate Amount
    const parsedAmount = parseRawAmount(row.Amount, txType);
    if (!parsedAmount) {
      invalidAmountsDropped++;
      quarantinedRows.push({
        rowNumber: row.rowNumber,
        Transaction_ID: row.Transaction_ID,
        Transaction_Date: row.Transaction_Date,
        Description: row.Description,
        Amount: row.Amount || '(empty)',
        Transaction_Type: row.Transaction_Type,
        reason: `Zero, negative, or non-numeric amount: "${row.Amount}"`,
        ruleApplied: 'AMOUNT_RANGE_CHECK',
      });
      continue;
    }

    // 4. Duplicate check (by Transaction_ID OR exact composite fingerprint)
    const compositeKey = `${parsedDate.iso}|${row.Description.trim().toLowerCase()}|${parsedAmount.amount}|${row.Merchant.trim().toLowerCase()}`;
    if (seenIds.has(row.Transaction_ID.trim()) || seenCompositeKeys.has(compositeKey)) {
      duplicatesRemoved++;
      quarantinedRows.push({
        rowNumber: row.rowNumber,
        Transaction_ID: row.Transaction_ID,
        Transaction_Date: row.Transaction_Date,
        Description: row.Description,
        Amount: row.Amount,
        Transaction_Type: row.Transaction_Type,
        reason: `Duplicate transaction detected (${seenIds.has(row.Transaction_ID.trim()) ? 'Transaction_ID match' : 'Composite key match'})`,
        ruleApplied: 'DEDUPLICATION_RULE',
      });
      continue;
    }
    seenIds.add(row.Transaction_ID.trim());
    seenCompositeKeys.add(compositeKey);

    if (parsedDate.format !== 'YYYY-MM-DD') {
      dateFormatsNormalized++;
    }
    if (parsedAmount.cleanedCurrency) {
      currencyStringsCleaned++;
    }
    if (isMonthEndDate(parsedDate.iso)) {
      monthEndTransactionsVerified++;
    }

    // 5. Category validation & keyword auto-categorisation
    const trimmedCategory = (row.Category || '').trim();
    const isMissingCat =
      !trimmedCategory ||
      ['NULL', 'NA', 'N/A', 'NONE', 'NAN', 'MISSING'].includes(trimmedCategory.toUpperCase()) ||
      !VALID_CATEGORIES.has(trimmedCategory);

    let finalCategory: ExpenseCategory;
    let wasAutoCategorised = false;

    if (isMissingCat) {
      const predicted = classifyExpenseKeyword(row.Description, row.Merchant);
      finalCategory = predicted;
      if (predicted === 'Uncategorised') {
        uncategorisedRetained++;
      } else {
        missingCategoriesFixed++;
        wasAutoCategorised = true;
      }
    } else {
      finalCategory = trimmedCategory as ExpenseCategory;
      if (finalCategory === 'Uncategorised') {
        uncategorisedRetained++;
      }
    }

    // 6. Payment Method validation
    const rawMethod = (row.Payment_Method || '').trim() as PaymentMethod;
    const paymentMethod: PaymentMethod = VALID_PAYMENT_METHODS.has(rawMethod) ? rawMethod : 'UPI';

    if (txType === 'Refund') refundRowsProcessed++;
    else if (txType === 'Income') incomeRowsProcessed++;
    else expenseRowsProcessed++;

    cleanedRows.push({
      Transaction_ID: row.Transaction_ID.trim(),
      User_ID: 101,
      Transaction_Date: parsedDate.iso,
      Description: row.Description.trim(),
      Amount: parsedAmount.amount,
      Transaction_Type: txType,
      Category: finalCategory,
      Payment_Method: paymentMethod,
      Merchant: row.Merchant.trim(),
      Notes: wasAutoCategorised ? 'Auto-categorised via keyword rule' : '',
      Month: parsedDate.month,
      Year: parsedDate.year,
      MonthLabel: `${MONTH_NAMES[parsedDate.month - 1]} ${parsedDate.year}`,
      wasAutoCategorised,
      wasDateNormalized: parsedDate.format !== 'YYYY-MM-DD',
      originalDateFormat: parsedDate.format,
    });
  }

  // Sort chronologically descending (newest first for UI, or ascending for CSV)
  const csvSorted = [...cleanedRows].sort((a, b) => a.Transaction_Date.localeCompare(b.Transaction_Date));

  const qualitySummary: DataQualitySummary = {
    totalRawRows: rawRows.length,
    totalCleanedRows: cleanedRows.length,
    duplicatesRemoved,
    invalidAmountsDropped,
    invalidDatesDropped,
    missingCategoriesFixed,
    uncategorisedRetained,
    dateFormatsNormalized,
    currencyStringsCleaned,
    monthEndTransactionsVerified,
    refundRowsProcessed,
    incomeRowsProcessed,
    expenseRowsProcessed,
  };

  return {
    rawRows,
    cleanedRows,
    quarantinedRows,
    qualitySummary,
    rawCsv: rawRowsToCsv(rawRows),
    cleanedCsv: cleanedRowsToCsv(csvSorted),
  };
}

export function cleanedRowsToCsv(rows: CleanedTransaction[]): string {
  const headers = [
    'Transaction_ID',
    'Transaction_Date',
    'Description',
    'Amount',
    'Transaction_Type',
    'Category',
    'Payment_Method',
    'Merchant',
    'Month',
    'Year',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    const vals = [
      r.Transaction_ID,
      r.Transaction_Date,
      r.Description,
      r.Amount.toFixed(2),
      r.Transaction_Type,
      r.Category,
      r.Payment_Method,
      r.Merchant,
      String(r.Month),
      String(r.Year),
    ];
    lines.push(
      vals
        .map((v) => (v.includes(',') || v.includes('"') ? `"${v.replace(/"/g, '""')}"` : v))
        .join(',')
    );
  }
  return lines.join('\n');
}
