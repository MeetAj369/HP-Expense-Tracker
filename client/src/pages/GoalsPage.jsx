import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, Target, CheckCircle2, Sparkles, Share2 } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { formatDisplayMoney } from '../utils/format';
import { haptic } from '../utils/haptics';
import { shareGoalMilestone } from '../utils/shareMilestone';

export default function GoalsPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';
  const cachedGoals = getCachedUrl(cacheScope, '/api/goals');

  const [goals, setGoals] = useState(() => cachedGoals?.items || []);
  const [totalSaved, setTotalSaved] = useState(() => cachedGoals?.totalSaved || 0);
  const [totalTarget, setTotalTarget] = useState(() => cachedGoals?.totalTarget || 0);
  const [loading, setLoading] = useState(() => !cachedGoals);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [color, setColor] = useState('#059669');
  const [saving, setSaving] = useState(false);

  const [depositTarget, setDepositTarget] = useState(null);
  const [depositAmt, setDepositAmt] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadGoals = useCallback(async () => {
    const cached = getCachedUrl(cacheScope, '/api/goals');
    if (!cached) setLoading(true);
    try {
      const res = await apiFetch('/api/goals');
      if (res.data) setCachedUrl(cacheScope, '/api/goals', res.data);
      setGoals(res.data?.items || []);
      setTotalSaved(res.data?.totalSaved || 0);
      setTotalTarget(res.data?.totalTarget || 0);
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load goals');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, toast]);

  useEffect(() => {
    loadGoals();
  }, [loadGoals]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim() || Number(targetAmount) <= 0) return toast.error('Goal name & target amount required');
    setSaving(true);
    try {
      await apiFetch('/api/goals', {
        method: 'POST',
        body: {
          name: name.trim(),
          targetAmount: Number(targetAmount),
          currentAmount: Number(currentAmount) || 0,
          targetDate: targetDate || null,
          color,
          icon: 'piggy-bank',
        },
      });
      toast.success('Savings goal created');
      setName('');
      setTargetAmount('');
      setCurrentAmount('');
      setTargetDate('');
      setShowAdd(false);
      loadGoals();
    } catch (err) {
      toast.error(err.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleContribute = async (e) => {
    e.preventDefault();
    if (!depositTarget || Number(depositAmt) <= 0) return;
    setSaving(true);
    try {
      await apiFetch(`/api/goals/${depositTarget._id}/contribute`, {
        method: 'POST',
        body: { amount: Number(depositAmt) },
      });
      toast.success('Savings added!');
      haptic.success();
      setDepositTarget(null);
      setDepositAmt('');
      loadGoals();
    } catch (err) {
      toast.error(err.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/api/goals/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Goal deleted');
      setDeleteTarget(null);
      loadGoals();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  const handleShareMilestone = async (goal, pct) => {
    haptic.tap();
    const res = await shareGoalMilestone(goal, {
      userName: user?.name || '',
      currency,
      pct,
    });
    if (res.method === 'share') {
      haptic.success();
      toast.success('Milestone card shared!');
    } else if (res.method === 'download') {
      haptic.success();
      toast.success('Milestone card downloaded & caption copied!');
    } else if (res.method === 'copy') {
      toast.success('Milestone summary copied!');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Savings Goals</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Fund milestones intentionally — {formatDisplayMoney(totalSaved, currency, privacyMode)} saved toward {formatDisplayMoney(totalTarget, currency, privacyMode)}.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          New Goal
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h2 className="font-display font-bold text-base">Create Savings Goal</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Goal name (e.g. Emergency Fund)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
            <input
              required
              type="number"
              min="1"
              value={targetAmount}
              onChange={(e) => setTargetAmount(e.target.value)}
              placeholder="Target amount (₹)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
            <input
              type="number"
              min="0"
              value={currentAmount}
              onChange={(e) => setCurrentAmount(e.target.value)}
              placeholder="Initial deposit (₹)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
            <input
              type="date"
              value={targetDate}
              onChange={(e) => setTargetDate(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {['#059669', '#4c6fff', '#f59e0b', '#ec4899', '#8b5cf6'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  className={`w-6 h-6 rounded-full border-2 ${color === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                {saving ? 'Saving...' : 'Create Goal'}
              </button>
            </div>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-44 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60" />)}
        </div>
      ) : goals.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <Target className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
          <p className="font-semibold text-sm">No savings goals yet</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
            const done = g.currentAmount >= g.targetAmount;
            const handleShareMilestone = async (goal, pct) => {
    haptic.tap();
    const res = await shareGoalMilestone(goal, {
      userName: user?.name || '',
      currency,
      pct,
    });
    if (res.method === 'share') {
      haptic.success();
      toast.success('Milestone card shared!');
    } else if (res.method === 'download') {
      haptic.success();
      toast.success('Milestone card downloaded & caption copied!');
    } else if (res.method === 'copy') {
      toast.success('Milestone summary copied!');
    }
  };

  return (
              <div key={g._id} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-start justify-between gap-2 mb-4">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${g.color || '#059669'}20`, color: g.color || '#059669' }}
                      >
                        <DynamicIcon name={g.icon || 'piggy-bank'} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{g.name}</div>
                        <div className="text-[11px] text-zinc-400">
                          {g.targetDate ? `Target ${new Date(g.targetDate).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}` : 'Flexible timeline'}
                        </div>
                      </div>
                    </div>
                    {done ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3 h-3" /> Achieved!
                      </span>
                    ) : pct >= 50 ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                        <Sparkles className="w-3 h-3" /> {pct}% Milestone
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-end justify-between mb-2">
                    <div>
                      <div className="text-[11px] text-zinc-400">Saved</div>
                      <div className="font-display font-bold text-xl tabular-nums" style={{ color: g.color || '#059669' }}>
                        {formatDisplayMoney(g.currentAmount, currency, privacyMode)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-zinc-400">Target</div>
                      <div className="font-semibold text-sm tabular-nums">{formatDisplayMoney(g.targetAmount, currency, privacyMode)}</div>
                    </div>
                  </div>

                  <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden mb-1.5">
                    <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: g.color || '#059669' }} />
                  </div>
                  <div className="flex justify-between text-xs text-zinc-500">
                    <span>{done ? 'Milestone completed!' : `${formatDisplayMoney(g.targetAmount - g.currentAmount, currency, privacyMode)} to go`}</span>
                    <span className="font-bold" style={{ color: g.color || '#059669' }}>{pct}%</span>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDepositTarget(g);
                      setDepositAmt('2000');
                    }}
                    className="flex-1 py-2 rounded-xl hp-accent-soft hover:opacity-90 text-xs font-semibold transition"
                  >
                    + Add Savings
                  </button>
                  <button
                    type="button"
                    onClick={() => handleShareMilestone(g, pct)}
                    title="Share goal milestone card"
                    aria-label={`Share ${g.name} milestone`}
                    className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-500 hover:text-emerald-600 hover:border-emerald-500/40 transition"
                  >
                    <Share2 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(g)}
                    className="p-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-zinc-400 hover:text-rose-500"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Deposit Bottom Sheet Modal */}
      {depositTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setDepositTarget(null)}
        >
          <form
            onSubmit={handleContribute}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121217] border-t sm:border border-zinc-200 dark:border-zinc-800 p-5 pb-safe space-y-4 shadow-2xl hp-sheet-in"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />
            <h3 className="font-display font-bold text-base">Add Savings to {depositTarget.name}</h3>
            <div className="flex gap-2">
              {['500', '1000', '2000', '5000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDepositAmt(preset)}
                  className="flex-1 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 text-xs font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700 transition tabular-nums"
                >
                  +{preset}
                </button>
              ))}
            </div>
            <input
              type="number"
              required
              autoFocus
              min="1"
              value={depositAmt}
              onChange={(e) => setDepositAmt(e.target.value)}
              placeholder="Amount"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-base font-bold tabular-nums"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDepositTarget(null)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl hp-accent-btn text-xs font-semibold">
                {saving ? 'Adding...' : 'Deposit'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete goal?"
        message={`Remove "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
