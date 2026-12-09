import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, CheckCircle2, Repeat } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { formatDisplayMoney, formatRelativeDateLabel } from '../utils/format';

export default function FixedPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';
  const cachedFixed = getCachedUrl(cacheScope, '/api/recurring');

  const [items, setItems] = useState(() => cachedFixed?.items || []);
  const [upcoming30Days, setUpcoming30Days] = useState(() => cachedFixed?.upcoming30Days || []);
  const [summary, setSummary] = useState(() => cachedFixed?.summary || { estimatedMonthlyCommitment: 0, activeExpensesCount: 0 });
  const [loading, setLoading] = useState(() => !cachedFixed);

  const loadFixed = useCallback(async () => {
    const cached = getCachedUrl(cacheScope, '/api/recurring');
    if (!cached) setLoading(true);
    try {
      const res = await apiFetch('/api/recurring');
      if (res.data) setCachedUrl(cacheScope, '/api/recurring', res.data);
      setItems(res.data?.items || []);
      setUpcoming30Days(res.data?.upcoming30Days || []);
      setSummary(res.data?.summary || { estimatedMonthlyCommitment: 0, activeExpensesCount: 0 });
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load fixed expenses');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, toast]);

  useEffect(() => {
    loadFixed();
  }, [loadFixed]);

  const handleToggle = async (id) => {
    try {
      const res = await apiFetch(`/api/recurring/${id}/toggle`, { method: 'PATCH', body: {} });
      toast.success(res.message);
      loadFixed();
    } catch (err) {
      toast.error(err.message || 'Failed to update status');
    }
  };

  const ordinalDay = (n) => {
    const num = Number(n) || 1;
    const s = ['th', 'st', 'nd', 'rd'];
    const v = num % 100;
    return num + (s[(v - 20) % 10] || s[v] || s[0]);
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Fixed expenses</h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Plan SIPs, EMIs, rent, salary &amp; bills — record due items in 1 tap.
        </p>
      </div>

      {/* Estimated Monthly Commitment Card */}
      <div className="rounded-3xl bg-white dark:bg-[#121217] hp-hero-surface border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs">
        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Estimated monthly commitment</div>
        <div className="font-display text-3xl font-extrabold tabular-nums mt-1">
          {formatDisplayMoney(summary.estimatedMonthlyCommitment, currency, privacyMode)}
        </div>
        <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-1.5">
          {summary.activeExpensesCount} active &middot; weekly, quarterly and yearly items are averaged per month
        </div>
      </div>

      <Link
        to="/fixed/edit"
        className="w-full py-3.5 rounded-2xl hp-accent-btn font-semibold text-sm flex items-center justify-center gap-2 transition"
      >
        <Plus className="w-5 h-5" />
        Add fixed expense
      </Link>

      {/* Next 30 Days */}
      {upcoming30Days.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">Next 30 days</h2>
          <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {upcoming30Days.map((item) => (
              <div key={item._id} className="p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: item.categoryId?.color || item.color || '#059669' }}
                  >
                    <DynamicIcon name={item.categoryId?.icon || item.icon} className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{item.title}</div>
                    <div className="text-xs text-zinc-500">
                      {formatRelativeDateLabel(item.nextDate) === 'Today'
                        ? 'Due today'
                        : `Due ${formatRelativeDateLabel(item.nextDate)}`}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-sm font-bold tabular-nums">
                    {item.type === 'income' ? '+' : ''}
                    {formatDisplayMoney(item.amount, currency, privacyMode)}
                  </span>
                  {item.isRecordedThisCycle ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Recorded
                    </span>
                  ) : (
                    <Link
                      to={`/add?recurring=${item._id}&date=${new Date(item.nextDate).toISOString().slice(0, 10)}`}
                      className="px-3 py-1.5 rounded-xl border border-emerald-600/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600 hover:text-white text-xs font-semibold transition"
                    >
                      Record
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* All Items */}
      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">All items</h2>
        {loading ? (
          <div className="h-32 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60 animate-pulse" />
        ) : items.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-8 text-center">
            <Repeat className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
            <p className="font-semibold text-sm">No fixed expenses yet</p>
            <p className="text-xs text-zinc-500 mt-1">
              Add SIPs, EMIs, rent, insurance or subscriptions to see your monthly commitment.
            </p>
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
            {items.map((item) => {
              const cadence =
                item.frequency === 'monthly'
                  ? `Monthly on the ${ordinalDay(item.paymentDay)}`
                  : item.frequency.charAt(0).toUpperCase() + item.frequency.slice(1);
              return (
                <div key={item._id} className="p-4 flex items-center justify-between gap-3">
                  <Link to={`/fixed/edit/${item._id}`} className="flex items-center gap-3 min-w-0 flex-1">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 ${
                        !item.isActive ? 'opacity-45 grayscale' : ''
                      }`}
                      style={{ backgroundColor: item.categoryId?.color || item.color || '#059669' }}
                    >
                      <DynamicIcon name={item.categoryId?.icon || item.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-semibold truncate ${!item.isActive ? 'text-zinc-400 line-through' : ''}`}>
                          {item.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-500 capitalize">
                          {item.kind}
                        </span>
                      </div>
                      <div className="text-xs text-zinc-500 truncate">
                        {cadence} &middot; next {formatRelativeDateLabel(item.nextDate)}
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className={`text-sm font-bold tabular-nums ${item.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : ''}`}>
                      {item.type === 'income' ? '+' : ''}
                      {formatDisplayMoney(item.amount, currency, privacyMode)}
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={item.isActive}
                      aria-label={`${item.title} active`}
                      onClick={() => handleToggle(item._id)}
                      className={`w-11 h-6 rounded-full p-0.5 transition ${
                        item.isActive ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          item.isActive ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
