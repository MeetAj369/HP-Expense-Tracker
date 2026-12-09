import React, { useEffect, useState } from 'react';
import { Sparkles, Sliders } from 'lucide-react';
import ChartCanvas from '../components/ChartCanvas';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedUrl } from '../utils/metaCache';
import { formatMoney } from '../utils/format';

export default function AnalyticsPage() {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';

  const [period, setPeriod] = useState('this_month');
  const initialAnalytics = getCachedUrl(cacheScope, '/api/analytics/deep?period=this_month');
  const [data, setData] = useState(() => initialAnalytics);
  const [loading, setLoading] = useState(() => !initialAnalytics);
  const [simDailySpend, setSimDailySpend] = useState(() =>
    initialAnalytics?.dailyAvg > 0 ? Math.round(initialAnalytics.dailyAvg) : 500
  );

  useEffect(() => {
    const reqUrl = `/api/analytics/deep?period=${period}`;
    const cached = getCachedUrl(cacheScope, reqUrl);
    if (cached) {
      setData(cached);
      if (cached.dailyAvg > 0) setSimDailySpend(Math.round(cached.dailyAvg));
      setLoading(false);
    } else {
      setLoading(true);
    }
    apiFetch(reqUrl)
      .then((res) => {
        if (res.data) {
          setData(res.data);
          setCachedUrl(cacheScope, reqUrl, res.data);
          if (res.data.dailyAvg > 0) setSimDailySpend(Math.round(res.data.dailyAvg));
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cacheScope, period]);

  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const daysRemaining = Math.max(0, daysInMonth - now.getDate());
  const budgetCap = Number(user?.monthlyBudget || 35000);
  const currentSpend = data?.totalExpense || 0;
  const projectedEndTotal = currentSpend + simDailySpend * daysRemaining;
  const projectedGap = budgetCap - projectedEndTotal;

  const monthlyData = data?.monthlyTrend?.length
    ? {
        labels: data.monthlyTrend.map((m) => m.month),
        datasets: [
          { label: 'Income', data: data.monthlyTrend.map((m) => m.income), backgroundColor: '#10b981', borderRadius: 6 },
          { label: 'Expense', data: data.monthlyTrend.map((m) => m.expense), backgroundColor: '#f43f5e', borderRadius: 6 },
        ],
      }
    : null;

  const categoryDonut = data?.spendingByCategory?.length
    ? {
        labels: data.spendingByCategory.map((c) => c.name),
        datasets: [
          {
            data: data.spendingByCategory.map((c) => c.total),
            backgroundColor: data.spendingByCategory.map((c) => c.color || '#059669'),
            borderWidth: 0,
          },
        ],
      }
    : null;

  const weekdayData = data?.weekdaySpend?.length
    ? {
        labels: data.weekdaySpend.map((w) => w.day),
        datasets: [
          {
            label: 'Avg Spend',
            data: data.weekdaySpend.map((w) => w.avg),
            backgroundColor: '#4c6fff',
            borderRadius: 8,
          },
        ],
      }
    : null;

  const incomeDonut = data?.incomeSources?.length
    ? {
        labels: data.incomeSources.map((s) => s.category),
        datasets: [
          {
            data: data.incomeSources.map((s) => s.total),
            backgroundColor: data.incomeSources.map((s) => s.color || '#10b981'),
            borderWidth: 0,
          },
        ],
      }
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Deep Analytics</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Interactive cashflow trends, weekday habits, merchant ranking &amp; What-If runway simulator.
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'this_month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'last_3_months', label: '3 Months' },
            { id: 'this_year', label: 'This Year' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPeriod(p.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                period === p.id
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !data ? (
        <div className="h-60 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60 animate-pulse" />
      ) : (
        data && (
          <>
            {/* KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500 truncate">Income ({data.period})</div>
                <div className="font-display font-bold text-lg sm:text-2xl text-emerald-600 dark:text-emerald-400 tabular-nums mt-1 truncate">
                  {formatMoney(data.totalIncome, currency)}
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500 truncate">Expense ({data.period})</div>
                <div className="font-display font-bold text-lg sm:text-2xl text-rose-600 dark:text-rose-400 tabular-nums mt-1 truncate">
                  {formatMoney(data.totalExpense, currency)}
                </div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500 truncate">Savings Rate</div>
                <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">{data.savingsRate}%</div>
              </div>
              <div className="min-w-0 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800">
                <div className="text-xs text-zinc-500 truncate">Avg Active Day</div>
                <div className="font-display font-bold text-lg sm:text-2xl tabular-nums mt-1 truncate">{formatMoney(data.dailyAvg, currency)}</div>
              </div>
            </div>

            {/* Unique Feature: What-If Month-End Budget Simulator */}
            <div className="rounded-3xl bg-gradient-to-br from-indigo-600/10 via-emerald-500/5 to-transparent border border-indigo-500/20 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <h2 className="font-display font-bold text-base">What-If Month-End Simulator</h2>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-3.5 h-3.5" /> Interactive Forecast ({daysRemaining} days remaining)
                </span>
              </div>

              <div className="grid md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-7 space-y-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Simulated Daily Discretionary Spend</span>
                    <span className="tabular-nums text-indigo-600 dark:text-indigo-400">{formatMoney(simDailySpend, currency)} / day</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="5000"
                    step="50"
                    value={simDailySpend}
                    onChange={(e) => setSimDailySpend(Number(e.target.value))}
                    className="w-full accent-indigo-600"
                  />
                </div>
                <div className="md:col-span-5 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
                  <div className="text-xs text-zinc-500">Projected Month-End Total</div>
                  <div className="font-display font-extrabold text-xl tabular-nums mt-0.5">{formatMoney(projectedEndTotal, currency)}</div>
                  <div className={`text-xs font-semibold mt-0.5 ${projectedGap >= 0 ? 'text-emerald-600' : 'text-rose-500'}`}>
                    {projectedGap >= 0
                      ? `Finishes ${formatMoney(projectedGap, currency)} under budget`
                      : `Exceeds budget by ${formatMoney(Math.abs(projectedGap), currency)}`}
                  </div>
                </div>
              </div>
            </div>

            {/* 4 Charts Grid */}
            <div className="grid lg:grid-cols-2 gap-5">
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">6-Month Income vs Expenses</h3>
                {monthlyData ? <ChartCanvas type="bar" data={monthlyData} height={240} /> : <p className="text-xs text-zinc-400">No trend data</p>}
              </div>

              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">Spending by Category</h3>
                {categoryDonut ? <ChartCanvas type="doughnut" data={categoryDonut} height={240} options={{ cutout: '64%' }} /> : <p className="text-xs text-zinc-400">No category expenses</p>}
              </div>

              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">Weekday Average Spend</h3>
                {weekdayData ? <ChartCanvas type="bar" data={weekdayData} height={220} /> : <p className="text-xs text-zinc-400">No weekday data</p>}
              </div>

              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">Income Sources Breakdown</h3>
                {incomeDonut ? <ChartCanvas type="doughnut" data={incomeDonut} height={220} options={{ cutout: '64%' }} /> : <p className="text-xs text-zinc-400">No income logged in period</p>}
              </div>
            </div>

            {/* Top Merchants */}
            {data.topMerchants?.length > 0 && (
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-3">Top Merchants &amp; Payees</h3>
                <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {data.topMerchants.map((m, idx) => (
                    <div key={m.merchant} className="py-3 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-3">
                        <span className="w-6 h-6 rounded-full bg-zinc-100 dark:bg-zinc-800 text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <div>
                          <div className="font-semibold">{m.merchant}</div>
                          <div className="text-xs text-zinc-400">{m.count} transaction(s)</div>
                        </div>
                      </div>
                      <span className="font-bold tabular-nums">{formatMoney(m.total, currency)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
