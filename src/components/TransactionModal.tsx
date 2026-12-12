import { useState } from 'react';
import { Camera, Loader2, Receipt, X } from 'lucide-react';
import { api } from '../services/api';
import type {
  ExpenseCategory,
  PaymentMethod,
  ReceiptScanResult,
  TransactionRecord,
  TransactionType,
} from '../types/finance';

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

export function TransactionModal({
  editingTxn,
  initialMode = 'manual',
  onClose,
  onSaved,
}: {
  editingTxn?: TransactionRecord | null;
  initialMode?: 'manual' | 'receipt';
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [tab, setTab] = useState<'manual' | 'receipt'>(editingTxn ? 'manual' : initialMode);
  const [date, setDate] = useState(
    editingTxn?.Transaction_Date || '2026-12-30'
  );
  const [merchant, setMerchant] = useState(editingTxn?.Merchant || '');
  const [description, setDescription] = useState(editingTxn?.Description || '');
  const [amount, setAmount] = useState(editingTxn ? String(editingTxn.Amount) : '');
  const [txType, setTxType] = useState<TransactionType>(
    editingTxn?.Transaction_Type || 'Expense'
  );
  const [category, setCategory] = useState<string>(editingTxn?.Category || '');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    editingTxn?.Payment_Method || 'UPI'
  );
  const [notes, setNotes] = useState(editingTxn?.Notes || '');

  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ReceiptScanResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleReceiptFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanning(true);

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Could not read selected file.'));
        reader.readAsDataURL(file);
      });

      const [header, base64Data] = dataUrl.split(',');
      const mimeMatch = /data:([^;]+);base64/.exec(header || '');
      const mimeType = mimeMatch?.[1] || file.type || 'image/jpeg';

      const res = await api.scanReceipt(base64Data, mimeType);
      const ex = res.extracted;
      setScanResult(ex);

      // Populate editable form fields for user review before saving
      setMerchant(ex.merchant);
      setDate(ex.transactionDate);
      setAmount(ex.totalAmount > 0 ? String(ex.totalAmount) : '');
      setCategory(ex.category);
      setDescription(`${ex.merchant} Receipt${ex.items.length ? ` (${ex.items.slice(0, 2).join(', ')})` : ''}`);
      setNotes(
        [
          ex.taxAmount !== null ? `Tax: ₹${ex.taxAmount}` : '',
          ex.items.length ? `Items: ${ex.items.join(', ')}` : '',
          ex.notes,
        ]
          .filter(Boolean)
          .join(' | ')
      );
      setTab('manual');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt scanning failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const numericAmt = Number(amount);
      if (!Number.isFinite(numericAmt) || numericAmt <= 0) {
        throw new Error('Amount must be greater than 0.');
      }

      if (editingTxn) {
        await api.updateTransaction(editingTxn.Transaction_ID, {
          Transaction_Date: date,
          Merchant: merchant,
          Description: description,
          Amount: numericAmt,
          Transaction_Type: txType,
          Category: category || 'Uncategorised',
          Payment_Method: paymentMethod,
          Notes: notes,
        });
        onSaved(`Updated transaction ${editingTxn.Transaction_ID}.`);
      } else {
        const res = await api.createTransaction({
          Transaction_Date: date,
          Merchant: merchant,
          Description: description,
          Amount: numericAmt,
          Transaction_Type: txType,
          Category: category,
          Payment_Method: paymentMethod,
          Notes: notes,
        });
        onSaved(
          `Saved ${res.transaction.Transaction_ID} under ${res.transaction.Category} (₹${res.transaction.Amount.toLocaleString('en-IN')}).`
        );
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transaction.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {editingTxn ? `Edit ${editingTxn.Transaction_ID}` : 'Add New Transaction'}
            </h2>
            <p className="text-xs text-slate-500">
              Enter details manually or scan a receipt image to extract fields automatically.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!editingTxn && (
          <div className="flex gap-1 border-b border-slate-200 bg-slate-50 px-6 py-2">
            <button
              type="button"
              onClick={() => setTab('manual')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'manual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Manual Entry
            </button>
            <button
              type="button"
              onClick={() => setTab('receipt')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium cursor-pointer ${
                tab === 'receipt' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              Scan Receipt (OCR)
            </button>
          </div>
        )}

        <div className="p-6 max-h-[80vh] overflow-y-auto">
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {scanResult && tab === 'manual' && (
            <div className="mb-4 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900">
              <strong>Receipt extracted:</strong> Verify merchant, date, amount, and category below before saving.
            </div>
          )}

          {tab === 'receipt' ? (
            <div className="space-y-4">
              <label className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center hover:border-blue-500 hover:bg-blue-50/30 cursor-pointer transition-colors">
                {scanning ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                    <span className="mt-3 text-xs font-semibold text-slate-800">
                      Extracting merchant, date, tax, and line items...
                    </span>
                  </>
                ) : (
                  <>
                    <Receipt className="h-8 w-8 text-slate-500" />
                    <span className="mt-3 text-xs font-semibold text-slate-800">
                      Click to upload receipt photo (PNG, JPEG, WebP)
                    </span>
                    <span className="mt-1 text-[11px] text-slate-500">
                      Extracted details open in an editable review form before saving.
                    </span>
                  </>
                )}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleReceiptFile}
                  disabled={scanning}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Date (YYYY-MM-DD)</span>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Amount (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="450.00"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Merchant</span>
                  <input
                    type="text"
                    required
                    value={merchant}
                    onChange={(e) => setMerchant(e.target.value)}
                    placeholder="Swiggy / Amazon / Apollo"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Transaction Type</span>
                  <select
                    value={txType}
                    onChange={(e) => setTxType(e.target.value as TransactionType)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="Expense">Expense</option>
                    <option value="Refund">Refund</option>
                    <option value="Income">Income</option>
                  </select>
                </label>

                <label className="block text-xs sm:col-span-2">
                  <span className="font-medium text-slate-700">Description</span>
                  <input
                    type="text"
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Lunch delivery order"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">
                    Category {editingTxn ? '' : '(Optional — auto-categorised if blank)'}
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {!editingTxn && <option value="">Auto-detect from description</option>}
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs">
                  <span className="font-medium text-slate-700">Payment Method</span>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block text-xs sm:col-span-2">
                  <span className="font-medium text-slate-700">Notes (Optional)</span>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Tax, order reference, or personal note"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-200 pt-4">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingTxn ? 'Save Changes' : 'Save Transaction'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
