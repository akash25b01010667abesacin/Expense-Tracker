import { GoogleGenAI, Type } from '@google/genai';
import type {
  BudgetEvaluationRow,
  ExpenseCategory,
  PredictionReport,
  ReceiptScanResult,
  SavingsGoal,
  TransactionRecord,
} from '../src/types/finance';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runFinancialAssistantChat(params: {
  question: string;
  userName: string;
  transactions: TransactionRecord[];
  evaluations: BudgetEvaluationRow[];
  savingsGoals: SavingsGoal[];
  prediction: PredictionReport;
}): Promise<string> {
  const ai = getGeminiClient();

  const { question, userName, transactions, evaluations, savingsGoals, prediction } = params;

  // Compute exact grounded financial summary from user's database records
  const totalExpenses = transactions
    .filter((t) => t.Transaction_Type === 'Expense')
    .reduce((s, t) => s + t.Amount, 0);
  const totalRefunds = transactions
    .filter((t) => t.Transaction_Type === 'Refund')
    .reduce((s, t) => s + t.Amount, 0);
  const totalIncome = transactions
    .filter((t) => t.Transaction_Type === 'Income')
    .reduce((s, t) => s + t.Amount, 0);
  const netSpending = Math.max(0, totalExpenses - totalRefunds);

  // Latest month summary
  const sortedDates = [...transactions].sort((a, b) =>
    b.Transaction_Date.localeCompare(a.Transaction_Date)
  );
  const latestTxn = sortedDates[0];
  const latestMonth = latestTxn?.Month ?? 12;
  const latestYear = latestTxn?.Year ?? 2026;

  const latestMonthTxns = transactions.filter(
    (t) => t.Month === latestMonth && t.Year === latestYear
  );
  const latestMonthExp = latestMonthTxns
    .filter((t) => t.Transaction_Type === 'Expense')
    .reduce((s, t) => s + t.Amount, 0);
  const latestMonthRef = latestMonthTxns
    .filter((t) => t.Transaction_Type === 'Refund')
    .reduce((s, t) => s + t.Amount, 0);
  const latestMonthInc = latestMonthTxns
    .filter((t) => t.Transaction_Type === 'Income')
    .reduce((s, t) => s + t.Amount, 0);

  // Category totals (all time)
  const catMap = new Map<string, number>();
  for (const t of transactions) {
    if (t.Transaction_Type === 'Income') continue;
    const delta = t.Transaction_Type === 'Refund' ? -t.Amount : t.Amount;
    catMap.set(t.Category, (catMap.get(t.Category) ?? 0) + delta);
  }
  const topCategories = [...catMap.entries()]
    .map(([category, net]) => ({ category, net: Math.max(0, Number(net.toFixed(2))) }))
    .sort((a, b) => b.net - a.net)
    .slice(0, 6);

  // Top 5 individual expenses
  const top5Expenses = transactions
    .filter((t) => t.Transaction_Type === 'Expense')
    .sort((a, b) => b.Amount - a.Amount)
    .slice(0, 5)
    .map((t) => ({
      date: t.Transaction_Date,
      merchant: t.Merchant,
      category: t.Category,
      amount: t.Amount,
      description: t.Description,
    }));

  const contextJson = {
    accountHolder: userName,
    currency: 'INR (₹)',
    totalTransactions: transactions.length,
    overallSummary: {
      totalIncome: Number(totalIncome.toFixed(2)),
      totalExpenses: Number(totalExpenses.toFixed(2)),
      totalRefunds: Number(totalRefunds.toFixed(2)),
      netSpending: Number(netSpending.toFixed(2)),
      netSavings: Number((totalIncome - netSpending).toFixed(2)),
    },
    latestPeriod: {
      month: latestMonth,
      year: latestYear,
      income: Number(latestMonthInc.toFixed(2)),
      netSpending: Number(Math.max(0, latestMonthExp - latestMonthRef).toFixed(2)),
      refunds: Number(latestMonthRef.toFixed(2)),
    },
    topCategoriesAllTime: topCategories,
    top5Expenses,
    latestMonthBudgetStatus: evaluations.map((e) => ({
      category: e.category,
      budgetLimit: e.budgetLimit,
      actualNetSpend: e.actualNetSpend,
      utilisationPct: e.utilisationPct,
      status: e.status,
      breachAmount: e.breachAmount,
    })),
    savingsGoals: savingsGoals.map((g) => ({
      title: g.title,
      currentAmount: g.currentAmount,
      targetAmount: g.targetAmount,
      targetDate: g.targetDate,
    })),
    mlPrediction: prediction.sufficientData
      ? {
          nextMonthLabel: prediction.nextMonthLabel,
          mlPredictedSpend: prediction.mlNextMonth,
          baselinePredictedSpend: prediction.baselineNextMonth,
          estimatedFutureSavings: prediction.estimatedFutureSavings,
        }
      : { note: 'Insufficient historical months (< 4) for ML forecast.' },
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: [
      `Authenticated User Financial Snapshot (JSON):\n${JSON.stringify(contextJson, null, 2)}`,
      `User Question: ${question}`,
    ].join('\n\n'),
    config: {
      systemInstruction:
        'You are a careful Personal Financial Assistant inside FinLedger. Answer ONLY using the verified financial records provided in the JSON snapshot. Format currency in INR (₹) with commas. Never invent transactions, balances, or percentages. If a metric is missing or insufficient data is present, state that clearly. Keep recommendations practical, concise, and end with a brief note that suggestions are informational and not guaranteed financial outcomes.',
    },
  });

  return (response.text ?? 'Unable to generate a response right now.').trim();
}

