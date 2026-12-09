import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Tv, CheckCircle2, Pause, Play, Calendar } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { formatDisplayMoney } from '../utils/format';

export default function SubscriptionsPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';
  const subsUrl = '/api/subscriptions?kind=subscription';
  const cachedSubs = getCachedUrl(cacheScope, subsUrl);

  const [subs, setSubs] = useState(() => cachedSubs?.items || []);
  const [summary, setSummary] = useState(() => cachedSubs?.summary || { activeSubsMonthly: 0, dueSoonCount: 0 });
  const [loading, setLoading] = useState(() => !cachedSubs);

  const loadSubs = useCallback(async () => {
    const cached = getCachedUrl(cacheScope, subsUrl);
    if (!cached) setLoading(true);
    try {
      const res = await apiFetch(subsUrl);
      if (res.data) setCachedUrl(cacheScope, subsUrl, res.data);
      setSubs(res.data?.items || []);
      setSummary(res.data?.summary || { activeSubsMonthly: 0, dueSoonCount: 0 });
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load subscriptions');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, toast]);

  useEffect(() => {
    loadSubs();
  }, [loadSubs]);

  const toggleSub = async (id) => {
    try {
      const res = await apiFetch(`/api/subscriptions/${id}/toggle`, { method: 'PATCH', body: {} });
      toast.success(res.message);
      loadSubs();
    } catch (err) {
      toast.error(err.message || 'Failed');
    }
  };

  const activeCount = subs.filter((s) => s.isActive).length;
  const yearlyTotal = summary.activeSubsMonthly * 12;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Subscriptions</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Track Netflix, Spotify, fiber, cloud &amp; membership renewals before they surprise you.
          </p>
        </div>
        <Link
          to="/fixed/edit?kind=subscription"
          className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold transition"
        >
          <Plus className="w-4 h-4" />
          Add Subscription
        </Link>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
          <div className="text-xs text-zinc-500 truncate">Monthly Spend</div>
          <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">{formatDisplayMoney(summary.activeSubsMonthly, currency, privacyMode)}</div>
        </div>
        <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
          <div className="text-xs text-zinc-500 truncate">Yearly Reality Check</div>
          <div className="font-display font-bold text-lg sm:text-2xl text-rose-600 dark:text-rose-400 tabular-nums mt-1 truncate">{formatDisplayMoney(yearlyTotal, currency, privacyMode)}</div>
        </div>
        <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
          <div className="text-xs text-zinc-500 truncate">Active Plans</div>
          <div className="font-display font-bold text-lg sm:text-2xl text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 truncate">{activeCount}</div>
        </div>
        <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
          <div className="text-xs text-zinc-500 truncate">Total Tracked</div>
          <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">{subs.length}</div>
        </div>
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-44 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60" />)}
        </div>
      ) : subs.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <Tv className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
          <p className="font-semibold text-sm">No subscriptions yet</p>
          <p className="text-xs text-zinc-500 mt-1">Add streaming, gym, or SaaS plans to track annual costs.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subs.map((s) => {
            const daysLeft = Math.max(0, Math.ceil((new Date(s.nextDate) - Date.now()) / 86400000));
            return (
              <div
                key={s._id}
                className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between"
                style={{ borderLeftWidth: 4, borderLeftColor: s.isActive ? s.color || '#059669' : '#71717a' }}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <Link to={`/fixed/edit/${s._id}`} className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: `${s.color || '#059669'}20`, color: s.color || '#059669' }}
                      >
                        <DynamicIcon name={s.icon || 'tv'} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{s.title}</div>
                        <span className="text-[11px] font-medium text-zinc-400 capitalize">{s.frequency}</span>
                      </div>
                    </Link>

                    {!s.isActive ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-200 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400">
                        Paused
                      </span>
                    ) : daysLeft <= 7 ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-300">
                        {daysLeft === 0 ? 'Due today' : `In ${daysLeft}d`}
                      </span>
                    ) : null}
                  </div>

                  <div className="flex items-end justify-between my-3">
                    <div>
                      <div className="font-display font-extrabold text-2xl tabular-nums">
                        {formatDisplayMoney(s.amount, currency, privacyMode)}
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        ≈ {formatDisplayMoney(s.monthlyEquivalent, currency, privacyMode)}/mo
                      </div>
                    </div>
                    <div className="text-right text-xs text-zinc-500">
                      <div className="inline-flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        <span>{new Date(s.nextDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => toggleSub(s._id)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
                  >
                    {s.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {s.isActive ? 'Pause' : 'Resume'}
                  </button>
                  {s.isRecordedThisCycle ? (
                    <span className="flex-1 inline-flex items-center justify-center gap-1 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Recorded
                    </span>
                  ) : (
                    <Link
                      to={`/add?recurring=${s._id}&date=${new Date(s.nextDate).toISOString().slice(0, 10)}`}
                      className="flex-1 inline-flex items-center justify-center py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
                    >
                      Record
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
