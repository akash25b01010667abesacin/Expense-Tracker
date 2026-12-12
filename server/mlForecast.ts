import type {
  CategoryForecast,
  MonthlyForecastPoint,
  PredictionReport,
  TransactionRecord,
} from '../src/types/finance';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

interface MonthlyBucket {
  year: number;
  month: number;
  label: string;
  netSpend: number;
  income: number;
}

function fitLinearRegression(xs: number[], ys: number[]): { slope: number; intercept: number } {
  const n = xs.length;
  if (n === 0) return { slope: 0, intercept: 0 };
  if (n === 1) return { slope: 0, intercept: ys[0] };

  const meanX = xs.reduce((s, v) => s + v, 0) / n;
  const meanY = ys.reduce((s, v) => s + v, 0) / n;

  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    num += dx * (ys[i] - meanY);
    den += dx * dx;
  }
  const slope = den === 0 ? 0 : num / den;
  const intercept = meanY - slope * meanX;
  return { slope, intercept };
}

function computeErrors(actuals: number[], preds: number[]): { mae: number; rmse: number; r2: number } {
  const n = actuals.length;
  if (n === 0) return { mae: 0, rmse: 0, r2: 0 };

  let absSum = 0;
  let sqSum = 0;
  const meanActual = actuals.reduce((s, v) => s + v, 0) / n;
  let totalVar = 0;

  for (let i = 0; i < n; i++) {
    const err = actuals[i] - preds[i];
    absSum += Math.abs(err);
    sqSum += err * err;
    totalVar += Math.pow(actuals[i] - meanActual, 2);
  }

  const mae = absSum / n;
  const rmse = Math.sqrt(sqSum / n);
  const r2 = totalVar === 0 ? 0 : 1 - sqSum / totalVar;

  return {
    mae: Number(mae.toFixed(2)),
    rmse: Number(rmse.toFixed(2)),
    r2: Number(r2.toFixed(3)),
  };
}

/**
 * Generates an honest baseline (3-month moving average) vs OLS Linear Regression
 * forecast using the authenticated user's actual historical monthly spending.
 * Requires >= 4 distinct historical months to evaluate walk-forward accuracy.
 */