const ALLOWED_CATEGORIES: ExpenseCategory[] = [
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
];

export async function extractReceiptWithGemini(params: {
  base64Data: string;
  mimeType: string;
}): Promise<ReceiptScanResult> {
  const ai = getGeminiClient();

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.base64Data,
          },
        },
        {
          text:
            'Extract receipt fields accurately from this image. Return merchant name, ISO transaction date (YYYY-MM-DD, fallback to today if unreadable), total amount as a positive number, tax amount if shown (or null), best matching category from [Food, Shopping, Transportation, Rent, Electricity, Healthcare, Education, Entertainment, Groceries, Travel, Others, Uncategorised], purchased line items, and concise notes.',
        },
      ],
    },
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          merchant: { type: Type.STRING },
          transactionDate: { type: Type.STRING },
          totalAmount: { type: Type.NUMBER },
          taxAmount: { type: Type.NUMBER, nullable: true },
          category: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          notes: { type: Type.STRING },
        },
        required: ['merchant', 'transactionDate', 'totalAmount', 'category', 'items', 'notes'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Partial<ReceiptScanResult>;
  const safeCat = ALLOWED_CATEGORIES.includes(parsed.category as ExpenseCategory)
    ? (parsed.category as ExpenseCategory)
    : 'Uncategorised';

  return {
    merchant: (parsed.merchant || 'Unknown Merchant').trim(),
    transactionDate: /^\d{4}-\d{2}-\d{2}$/.test(parsed.transactionDate || '')
      ? parsed.transactionDate!
      : new Date().toISOString().slice(0, 10),
    totalAmount:
      typeof parsed.totalAmount === 'number' && parsed.totalAmount > 0
        ? Number(parsed.totalAmount.toFixed(2))
        : 0,
    taxAmount:
      typeof parsed.taxAmount === 'number' && parsed.taxAmount >= 0
        ? Number(parsed.taxAmount.toFixed(2))
        : null,
    category: safeCat,
    items: Array.isArray(parsed.items) ? parsed.items.map(String) : [],
    notes: (parsed.notes || 'Extracted from uploaded receipt').trim(),
  };
}
