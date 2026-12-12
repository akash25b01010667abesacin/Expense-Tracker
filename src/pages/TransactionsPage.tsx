import { useMemo, useState } from 'react';
import {
  Camera,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../services/api';
import type {
  ExpenseCategory,
  PaymentMethod,
  TransactionRecord,
} from '../types/finance';
import { downloadTextFile, formatInr } from '../utils/formatters';

const CATEGORIES: ExpenseCategory[] = [
  'Food',
  'Groceries',
  'Shopping',
  'Transportation',
  'Rent',
  'Electricity',
  'Healthcare',
  'Education',
  'Entertainment',
  'Travel',
  'Others',
  'Uncategorised',
];

const PAYMENT_METHODS: PaymentMethod[] = [
  'UPI',
  'Credit Card',
  'Debit Card',
  'Net Banking',
  'Cash',
  'Wallet',
];

export function TransactionsPage({
  transactions,
  initialSearch = '',
  onAddNew,
  onScanReceipt,
  onEdit,
  onRefresh,
  onToast,
}: {
  transactions: TransactionRecord[];
  initialSearch?: string;
  onAddNew: () => void;
  onScanReceipt: () => void;
  onEdit: (txn: TransactionRecord) => void;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [search, setSearch] = useState(initialSearch);
  const [catFilter, setCatFilter] = useState('ALL');
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (catFilter !== 'ALL' && t.Category !== catFilter) return false;
      if (methodFilter !== 'ALL' && t.Payment_Method !== methodFilter) return false;
      if (typeFilter !== 'ALL' && t.Transaction_Type !== typeFilter) return false;
      if (startDate && t.Transaction_Date < startDate) return false;
      if (endDate && t.Transaction_Date > endDate) return false;
      if (
        q &&
        !t.Description.toLowerCase().includes(q) &&
        !t.Merchant.toLowerCase().includes(q) &&
        !t.Transaction_ID.toLowerCase().includes(q) &&
        !(t.Notes || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [transactions, search, catFilter, methodFilter, typeFilter, startDate, endDate]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    try {
      await api.deleteTransaction(id);
      await onRefresh();
      onToast(`Deleted transaction ${id}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete transaction.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleQuickCategoryUpdate = async (txn: TransactionRecord, nextCat: string) => {
    try {
      await api.updateTransaction(txn.Transaction_ID, { Category: nextCat });
      await onRefresh();
      onToast(`Recategorised ${txn.Transaction_ID} to ${nextCat}.`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update category.');
    }
  };

  const handleExportCsv = () => {
    const header =
      'Transaction_ID,User_ID,Transaction_Date,Description,Amount,Transaction_Type,Category,Payment_Method,Merchant,Notes,Month,Year';
    const lines = filtered.map((r) =>
      [
        r.Transaction_ID,
        r.User_ID,
        r.Transaction_Date,
        r.Description,
        r.Amount.toFixed(2),
        r.Transaction_Type,
        r.Category,
        r.Payment_Method,
        r.Merchant,
        r.Notes || '',
        r.Month,
        r.Year,
      ]
        .map((v) => {
          const s = String(v);
          return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    );
    downloadTextFile('transactions_export.csv', [header, ...lines].join('\n'), 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Transaction Management
          </h1>
          <p className="text-xs text-slate-500">
            {filtered.length} matching records · Supports manual category correction, OCR receipts, and CSV export.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onAddNew}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Transaction
          </button>
          <button
            onClick={onScanReceipt}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="h-3.5 w-3.5" />
            Scan Receipt
          </button>
          <button
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ID, merchant, description, or notes..."
            className="w-full rounded-lg border border-slate-200 pl-8 pr-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
          />
        </div>

        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          aria-label="Filter by payment method"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Methods</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          aria-label="Filter by type"
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700"
        >
          <option value="ALL">All Types</option>
          <option value="Expense">Expense</option>
          <option value="Refund">Refund</option>
          <option value="Income">Income</option>
        </select>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-label="Start date"
            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-[11px] text-slate-700"
          />
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            aria-label="End date"
            className="w-full rounded-lg border border-slate-200 px-2 py-1.5 font-mono text-[11px] text-slate-700"
          />
        </div>
      </div>

      {transactions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-medium text-slate-700">No transactions recorded yet.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button
              onClick={onAddNew}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add First Transaction
            </button>
            <button
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                try {
                  const res = await api.seedSampleTransactions();
                  await onRefresh();
                  onToast(`Imported ${res.importedCount} sample 2026 transactions.`);
                } finally {
                  setSeeding(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" />
              {seeding ? 'Importing...' : 'Load Sample 2026 Dataset'}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 font-medium">ID</th>
                  <th className="py-2.5 px-3 font-medium">Date</th>
                  <th className="py-2.5 px-3 font-medium">Merchant &amp; Description</th>
                  <th className="py-2.5 px-3 font-medium">Category (Editable)</th>
                  <th className="py-2.5 px-3 font-medium">Payment</th>
                  <th className="py-2.5 px-3 font-medium">Type</th>
                  <th className="py-2.5 px-3 font-medium text-right">Amount</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.slice(0, 150).map((t) => (
                  <tr key={t.Transaction_ID} className="hover:bg-slate-50">
                    <td className="py-2 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {t.Transaction_ID}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {t.Transaction_Date}
                    </td>
                    <td className="py-2 px-3 max-w-xs">
                      <div className="font-semibold text-slate-900 truncate">{t.Merchant}</div>
                      <div className="text-[11px] text-slate-500 truncate">{t.Description}</div>
                      {t.Notes && (
                        <div className="text-[10px] text-slate-400 truncate">{t.Notes}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <select
                        value={t.Category}
                        onChange={(e) => handleQuickCategoryUpdate(t, e.target.value)}
                        aria-label={`Category for ${t.Transaction_ID}`}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-800 focus:border-blue-600 focus:outline-none"
                      >
                        {CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-3 text-slate-600 whitespace-nowrap">{t.Payment_Method}</td>
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span
                        className={`font-medium ${
                          t.Transaction_Type === 'Income' || t.Transaction_Type === 'Refund'
                            ? 'text-emerald-700'
                            : 'text-slate-700'
                        }`}
                      >
                        {t.Transaction_Type}
                      </span>
                    </td>
                    <td
                      className={`py-2 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        t.Transaction_Type === 'Income' || t.Transaction_Type === 'Refund'
                          ? 'text-emerald-600'
                          : 'text-red-600'
                      }`}
                    >
                      {t.Transaction_Type === 'Expense' ? '-' : '+'}
                      {formatInr(t.Amount, true)}
                    </td>
                    <td className="py-2 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          onClick={() => onEdit(t)}
                          title="Edit transaction"
                          className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(t.Transaction_ID)}
                          disabled={deletingId === t.Transaction_ID}
                          title="Delete transaction"
                          className="rounded p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-700 disabled:opacity-50 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filtered.length > 150 && (
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-2 text-xs text-slate-500">
              Showing first 150 of {filtered.length} matching records. Use Export CSV for full download.
            </div>
          )}
        </div>
      )}
    </div>
  );
}
