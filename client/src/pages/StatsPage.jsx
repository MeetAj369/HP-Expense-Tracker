import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PaymentMethodVisual from '../components/PaymentMethodVisual';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { useDeviceType } from '../utils/device';
import { formatDisplayMoney } from '../utils/format';

export default function StatsPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const isMobileView = useDeviceType() === 'mobile';
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';

  const now = new Date();
  const [cursor, setCursor] = useState({ year: now.getFullYear(), month: now.getMonth() + 1 });
  const initialStatsUrl = `/api/analytics/stats?year=${now.getFullYear()}&month=${now.getMonth() + 1}`;
  const initialCachedStats = getCachedUrl(cacheScope, initialStatsUrl);
  const [stats, setStats] = useState(() => initialCachedStats);
  const [loading, setLoading] = useState(() => !initialCachedStats);

  const isCurrentOrFutureMonth =
    cursor.year > now.getFullYear() ||
    (cursor.year === now.getFullYear() && cursor.month >= now.getMonth() + 1);

  useEffect(() => {
    const reqUrl = `/api/analytics/stats?year=${cursor.year}&month=${cursor.month}`;
    const cached = getCachedUrl(cacheScope, reqUrl);
    if (cached) {
      setStats(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    apiFetch(reqUrl)
      .then((res) => {
        if (res.data) {
          setStats(res.data);
          setCachedUrl(cacheScope, reqUrl, res.data);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cacheScope, cursor]);

  const stepMonth = (delta) => {
    setCursor((prev) => {
      const d = new Date(prev.year, prev.month - 1 + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() + 1 };
    });
  };

  const maxDaily = stats?.dailySpending?.reduce((m, d) => Math.max(m, d.amount), 0) || 0;

  return (
    <div className="space-y-5 max-w-3xl mx-auto">
      <div className="flex items-center justify-between">
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Statistics</h1>
        <Link to="/settings" className={`p-2 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${isMobileView ? '' : 'lg:hidden'}`}>
          <Settings className="w-5 h-5" />
        </Link>
      </div>

      {/* Month Switcher */}
      <div className="flex items-center justify-between px-4 py-3 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
        <button
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label="Previous month"
          className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <span className="font-display font-bold text-sm sm:text-base">{stats?.monthLabel || `${cursor.month}/${cursor.year}`}</span>
        <button
          type="button"
          disabled={isCurrentOrFutureMonth}
          onClick={() => stepMonth(1)}
          aria-label="Next month"
          className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 disabled:opacity-30"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {loading && !stats ? (
        <div className="h-44 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60 animate-pulse" />
      ) : stats && stats.expenseCount === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <p className="font-semibold text-sm">No expenses in {stats.monthLabel}</p>
          <p className="text-xs text-zinc-500 mt-1">Record an expense or switch months to inspect spending trends.</p>
        </div>
      ) : (
        stats && (
          <>
            {/* Total Spending + Budget Used Cards */}
            <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-zinc-500">Total spending</div>
                <div className="font-display font-extrabold text-3xl tabular-nums mt-1">
                  {formatDisplayMoney(stats.totalSpending, currency, privacyMode)}
                </div>
              </div>
              <div className="text-right text-xs text-zinc-500 tabular-nums space-y-1">
                <div>{stats.expenseCount} expenses</div>
                <div className="font-semibold text-zinc-700 dark:text-zinc-300">~{formatDisplayMoney(stats.avgDailySpend, currency, privacyMode)}/day</div>
              </div>
            </div>

            {stats.budgetLimit > 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <div className="flex items-center justify-between text-xs font-semibold mb-2">
                  <span>Budget used</span>
                  <span className="tabular-nums">{stats.budgetUsedPct}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${stats.budgetUsedPct >= 100 ? 'bg-rose-500' : 'bg-emerald-600'}`}
                    style={{ width: `${Math.min(100, stats.budgetUsedPct)}%` }}
                  />
                </div>
                <div className="text-xs text-zinc-500 mt-2 tabular-nums">
                  {formatDisplayMoney(stats.totalSpending, currency, privacyMode)} of {formatDisplayMoney(stats.budgetLimit, currency, privacyMode)} &middot;{' '}
                  {stats.budgetLeft >= 0
                    ? `${formatDisplayMoney(stats.budgetLeft, currency, privacyMode)} left`
                    : `${formatDisplayMoney(Math.abs(stats.budgetLeft), currency, privacyMode)} over`}
                </div>
              </div>
            )}

            {/* By Category Proportional Bars */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">By category</h2>
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
                {stats.byCategory.map((cat) => (
                  <div key={cat._id}>
                    <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                      <span>
                        {cat.name} <span className="text-zinc-400 font-normal">{cat.pct}%</span>
                      </span>
                      <span className="tabular-nums">{formatDisplayMoney(cat.total, currency, privacyMode)}</span>
                    </div>
                    <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.max(3, cat.pct)}%`, backgroundColor: cat.color || '#059669' }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Daily Spending Bar Strip */}
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Daily spending</h2>
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                {stats.highestDay && (
                  <div className="text-xs text-zinc-500 mb-4">
                    Day {stats.highestDay.day}: <strong className="text-zinc-900 dark:text-zinc-100">{formatDisplayMoney(stats.highestDay.amount, currency, privacyMode)}</strong> &middot; highest
                  </div>
                )}
                <div className="flex items-end gap-1 h-32 pt-2">
                  {stats.dailySpending.map((d) => {
                    const hPct = maxDaily > 0 ? Math.max(d.amount > 0 ? 10 : 4, Math.round((d.amount / maxDaily) * 100)) : 4;
                    const isPeak = stats.highestDay && d.day === stats.highestDay.day;
                    return (
                      <div
                        key={d.day}
                        title={`Day ${d.day}: ${formatDisplayMoney(d.amount, currency, privacyMode)}`}
                        className="flex-1 flex flex-col justify-end h-full group"
                      >
                        <div
                          className={`w-full rounded-t-md transition-all ${
                            d.amount === 0
                              ? 'bg-zinc-200/70 dark:bg-zinc-800'
                              : isPeak
                                ? 'bg-emerald-600'
                                : 'bg-emerald-400/75 dark:bg-emerald-500/60 group-hover:bg-emerald-500'
                          }`}
                          style={{ height: `${hPct}%` }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="flex justify-between text-[11px] text-zinc-400 mt-2 tabular-nums">
                  <span>1</span>
                  <span>{Math.ceil(stats.dailySpending.length / 2)}</span>
                  <span>{stats.dailySpending.length}</span>
                </div>
              </div>
            </section>

            {/* Upgrade over Reference App: Payment Method Breakdown */}
            {stats.byPaymentMethod?.length > 0 && (
              <section className="space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">By payment method</h2>
                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3.5">
                  {stats.byPaymentMethod.map((pm) => (
                    <div key={pm._id}>
                      <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <PaymentMethodVisual method={pm} size="sm" />
                          <span className="truncate">{pm.name}</span>
                          <span className="text-zinc-400 font-normal shrink-0">({pm.count} tx &middot; {pm.pct}%)</span>
                        </span>
                        <span className="tabular-nums shrink-0">{formatDisplayMoney(pm.total, currency, privacyMode)}</span>
                      </div>
                      <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div className="h-full rounded-full bg-indigo-500" style={{ width: `${Math.max(3, pm.pct)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )
      )}
    </div>
  );
}
