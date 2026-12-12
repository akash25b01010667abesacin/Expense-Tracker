import { useState } from 'react';
import { Play, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import type {
  ExpenseCategory,
  PaymentMethod,
  RecurrenceFrequency,
  RecurringTransaction,
} from '../types/finance';
import { formatInr } from '../utils/formatters';
import { SupabaseSetupCard } from '../components/SupabaseSetupCard';

const CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Electricity',
  'Others',
  'Entertainment',
  'Food',
  'Groceries',
  'Transportation',
  'Healthcare',
  'Education',
  'Shopping',
  'Travel',
];

const METHODS: PaymentMethod[] = ['UPI', 'Net Banking', 'Credit Card', 'Debit Card', 'Wallet', 'Cash'];

export function SettingsPage({
  recurring,
  onRefresh,
  onToast,
}: {
  recurring: RecurringTransaction[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const { user, updateProfile } = useAuth();
  const [fullName, setFullName] = useState(user?.fullName || '');
  const [currencyCode, setCurrencyCode] = useState(user?.currencyCode || 'INR');
  const [savingProfile, setSavingProfile] = useState(false);

  // Recurring form
  const [showRecForm, setShowRecForm] = useState(false);
  const [recDesc, setRecDesc] = useState('');
  const [recMerch, setRecMerch] = useState('');
  const [recAmt, setRecAmt] = useState('');
  const [recCat, setRecCat] = useState<ExpenseCategory>('Rent');
  const [recMethod, setRecMethod] = useState<PaymentMethod>('UPI');
  const [recFreq, setRecFreq] = useState<RecurrenceFrequency>('Monthly');
  const [recDue, setRecDue] = useState('2027-01-05');

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await updateProfile(fullName, currencyCode);
      onToast('Profile settings saved.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddRecurring = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createRecurring({
        description: recDesc,
        merchant: recMerch,
        amount: Number(recAmt),
        transactionType: 'Expense',
        category: recCat,
        paymentMethod: recMethod,
        frequency: recFreq,
        nextDueDate: recDue,
      });
      setShowRecForm(false);
      setRecDesc('');
      setRecMerch('');
      setRecAmt('');
      await onRefresh();
      onToast('Recurring transaction schedule added.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to create recurring rule.');
    }
  };

  const handleRunRecurring = async (id: number) => {
    try {
      const res = await api.runRecurring(id);
      await onRefresh();
      onToast(
        `Posted ${res.transaction.Transaction_ID} (₹${res.transaction.Amount}) and advanced next due date to ${res.recurring.nextDueDate}.`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Duplicate or execution error.');
    }
  };

  const handleDeleteRecurring = async (id: number) => {
    try {
      await api.deleteRecurring(id);
      await onRefresh();
      onToast('Deleted recurring schedule.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete schedule.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Account Settings &amp; Recurring Transactions
        </h1>
        <p className="text-xs text-slate-500">
          Manage your user profile, Supabase cloud storage connection, and recurring bills with duplicate protection.
        </p>
      </div>

      {/* Supabase Status & Schema Card */}
      <SupabaseSetupCard onVerified={onRefresh} onToast={onToast} />

      {/* Profile Card */}
      <form
        onSubmit={handleProfileSave}
        className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 max-w-2xl"
      >
        <h2 className="text-sm font-semibold text-slate-900">User Profile</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block text-xs sm:col-span-2">
            <span className="font-medium text-slate-700">Full Name</span>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900"
            />
          </label>
          <label className="block text-xs">
            <span className="font-medium text-slate-700">Default Currency</span>
            <select
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value as typeof currencyCode)}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900"
            >
              <option value="INR">INR (₹)</option>
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
            </select>
          </label>
        </div>
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs text-slate-500">
            Email: <strong className="text-slate-700">{user?.email}</strong>
          </span>
          <button
            type="submit"
            disabled={savingProfile}
            className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
          >
            {savingProfile ? 'Saving...' : 'Save Profile'}
          </button>
        </div>
      </form>

      {/* Recurring Transactions */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Recurring Expenses &amp; Subscriptions ({recurring.length})
            </h2>
            <p className="text-xs text-slate-500">
              Post scheduled entries safely—duplicate posts for the same due date are automatically blocked.
            </p>
          </div>
          <button
            onClick={() => setShowRecForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Recurring Schedule
          </button>
        </div>

        {showRecForm && (
          <form
            onSubmit={handleAddRecurring}
            className="grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3 lg:grid-cols-6"
          >
            <input
              type="text"
              required
              value={recDesc}
              onChange={(e) => setRecDesc(e.target.value)}
              placeholder="Description (e.g. Wi-Fi Bill)"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs lg:col-span-2"
            />
            <input
              type="text"
              required
              value={recMerch}
              onChange={(e) => setRecMerch(e.target.value)}
              placeholder="Merchant"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            />
            <input
              type="number"
              min={1}
              required
              value={recAmt}
              onChange={(e) => setRecAmt(e.target.value)}
              placeholder="Amount (₹)"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
            <select
              value={recCat}
              onChange={(e) => setRecCat(e.target.value as ExpenseCategory)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              value={recFreq}
              onChange={(e) => setRecFreq(e.target.value as RecurrenceFrequency)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="Daily">Daily</option>
              <option value="Weekly">Weekly</option>
              <option value="Monthly">Monthly</option>
              <option value="Yearly">Yearly</option>
            </select>
            <select
              value={recMethod}
              onChange={(e) => setRecMethod(e.target.value as PaymentMethod)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
            >
              {METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
            <input
              type="date"
              required
              value={recDue}
              onChange={(e) => setRecDue(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              Save Schedule
            </button>
          </form>
        )}

        {recurring.length === 0 ? (
          <p className="text-xs text-slate-500">No recurring transactions configured yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3 font-medium">Description &amp; Merchant</th>
                  <th className="py-2 pr-3 font-medium">Frequency</th>
                  <th className="py-2 pr-3 font-medium">Category</th>
                  <th className="py-2 pr-3 font-medium">Next Due</th>
                  <th className="py-2 pr-3 font-medium">Last Posted</th>
                  <th className="py-2 pr-3 font-medium text-right">Amount</th>
                  <th className="py-2 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recurring.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-slate-900">{r.description}</div>
                      <div className="text-[11px] text-slate-500">{r.merchant} · {r.paymentMethod}</div>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{r.frequency}</td>
                    <td className="py-2.5 pr-3 text-slate-700">{r.category}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-800">{r.nextDueDate}</td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-500">
                      {r.lastExecutedDate || '—'}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {formatInr(r.amount)}
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleRunRecurring(r.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:bg-slate-100 cursor-pointer"
                        >
                          <Play className="h-3 w-3 text-emerald-600" />
                          Post Due
                        </button>
                        <button
                          onClick={() => handleDeleteRecurring(r.id)}
                          title="Delete schedule"
                          className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer"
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
        )}
      </div>
    </div>
  );
}
