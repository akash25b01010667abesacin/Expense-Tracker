import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api } from '../services/api';
import type { SavingsGoal } from '../types/finance';
import { formatInr } from '../utils/formatters';

export function SavingsGoalsPage({
  goals,
  onRefresh,
  onToast,
}: {
  goals: SavingsGoal[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
}) {
  const [showCreate, setShowCreate] = useState(false);
  const [editingGoal, setEditingGoal] = useState<SavingsGoal | null>(null);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('2027-06-30');

  const [contribGoalId, setContribGoalId] = useState<number | null>(null);
  const [contribAmount, setContribAmount] = useState('');
  const [contribNote, setContribNote] = useState('');

  const openCreate = () => {
    setEditingGoal(null);
    setTitle('');
    setTargetAmount('');
    setCurrentAmount('0');
    setTargetDate('2027-06-30');
    setShowCreate(true);
  };

  const openEdit = (g: SavingsGoal) => {
    setEditingGoal(g);
    setTitle(g.title);
    setTargetAmount(String(g.targetAmount));
    setTargetDate(g.targetDate);
    setShowCreate(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingGoal) {
        await api.updateSavingsGoal(editingGoal.id, {
          title,
          targetAmount: Number(targetAmount),
          targetDate,
        });
        onToast(`Updated savings goal "${title}".`);
      } else {
        await api.createSavingsGoal({
          title,
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount) || 0,
          targetDate,
        });
        onToast(`Created savings goal "${title}".`);
      }
      setShowCreate(false);
      await onRefresh();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save goal.');
    }
  };

  const handleDeleteGoal = async (id: number, goalTitle: string) => {
    try {
      await api.deleteSavingsGoal(id);
      await onRefresh();
      onToast(`Deleted savings goal "${goalTitle}".`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to delete goal.');
    }
  };

  const handleAddContribution = async (e: React.FormEvent, goalId: number) => {
    e.preventDefault();
    try {
      await api.addSavingsContribution(goalId, {
        amount: Number(contribAmount),
        note: contribNote || 'Contribution',
      });
      setContribGoalId(null);
      setContribAmount('');
      setContribNote('');
      await onRefresh();
      onToast('Added savings contribution.');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add contribution.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">Savings Goals Tracker</h1>
          <p className="text-xs text-slate-500">
            Create financial targets, log deposits, and track completion progress.
          </p>
        </div>

        <button
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          New Savings Goal
        </button>
      </div>

      {showCreate && (
        <form
          onSubmit={handleSaveGoal}
          className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="text-sm font-semibold text-slate-900">
            {editingGoal ? `Edit "${editingGoal.title}"` : 'Create New Savings Goal'}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Goal Title</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Buy a Laptop"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Target Amount (₹)</span>
              <input
                type="number"
                min={1}
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
                placeholder="70000"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </label>
            {!editingGoal && (
              <label className="block text-xs">
                <span className="font-medium text-slate-700">Starting Savings (₹)</span>
                <input
                  type="number"
                  min={0}
                  value={currentAmount}
                  onChange={(e) => setCurrentAmount(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
                />
              </label>
            )}
            <label className="block text-xs">
              <span className="font-medium text-slate-700">Target Date</span>
              <input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-xs"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreate(false)}
              className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 cursor-pointer"
            >
              {editingGoal ? 'Update Goal' : 'Create Goal'}
            </button>
          </div>
        </form>
      )}

      {goals.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-xs text-slate-500">
          No savings goals yet. Click &ldquo;New Savings Goal&rdquo; to create your first target.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {goals.map((g) => {
            const pct = Math.min(100, Number(((g.currentAmount / g.targetAmount) * 100).toFixed(1)));
            const remaining = Math.max(0, g.targetAmount - g.currentAmount);

            return (
              <div key={g.id} className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900">{g.title}</h2>
                      <div className="text-xs text-slate-500 font-mono">Target Date: {g.targetDate}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEdit(g)}
                        title="Edit goal"
                        className="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-blue-700 cursor-pointer"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteGoal(g.id, g.title)}
                        title="Delete goal"
                        className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2">
                    <div className="flex justify-between text-xs font-mono tabular-nums">
                      <span className="font-semibold text-emerald-700">
                        Saved: {formatInr(g.currentAmount)}
                      </span>
                      <span className="text-slate-600">Target: {formatInr(g.targetAmount)}</span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-600 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 font-mono tabular-nums">
                      <span>{pct}% complete</span>
                      <span>Remaining: {formatInr(remaining)}</span>
                    </div>
                  </div>
                </div>

                {contribGoalId === g.id ? (
                  <form
                    onSubmit={(e) => handleAddContribution(e, g.id)}
                    className="space-y-2 border-t border-slate-100 pt-3"
                  >
                    <input
                      type="number"
                      min={1}
                      required
                      value={contribAmount}
                      onChange={(e) => setContribAmount(e.target.value)}
                      placeholder="Amount (₹)"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 font-mono text-xs"
                    />
                    <input
                      type="text"
                      value={contribNote}
                      onChange={(e) => setContribNote(e.target.value)}
                      placeholder="Note (e.g. Monthly surplus)"
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="flex-1 rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        Deposit
                      </button>
                      <button
                        type="button"
                        onClick={() => setContribGoalId(null)}
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs text-slate-600 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="border-t border-slate-100 pt-3 space-y-2">
                    <button
                      onClick={() => setContribGoalId(g.id)}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                    >
                      + Add Contribution
                    </button>
                    {g.contributions.length > 0 && (
                      <div className="text-[11px] text-slate-500">
                        Latest: {formatInr(g.contributions[0].amount)} on {g.contributions[0].date}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
