import { RawTransactionRow } from '../types/finance';

// Deterministic PRNG (Mulberry32) so dataset is 100% reproducible across sessions and exports
function createRng(seed: number) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface MerchantTemplate {
  merchant: string;
  description: string;
  category: string;
  minAmt: number;
  maxAmt: number;
  methods: string[];
}

const EXPENSE_TEMPLATES: MerchantTemplate[] = [
  // Food
  { merchant: 'Swiggy', description: 'Swiggy Food Order', category: 'Food', minAmt: 180, maxAmt: 720, methods: ['UPI', 'Credit Card', 'Wallet'] },
  { merchant: 'Zomato', description: 'Zomato Dinner Delivery', category: 'Food', minAmt: 210, maxAmt: 890, methods: ['UPI', 'Credit Card'] },
  { merchant: 'Starbucks', description: 'Starbucks Coffee Roasters', category: 'Food', minAmt: 280, maxAmt: 620, methods: ['Credit Card', 'UPI'] },
  { merchant: 'Haldirams', description: 'Haldirams Lunch Outlet', category: 'Food', minAmt: 150, maxAmt: 540, methods: ['UPI', 'Cash'] },
  { merchant: 'Chai Point', description: 'Chai Point Snacks & Tea', category: 'Food', minAmt: 95, maxAmt: 290, methods: ['UPI', 'Wallet'] },

  // Groceries
  { merchant: 'Blinkit', description: 'Blinkit Instant Grocery', category: 'Groceries', minAmt: 220, maxAmt: 1450, methods: ['UPI', 'Credit Card'] },
  { merchant: 'Zepto', description: 'Zepto Fresh Produce & Milk', category: 'Groceries', minAmt: 190, maxAmt: 1180, methods: ['UPI', 'Wallet'] },
  { merchant: 'BigBasket', description: 'BigBasket Monthly Ration', category: 'Groceries', minAmt: 950, maxAmt: 3400, methods: ['Credit Card', 'UPI', 'Net Banking'] },
  { merchant: 'DMart', description: 'DMart Supermarket Bill', category: 'Groceries', minAmt: 750, maxAmt: 2850, methods: ['Debit Card', 'UPI'] },

  // Shopping
  { merchant: 'Amazon India', description: 'Amazon Marketplace Order', category: 'Shopping', minAmt: 499, maxAmt: 5400, methods: ['Credit Card', 'UPI', 'Net Banking'] },
  { merchant: 'Flipkart', description: 'Flipkart Electronics & Home', category: 'Shopping', minAmt: 599, maxAmt: 4800, methods: ['Credit Card', 'Debit Card'] },
  { merchant: 'Myntra', description: 'Myntra Apparel Purchase', category: 'Shopping', minAmt: 799, maxAmt: 3600, methods: ['Credit Card', 'UPI'] },

  // Transportation
  { merchant: 'Uber India', description: 'Uber Auto & Cab Ride', category: 'Transportation', minAmt: 110, maxAmt: 580, methods: ['UPI', 'Wallet', 'Credit Card'] },
  { merchant: 'Ola Cabs', description: 'Ola Prime Commute', category: 'Transportation', minAmt: 130, maxAmt: 620, methods: ['UPI', 'Wallet'] },
  { merchant: 'Delhi Metro', description: 'Metro Smart Card Recharge', category: 'Transportation', minAmt: 200, maxAmt: 800, methods: ['UPI', 'Debit Card'] },
  { merchant: 'Indian Oil', description: 'Indian Oil Petrol Pump', category: 'Transportation', minAmt: 500, maxAmt: 2400, methods: ['Credit Card', 'UPI'] },

  // Rent
  { merchant: 'Prestige Homes', description: 'Monthly House Rent NEFT', category: 'Rent', minAmt: 14500, maxAmt: 14500, methods: ['Net Banking', 'UPI'] },

  // Electricity
  { merchant: 'Tata Power', description: 'Tata Power Electricity Bill', category: 'Electricity', minAmt: 1350, maxAmt: 3100, methods: ['UPI', 'Net Banking'] },

  // Healthcare
  { merchant: 'Apollo Pharmacy', description: 'Apollo Pharmacy Medicines', category: 'Healthcare', minAmt: 240, maxAmt: 1850, methods: ['UPI', 'Debit Card'] },
  { merchant: 'Tata 1mg', description: '1mg Lab Diagnostics & Meds', category: 'Healthcare', minAmt: 450, maxAmt: 2600, methods: ['Credit Card', 'UPI'] },

  // Education
  { merchant: 'Coursera', description: 'Coursera Data Engineering Course', category: 'Education', minAmt: 1200, maxAmt: 3200, methods: ['Credit Card'] },
  { merchant: 'Udemy', description: 'Udemy Oracle PL/SQL Bootcamp', category: 'Education', minAmt: 499, maxAmt: 1299, methods: ['Debit Card', 'UPI'] },
  { merchant: 'Crossword Books', description: 'Crossword Technical Books', category: 'Education', minAmt: 380, maxAmt: 1450, methods: ['UPI', 'Credit Card'] },

  // Entertainment
  { merchant: 'BookMyShow', description: 'BookMyShow IMAX Tickets', category: 'Entertainment', minAmt: 350, maxAmt: 1250, methods: ['Credit Card', 'UPI'] },
  { merchant: 'Netflix', description: 'Netflix Monthly Subscription', category: 'Entertainment', minAmt: 649, maxAmt: 649, methods: ['Credit Card'] },
  { merchant: 'Spotify', description: 'Spotify Premium Plan', category: 'Entertainment', minAmt: 119, maxAmt: 119, methods: ['UPI'] },

  // Travel
  { merchant: 'IRCTC', description: 'IRCTC Express Train Booking', category: 'Travel', minAmt: 750, maxAmt: 2800, methods: ['UPI', 'Net Banking'] },
  { merchant: 'IndiGo', description: 'IndiGo Domestic Flight Ticket', category: 'Travel', minAmt: 3400, maxAmt: 7800, methods: ['Credit Card', 'Net Banking'] },
  { merchant: 'MakeMyTrip', description: 'MakeMyTrip Hotel Stay', category: 'Travel', minAmt: 2200, maxAmt: 6500, methods: ['Credit Card'] },

  // Others
  { merchant: 'Airtel', description: 'Airtel Fiber Broadband & Mobile', category: 'Others', minAmt: 799, maxAmt: 1199, methods: ['UPI', 'Net Banking'] },
  { merchant: 'Urban Company', description: 'Urban Company Home Service', category: 'Others', minAmt: 499, maxAmt: 1650, methods: ['UPI', 'Credit Card'] },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate();
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

function formatDateVariant(year: number, month: number, day: number, variant: number): string {
  const yyyy = `${year}`;
  const mm = pad2(month);
  const dd = pad2(day);
  const mon = MONTHS_SHORT[month - 1];
  switch (variant % 4) {
    case 0:
      return `${yyyy}-${mm}-${dd}`; // ISO
    case 1:
      return `${dd}/${mm}/${yyyy}`; // DD/MM/YYYY (Indian/UK banking export)
    case 2:
      return `${dd}-${mon}-${yyyy}`; // DD-Mon-YYYY (Oracle default NLS_DATE_FORMAT)
    default:
      return `${yyyy}/${mm}/${dd}`; // YYYY/MM/DD
  }
}

export function generateRawDataset(): RawTransactionRow[] {
  const rng = createRng(20260401);
  const rows: RawTransactionRow[] = [];
  let seq = 1001;

  const year = 2026;

  // Generate 12 months of rich realistic transactions (~52 per month = ~624 base rows)
  for (let month = 1; month <= 12; month++) {
    const maxDay = daysInMonth(year, month);

    // 1. Monthly Salary Income (1st of each month)
    rows.push({
      rowNumber: rows.length + 1,
      Transaction_ID: `TXN-${seq++}`,
      Transaction_Date: formatDateVariant(year, month, 1, month),
      Description: 'Monthly Salary Credit - TechCorp India Pvt Ltd',
      Amount: '75000',
      Transaction_Type: 'Income',
      Category: 'Others',
      Payment_Method: 'Net Banking',
      Merchant: 'TechCorp Payroll',
      Month: `${month}`,
      Year: `${year}`,
    });

    // 2. Freelance / Dividend Income in select months
    if (month % 2 === 0) {
      rows.push({
        rowNumber: rows.length + 1,
        Transaction_ID: `TXN-${seq++}`,
        Transaction_Date: formatDateVariant(year, month, 14, month + 1),
        Description: 'Freelance Analytics Consulting Credit',
        Amount: `${Math.round(8000 + rng() * 6500)}`,
        Transaction_Type: 'Income',
        Category: 'Others',
        Payment_Method: 'Net Banking',
        Merchant: 'Client Remittance',
        Month: `${month}`,
        Year: `${year}`,
      });
    }

    // 3. Fixed Monthly Rent (3rd of each month)
    rows.push({
      rowNumber: rows.length + 1,
      Transaction_ID: `TXN-${seq++}`,
      Transaction_Date: formatDateVariant(year, month, 3, month),
      Description: 'Monthly Apartment Rent Transfer',
      Amount: '14500',
      Transaction_Type: 'Expense',
      Category: 'Rent',
      Payment_Method: 'Net Banking',
      Merchant: 'Prestige Homes',
      Month: `${month}`,
      Year: `${year}`,
    });

    // 4. Fixed Monthly Electricity Bill (10th of each month)
    rows.push({
      rowNumber: rows.length + 1,
      Transaction_ID: `TXN-${seq++}`,
      Transaction_Date: formatDateVariant(year, month, 10, month + 2),
      Description: 'Tata Power Monthly Electricity Bill',
      Amount: `${Math.round(1450 + rng() * 1400)}`,
      Transaction_Type: 'Expense',
      Category: 'Electricity',
      Payment_Method: 'UPI',
      Merchant: 'Tata Power',
      Month: `${month}`,
      Year: `${year}`,
    });

    // 5. Variable daily expenses (~43 per month)
    const variablePool = EXPENSE_TEMPLATES.filter(
      (t) => t.category !== 'Rent' && t.category !== 'Electricity'
    );

    // Ensure realistic Food spend in Dec 2026 hits exactly ~6,200 net (or slightly above 5,000) for clear showcase
    if (month === 12) {
      const decFoodEntries = [
        { day: 2, merchant: 'Swiggy', desc: 'Swiggy Lunch Combo', amt: 1450, method: 'UPI' },
        { day: 7, merchant: 'Zomato', desc: 'Zomato Weekend Dinner', amt: 1850, method: 'Credit Card' },
        { day: 15, merchant: 'Starbucks', desc: 'Starbucks Coffee & Sandwich', amt: 920, method: 'UPI' },
        { day: 21, merchant: 'Haldirams', desc: 'Haldirams Family Meal', amt: 1380, method: 'UPI' },
        { day: 28, merchant: 'Swiggy', desc: 'Swiggy Late Night Order', amt: 950, method: 'Credit Card' },
        // Refund of 350 -> Gross 6550 - 350 = 6200 exact net food spend!
      ];
      for (const f of decFoodEntries) {
        rows.push({
          rowNumber: rows.length + 1,
          Transaction_ID: `TXN-${seq++}`,
          Transaction_Date: formatDateVariant(year, 12, f.day, seq),
          Description: f.desc,
          Amount: `${f.amt}`,
          Transaction_Type: 'Expense',
          Category: 'Food',
          Payment_Method: f.method,
          Merchant: f.merchant,
          Month: '12',
          Year: '2026',
        });
      }
      rows.push({
        rowNumber: rows.length + 1,
        Transaction_ID: `TXN-${seq++}`,
        Transaction_Date: '2026-12-29',
        Description: 'Swiggy Partial Item Refund',
        Amount: '350',
        Transaction_Type: 'Refund',
        Category: 'Food',
        Payment_Method: 'UPI',
        Merchant: 'Swiggy',
        Month: '12',
        Year: '2026',
      });
    }

    const numExpenses = month === 12 ? 38 : 44;
    for (let i = 0; i < numExpenses; i++) {
      let tpl = variablePool[Math.floor(rng() * variablePool.length)];
      if (month === 12 && tpl.category === 'Food') {
        // Keep Dec food exact to 6,200 net so prompt example matches cleanly!
        tpl = variablePool.find((t) => t.category === 'Groceries')!;
      }

      const day = i === numExpenses - 1 ? maxDay : Math.max(1, Math.min(maxDay, Math.floor(1 + rng() * maxDay)));
      const amountNum = Math.round(tpl.minAmt + rng() * (tpl.maxAmt - tpl.minAmt));
      const method = tpl.methods[Math.floor(rng() * tpl.methods.length)];

      // Inject realistic data-quality anomalies selectively
      const roll = rng();
      let rawCategory = tpl.category;
      let rawDesc = tpl.description;
      let rawMerchant = tpl.merchant;
      let rawAmount = `${amountNum}`;
      let anomalyTag: string | undefined;

      if (roll < 0.032) {
        // Missing category, but merchant/description contains keyword so Python auto-categorises!
        rawCategory = rng() < 0.5 ? '' : 'NULL';
        anomalyTag = 'missing_category_auto';
      } else if (roll >= 0.032 && roll < 0.052) {
        // Uncategorised ambiguous vendor
        rawCategory = rng() < 0.5 ? '' : 'N/A';
        rawMerchant = 'POS Terminal Vendor';
        rawDesc = `POS TERMINAL TXN REF ${Math.floor(1000 + rng() * 8999)}`;
        anomalyTag = 'uncategorised_vendor';
      } else if (roll >= 0.052 && roll < 0.072) {
        // Currency symbol & comma formatting in raw CSV
        rawAmount = `₹${amountNum.toLocaleString('en-IN')}.00`;
        anomalyTag = 'currency_formatted_amount';
      }

      rows.push({
        rowNumber: rows.length + 1,
        Transaction_ID: `TXN-${seq++}`,
        Transaction_Date: formatDateVariant(year, month, day, i + month),
        Description: rawDesc,
        Amount: rawAmount,
        Transaction_Type: 'Expense',
        Category: rawCategory,
        Payment_Method: method,
        Merchant: rawMerchant,
        Month: rng() < 0.05 ? '' : `${month}`, // occasional missing Month column in raw data
        Year: rng() < 0.05 ? '' : `${year}`,
        anomalyTag,
      });

      // Month-end explicit boundary tag
      if (day === maxDay) {
        rows[rows.length - 1].anomalyTag = rows[rows.length - 1].anomalyTag || 'month_end_boundary';
      }
    }

    // 6. Monthly Refunds (2 per month, except Dec which already got Food refund)
    const refundCount = month === 12 ? 1 : 2;
    for (let r = 0; r < refundCount; r++) {
      const refundPairs = [
        { merchant: 'Amazon India', desc: 'Amazon Order Return Refund', cat: 'Shopping', amt: 1299 },
        { merchant: 'Myntra', desc: 'Myntra Size Exchange Refund', cat: 'Shopping', amt: 1499 },
        { merchant: 'Swiggy', desc: 'Swiggy Cancelled Order Refund', cat: 'Food', amt: 290 },
        { merchant: 'IRCTC', desc: 'IRCTC Ticket Cancellation Refund', cat: 'Travel', amt: 840 },
      ];
      const pick = refundPairs[(month + r) % refundPairs.length];
      rows.push({
        rowNumber: rows.length + 1,
        Transaction_ID: `TXN-${seq++}`,
        Transaction_Date: formatDateVariant(year, month, Math.min(maxDay, 18 + r * 5), r + month),
        Description: pick.desc,
        Amount: r === 0 && month % 3 === 0 ? `-${pick.amt}` : `${pick.amt}`, // some raw refunds appear negative in bank exports
        Transaction_Type: 'Refund',
        Category: pick.cat,
        Payment_Method: 'UPI',
        Merchant: pick.merchant,
        Month: `${month}`,
        Year: `${year}`,
        anomalyTag: 'refund_entry',
      });
    }
  }

  // Inject deterministic Duplicate Records (16 exact duplicate rows)
  const duplicateIndices = [12, 45, 88, 120, 165, 210, 255, 298, 340, 385, 422, 468, 510, 545, 580, 610];
  for (const idx of duplicateIndices) {
    if (rows[idx]) {
      rows.push({
        ...rows[idx],
        rowNumber: rows.length + 1,
        anomalyTag: 'duplicate_record',
      });
    }
  }

  // Inject deterministic Invalid Amount Records (12 rows)
  const invalidAmountEntries: Array<Partial<RawTransactionRow>> = [
    { Transaction_Date: '2026-01-19', Description: 'Failed UPI Test Charge', Amount: '0', Transaction_Type: 'Expense', Category: 'Others', Merchant: 'Test Merchant', Payment_Method: 'UPI' },
    { Transaction_Date: '2026-02-11', Description: 'Corrupted POS Amount', Amount: '-450', Transaction_Type: 'Expense', Category: 'Shopping', Merchant: 'Reliance Trends', Payment_Method: 'Debit Card' },
    { Transaction_Date: '2026-03-22', Description: 'Missing Amount Export', Amount: '', Transaction_Type: 'Expense', Category: 'Food', Merchant: 'Zomato', Payment_Method: 'UPI' },
    { Transaction_Date: '2026-04-14', Description: 'Non-Numeric Amount String', Amount: 'INVALID', Transaction_Type: 'Expense', Category: 'Travel', Merchant: 'IRCTC', Payment_Method: 'Net Banking' },
    { Transaction_Date: '2026-05-08', Description: 'Zero Rupee Auth Hold', Amount: '0.00', Transaction_Type: 'Expense', Category: 'Entertainment', Merchant: 'Netflix', Payment_Method: 'Credit Card' },
    { Transaction_Date: '2026-06-17', Description: 'Negative Expense Glitch', Amount: '-1200', Transaction_Type: 'Expense', Category: 'Groceries', Merchant: 'BigBasket', Payment_Method: 'UPI' },
    { Transaction_Date: '2026-07-24', Description: 'NaN CSV Cell', Amount: 'NaN', Transaction_Type: 'Expense', Category: 'Food', Merchant: 'Swiggy', Payment_Method: 'Wallet' },
    { Transaction_Date: '2026-08-09', Description: 'Zero Balance Check', Amount: '0', Transaction_Type: 'Expense', Category: 'Others', Merchant: 'ATM Check', Payment_Method: 'Debit Card' },
    { Transaction_Date: '2026-09-16', Description: 'Negative Misc Debit', Amount: '-85', Transaction_Type: 'Expense', Category: 'Transportation', Merchant: 'Uber India', Payment_Method: 'UPI' },
    { Transaction_Date: '2026-10-21', Description: 'Null Amount Field', Amount: 'NULL', Transaction_Type: 'Expense', Category: 'Healthcare', Merchant: 'Apollo Pharmacy', Payment_Method: 'UPI' },
    { Transaction_Date: '2026-11-12', Description: 'Zero Reversal Entry', Amount: '0', Transaction_Type: 'Refund', Category: 'Shopping', Merchant: 'Amazon India', Payment_Method: 'Credit Card' },
    { Transaction_Date: '2026-12-05', Description: 'Negative Expense Test', Amount: '-320', Transaction_Type: 'Expense', Category: 'Food', Merchant: 'Zomato', Payment_Method: 'UPI' },
  ];

  for (const bad of invalidAmountEntries) {
    rows.push({
      rowNumber: rows.length + 1,
      Transaction_ID: `TXN-${seq++}`,
      Transaction_Date: bad.Transaction_Date!,
      Description: bad.Description!,
      Amount: bad.Amount!,
      Transaction_Type: bad.Transaction_Type!,
      Category: bad.Category!,
      Payment_Method: bad.Payment_Method!,
      Merchant: bad.Merchant!,
      Month: bad.Transaction_Date!.slice(5, 7),
      Year: '2026',
      anomalyTag: 'invalid_amount',
    });
  }

  // Inject deterministic Invalid Date Records (8 rows)
  const invalidDates = [
    { date: '2026-02-30', desc: 'Invalid Leap Day Swiggy Order', amt: '410', cat: 'Food', merch: 'Swiggy' },
    { date: '2026-13-05', desc: 'Invalid Month 13 Entry', amt: '890', cat: 'Shopping', merch: 'Flipkart' },
    { date: 'INVALID_DATE', desc: 'Corrupted Date Header Row', amt: '550', cat: 'Transportation', merch: 'Uber India' },
    { date: '', desc: 'Missing Transaction Date', amt: '320', cat: 'Food', merch: 'Zomato' },
    { date: '31/04/2026', desc: 'April 31 Non-Existent Day', amt: '1150', cat: 'Groceries', merch: 'Blinkit' },
    { date: '2026-00-15', desc: 'Zero Month Anomaly', amt: '650', cat: 'Others', merch: 'Airtel' },
    { date: 'TBD', desc: 'Pending Settlement Placeholder', amt: '2400', cat: 'Travel', merch: 'IndiGo' },
    { date: '99-99-2026', desc: 'Malformed Date String', amt: '499', cat: 'Education', merch: 'Udemy' },
  ];

  for (const d of invalidDates) {
    rows.push({
      rowNumber: rows.length + 1,
      Transaction_ID: `TXN-${seq++}`,
      Transaction_Date: d.date,
      Description: d.desc,
      Amount: d.amt,
      Transaction_Type: 'Expense',
      Category: d.cat,
      Payment_Method: 'UPI',
      Merchant: d.merch,
      Month: '',
      Year: '',
      anomalyTag: 'invalid_date',
    });
  }

  // Re-number sequentially
  return rows.map((r, i) => ({ ...r, rowNumber: i + 1 }));
}

function escapeCsvCell(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function rawRowsToCsv(rows: RawTransactionRow[]): string {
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
    lines.push(
      [
        r.Transaction_ID,
        r.Transaction_Date,
        r.Description,
        r.Amount,
        r.Transaction_Type,
        r.Category,
        r.Payment_Method,
        r.Merchant,
        r.Month,
        r.Year,
      ]
        .map((v) => escapeCsvCell(v ?? ''))
        .join(',')
    );
  }
  return lines.join('\n');
}