export function buildMonthlyPredictions(transactions: TransactionRecord[]): PredictionReport {
  const map = new Map<string, MonthlyBucket>();

  for (const t of transactions) {
    const key = `${t.Year}-${String(t.Month).padStart(2, '0')}`;
    const existing = map.get(key) ?? {
      year: t.Year,
      month: t.Month,
      label: `${MONTH_NAMES[t.Month - 1]} ${t.Year}`,
      netSpend: 0,
      income: 0,
    };
    if (t.Transaction_Type === 'Expense') {
      existing.netSpend += t.Amount;
    } else if (t.Transaction_Type === 'Refund') {
      existing.netSpend -= t.Amount;
    } else if (t.Transaction_Type === 'Income') {
      existing.income += t.Amount;
    }
    map.set(key, existing);
  }

  const buckets = [...map.values()]
    .map((b) => ({ ...b, netSpend: Math.max(0, Number(b.netSpend.toFixed(2))) }))
    .sort((a, b) => (a.year !== b.year ? a.year - b.year : a.month - b.month));

  const lastBucket = buckets[buckets.length - 1];
  const nextMonthNum = lastBucket ? (lastBucket.month === 12 ? 1 : lastBucket.month + 1) : 1;
  const nextYearNum = lastBucket ? (lastBucket.month === 12 ? lastBucket.year + 1 : lastBucket.year) : 2027;
  const nextMonthLabel = `${MONTH_NAMES[nextMonthNum - 1]} ${nextYearNum}`;

  if (buckets.length < 4) {
    return {
      sufficientData: false,
      monthsAvailable: buckets.length,
      minimumMonthsRequired: 4,
      nextMonthLabel,
      baselineNextMonth: 0,
      mlNextMonth: 0,
      estimatedNextMonthIncome: 0,
      estimatedFutureSavings: 0,
      metrics: null,
      series: buckets.map((b) => ({
        monthLabel: b.label,
        year: b.year,
        month: b.month,
        actualNetSpend: b.netSpend,
        baselinePredicted: null,
        mlPredicted: null,
      })),
      categoryForecasts: [],
      patternInsights: [
        `Only ${buckets.length} month(s) of historical data recorded. At least 4 distinct months are required to fit and backtest forecasting models reliably.`,
      ],
    };
  }

  // Walk-forward backtesting on historical months (starting from index 3)
  const actualEval: number[] = [];
  const baselineEval: number[] = [];
  const mlEval: number[] = [];

  const series: MonthlyForecastPoint[] = buckets.map((b, idx) => {
    if (idx < 3) {
      return {
        monthLabel: b.label,
        year: b.year,
        month: b.month,
        actualNetSpend: b.netSpend,
        baselinePredicted: null,
        mlPredicted: null,
      };
    }
    const prev3 = buckets.slice(idx - 3, idx);
    const baselinePred = Number(
      (prev3.reduce((s, p) => s + p.netSpend, 0) / prev3.length).toFixed(2)
    );

    const trainBuckets = buckets.slice(0, idx);
    const xs = trainBuckets.map((_, i) => i);
    const ys = trainBuckets.map((p) => p.netSpend);
    const { slope, intercept } = fitLinearRegression(xs, ys);
    const mlPred = Math.max(0, Number((slope * idx + intercept).toFixed(2)));

    actualEval.push(b.netSpend);
    baselineEval.push(baselinePred);
    mlEval.push(mlPred);

    return {
      monthLabel: b.label,
      year: b.year,
      month: b.month,
      actualNetSpend: b.netSpend,
      baselinePredicted: baselinePred,
      mlPredicted: mlPred,
    };
  });

  // Forecast Next Month using all available historical months
  const recent3 = buckets.slice(-3);
  const baselineNextMonth = Number(
    (recent3.reduce((s, p) => s + p.netSpend, 0) / recent3.length).toFixed(2)
  );
  const allXs = buckets.map((_, i) => i);
  const allYs = buckets.map((b) => b.netSpend);
  const fullReg = fitLinearRegression(allXs, allYs);
  const mlNextMonth = Math.max(
    0,
    Number((fullReg.slope * buckets.length + fullReg.intercept).toFixed(2))
  );

  series.push({
    monthLabel: `${nextMonthLabel} (Forecast)`,
    year: nextYearNum,
    month: nextMonthNum,
    actualNetSpend: null,
    baselinePredicted: baselineNextMonth,
    mlPredicted: mlNextMonth,
  });

  const baseErr = computeErrors(actualEval, baselineEval);
  const mlErr = computeErrors(actualEval, mlEval);

  const estimatedNextMonthIncome = Number(
    (recent3.reduce((s, b) => s + b.income, 0) / recent3.length).toFixed(2)
  );
  const estimatedFutureSavings = Number((estimatedNextMonthIncome - mlNextMonth).toFixed(2));

  // Category-wise forecasts using per-category linear trend across observed months
  const categories = new Set<string>();
  for (const t of transactions) {
    if (t.Transaction_Type !== 'Income') categories.add(t.Category);
  }

  const categoryForecasts: CategoryForecast[] = [];
  for (const cat of categories) {
    const catSeries = buckets.map((b) => {
      const catSum = transactions
        .filter(
          (t) =>
            t.Year === b.year &&
            t.Month === b.month &&
            t.Category === cat &&
            t.Transaction_Type !== 'Income'
        )
        .reduce((s, t) => s + (t.Transaction_Type === 'Refund' ? -t.Amount : t.Amount), 0);
      return Math.max(0, catSum);
    });
    const histAvg = catSeries.reduce((s, v) => s + v, 0) / catSeries.length;
    const reg = fitLinearRegression(allXs, catSeries);
    const pred = Math.max(0, Number((reg.slope * buckets.length + reg.intercept).toFixed(2)));
    const deltaPct = histAvg > 0 ? ((pred - histAvg) / histAvg) * 100 : 0;
    const trendDirection: 'up' | 'down' | 'stable' =
      deltaPct > 4 ? 'up' : deltaPct < -4 ? 'down' : 'stable';

    categoryForecasts.push({
      category: cat,
      historicalAvg: Number(histAvg.toFixed(2)),
      predictedNextMonth: pred,
      trendDirection,
      sharePct: 0,
    });
  }

  const totalCatPred = categoryForecasts.reduce((s, c) => s + c.predictedNextMonth, 0);
  for (const c of categoryForecasts) {
    c.sharePct = totalCatPred > 0 ? Number(((c.predictedNextMonth / totalCatPred) * 100).toFixed(1)) : 0;
  }
  categoryForecasts.sort((a, b) => b.predictedNextMonth - a.predictedNextMonth);

  const betterModel = mlErr.mae <= baseErr.mae ? 'Linear Regression' : '3-Month Moving Average';
  const topCat = categoryForecasts[0];
  const patternInsights = [
    `Walk-forward evaluation across ${actualEval.length} historical months shows ${betterModel} achieved lower MAE (₹${Math.min(mlErr.mae, baseErr.mae).toLocaleString('en-IN')}).`,
    topCat
      ? `${topCat.category} is projected to remain your largest category at ₹${topCat.predictedNextMonth.toLocaleString('en-IN')} (${topCat.sharePct}% of predicted spend).`
      : 'Category trend analysis ready.',
    fullReg.slope > 150
      ? `Overall monthly net spending shows an upward drift of ~₹${Math.round(fullReg.slope).toLocaleString('en-IN')}/month.`
      : fullReg.slope < -150
        ? `Overall monthly net spending is trending downward by ~₹${Math.abs(Math.round(fullReg.slope)).toLocaleString('en-IN')}/month.`
        : 'Overall monthly net spending has remained relatively steady across the observed period.',
  ];

  return {
    sufficientData: true,
    monthsAvailable: buckets.length,
    minimumMonthsRequired: 4,
    nextMonthLabel,
    baselineNextMonth,
    mlNextMonth,
    estimatedNextMonthIncome,
    estimatedFutureSavings,
    metrics: {
      baselineMae: baseErr.mae,
      baselineRmse: baseErr.rmse,
      mlMae: mlErr.mae,
      mlRmse: mlErr.rmse,
      mlR2: mlErr.r2,
      evaluationWindowMonths: actualEval.length,
    },
    series,
    categoryForecasts,
    patternInsights,
  };
}
