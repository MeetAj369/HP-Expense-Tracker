import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2, PieChart } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, getCachedUrl, setCachedData, setCachedUrl } from '../utils/metaCache';
import { formatDisplayMoney } from '../utils/format';

export default function BudgetsPage() {
  const { user, refreshUser } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';

  const now = new Date();
  const [month] = useState(now.getMonth() + 1);
  const [year] = useState(now.getFullYear());
  const budgetUrl = `/api/budgets?month=${month}&year=${year}`;
  const cachedBudgets = getCachedUrl(cacheScope, budgetUrl);
  const cachedCats = (getCachedData(cacheScope, 'tx_meta')?.categories || []).filter((c) => c.type === 'expense' || c.type === 'both');

  const [budgets, setBudgets] = useState(() => cachedBudgets?.items || []);
  const [categories, setCategories] = useState(() => cachedCats);
  const [loading, setLoading] = useState(() => !cachedBudgets);
  const [showForm, setShowForm] = useState(false);

  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [alertThreshold, setAlertThreshold] = useState('80');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadData = useCallback(async () => {
    const cached = getCachedUrl(cacheScope, budgetUrl);
    if (!cached) setLoading(true);
    try {
      const [bRes, cRes] = await Promise.all([
        apiFetch(budgetUrl),
        apiFetch('/api/categories'),
      ]);
      if (bRes.data) setCachedUrl(cacheScope, budgetUrl, bRes.data);
      setBudgets(bRes.data?.items || []);
      const expCats = (cRes.data || []).filter((c) => c.type === 'expense' || c.type === 'both');
      setCategories(expCats);
      const prevMeta = getCachedData(cacheScope, 'tx_meta') || {};
      if (cRes.data) setCachedData(cacheScope, 'tx_meta', { ...prevMeta, categories: cRes.data });
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load budgets');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, budgetUrl, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!Number(amount) || Number(amount) <= 0) return toast.error('Enter a positive budget limit');
    setSaving(true);
    try {
      await apiFetch('/api/budgets', {
        method: 'POST',
        body: {
          categoryId: categoryId || null,
          amount: Number(amount),
          month,
          year,
          alertThreshold: Number(alertThreshold) || 80,
        },
      });
      toast.success('Budget saved');
      setAmount('');
      setCategoryId('');
      setShowForm(false);
      await loadData();
      await refreshUser();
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
      await apiFetch(`/api/budgets/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Budget deleted');
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  const monthLabel = now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Budgets</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Control {monthLabel} spending with automatic 80% &amp; 100% threshold alerts.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          Set Budget
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleSave} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h2 className="font-display font-bold text-base">Set Monthly / Category Cap</h2>
          <div className="grid sm:grid-cols-3 gap-3">
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              <option value="">Overall Monthly Budget</option>
              {categories.map((c) => (
                <option key={c._id} value={c._id}>{c.name}</option>
              ))}
            </select>
            <input
              type="number"
              required
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Monthly limit (₹)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
            <input
              type="number"
              min="10"
              max="100"
              value={alertThreshold}
              onChange={(e) => setAlertThreshold(e.target.value)}
              placeholder="Alert at % (e.g. 80)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
              {saving ? 'Saving...' : 'Save Budget'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-40 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60" />)}
        </div>
      ) : budgets.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <PieChart className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
          <p className="font-semibold text-sm">No budgets set for {monthLabel}</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {budgets.map((b) => {
            const over = b.spent > b.limit;
            const warn = !over && b.pct >= (b.alertThreshold || 80);
            const barColor = over ? 'bg-rose-500' : warn ? 'bg-amber-500' : 'bg-emerald-600';
            return (
              <div
                key={b._id}
                className={`rounded-3xl bg-white dark:bg-[#121217] border p-5 ${
                  b.isOverall ? 'border-emerald-500/40 sm:col-span-2 lg:col-span-1' : 'border-zinc-200 dark:border-zinc-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2 mb-4">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-2xl flex items-center justify-center text-white"
                      style={{ backgroundColor: b.categoryId?.color || '#059669' }}
                    >
                      <DynamicIcon name={b.categoryId?.icon || 'pie-chart'} className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="font-bold text-sm">{b.categoryId?.name || 'Overall Monthly Budget'}</div>
                      <div className="text-[11px] text-zinc-400">{monthLabel}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => setDeleteTarget(b)} className="p-1.5 text-zinc-400 hover:text-rose-500">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-end justify-between mb-2">
                  <div>
                    <div className="text-[11px] text-zinc-400">Spent</div>
                    <div className={`font-display font-bold text-xl tabular-nums ${over ? 'text-rose-600 dark:text-rose-400' : ''}`}>
                      {formatDisplayMoney(b.spent, currency, privacyMode)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-400">Cap</div>
                    <div className="font-semibold text-sm tabular-nums">{formatDisplayMoney(b.limit, currency, privacyMode)}</div>
                  </div>
                </div>

                <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden mb-2">
                  <div className={`h-full rounded-full transition-all duration-500 ${barColor}`} style={{ width: `${Math.min(100, b.pct)}%` }} />
                </div>

                <div className="flex justify-between text-xs">
                  <span className={over ? 'text-rose-500 font-semibold' : warn ? 'text-amber-600 font-semibold' : 'text-zinc-500'}>
                    {over
                      ? `Over by ${formatDisplayMoney(b.spent - b.limit, currency, privacyMode)}`
                      : `${formatDisplayMoney(b.remaining, currency, privacyMode)} left`}
                  </span>
                  <span className="font-bold tabular-nums">{b.pct}%</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete budget?"
        message="Remove this monthly spending cap?"
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
