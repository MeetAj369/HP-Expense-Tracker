import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, ArrowUpRight, ArrowDownRight, Wallet, ShieldCheck,
  Repeat, CheckCircle2, ChevronRight, Sparkles, BellRing, Zap, X, Users
} from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ChartCanvas from '../components/ChartCanvas';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { formatMoney, formatRelativeDateLabel, getGreeting, toInputDate } from '../utils/format';
import { parseQuickEntry } from '../utils/nlpParser';

export default function DashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const [range, setRange] = useState('this_month');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [quickInput, setQuickInput] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [metaCache, setMetaCache] = useState(null);
  const [guideDismissed, setGuideDismissed] = useState(() => localStorage.getItem('hp_setup_dismissed') === '1');

  const loadDashboard = useCallback(async (selectedRange = range) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/dashboard/summary?range=${selectedRange}`);
      setData(res.data);
    } catch {
      // ignore if offline fallback didn't cache yet
    } finally {
      setLoading(false);
    }
  }, [range]);

  const handleQuickLog = async (e) => {
    e.preventDefault();
    const raw = quickInput.trim();
    if (!raw || quickSaving) return;
    setQuickSaving(true);
    try {
      let meta = metaCache;
      if (!meta) {
        const [catRes, pmRes] = await Promise.all([apiFetch('/api/categories'), apiFetch('/api/payment-methods')]);
        meta = { categories: catRes.data || [], paymentMethods: pmRes.data || [] };
        setMetaCache(meta);
      }
      const parsed = parseQuickEntry(raw, { ...meta, accounts: data?.accounts || [] });
      const amt = Number(parsed?.amount);
      if (!amt || amt <= 0) {
        toast.error('Include an amount, e.g. "250 lunch upi"');
        return;
      }
      const cat = meta.categories.find((c) => c._id === parsed.categoryId);
      await apiFetch('/api/transactions', {
        method: 'POST',
        body: {
          type: parsed.type || 'expense',
          amount: amt,
          title: parsed.title || cat?.name || 'Quick Expense',
          categoryId: parsed.categoryId || null,
          paymentMethodId: parsed.paymentMethodId || meta.paymentMethods[0]?._id || null,
          accountId: parsed.accountId || data?.accounts?.[0]?._id || null,
          transactionDate: parsed.transactionDate || toInputDate(new Date()),
        },
      });
      setQuickInput('');
      toast.success(`Saved ${formatMoney(amt, currency)} (${parsed.title || cat?.name || 'Entry'})`);
      window.dispatchEvent(new Event('hp-data-updated'));
    } catch (err) {
      toast.error(err.message || 'Could not save entry');
    } finally {
      setQuickSaving(false);
    }
  };

  useEffect(() => {
    loadDashboard(range);
    const onRefresh = () => loadDashboard(range);
    window.addEventListener('hp-data-updated', onRefresh);
    return () => window.removeEventListener('hp-data-updated', onRefresh);
  }, [range, loadDashboard]);

  // Daily reminder smart banner check
  const showReminderBanner = (() => {
    if (!user?.dailyReminder?.enabled || !data) return false;
    if (data.todaySpend > 0) return false;
    const [rh, rm] = (user.dailyReminder.time || '21:00').split(':').map(Number);
    const now = new Date();
    return now.getHours() > rh || (now.getHours() === rh && now.getMinutes() >= rm);
  })();

  const todayTitle = new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  const dateLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

  const categoryChartData = data?.categoryBreakdown?.length
    ? {
        labels: data.categoryBreakdown.map((c) => c.name),
        datasets: [
          {
            data: data.categoryBreakdown.map((c) => c.total),
            backgroundColor: data.categoryBreakdown.map((c) => c.color || '#059669'),
            borderWidth: 0,
            hoverOffset: 4,
          },
        ],
      }
    : null;

  const monthlyChartData = data?.monthlyChart?.length
    ? {
        labels: data.monthlyChart.map((m) => m.label),
        datasets: [
          {
            label: 'Income',
            data: data.monthlyChart.map((m) => m.income),
            backgroundColor: '#10b981',
            borderRadius: 6,
          },
          {
            label: 'Expense',
            data: data.monthlyChart.map((m) => m.expense),
            backgroundColor: '#f43f5e',
            borderRadius: 6,
          },
        ],
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Header + Date Range Picker */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
            {getGreeting(user?.name)} &bull; {dateLabel}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5">
            {todayTitle}
          </h1>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'this_month', label: 'This Month' },
            { id: 'last_month', label: 'Last Month' },
            { id: 'last_3_months', label: '3 Months' },
            { id: 'this_year', label: 'This Year' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRange(opt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                range === opt.id
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 shadow-xs'
                  : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Smart Daily Reminder Banner (like Money Tracker fallback) */}
      {showReminderBanner && (
        <div className="flex items-center justify-between gap-3 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-800 dark:text-amber-200">
          <div className="flex items-center gap-2.5 text-sm">
            <BellRing className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>You haven&apos;t recorded any expenses today. Tap + to keep your streak accurate.</span>
          </div>
          <Link to="/add" className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-semibold shrink-0">
            Log Now
          </Link>
        </div>
      )}

      {loading && !data ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-32 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
          ))}
        </div>
      ) : (
        <>
          {/* Instant 1-Line Quick Add Bar */}
          <form
            onSubmit={handleQuickLog}
            className="rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-2 sm:p-2.5 flex items-center gap-2 shadow-xs"
          >
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder='Quick log: "250 coffee upi" or "+15000 salary"'
              aria-label="Quick expense entry"
              className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none px-1"
            />
            <button
              type="submit"
              disabled={quickSaving || !quickInput.trim()}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition disabled:opacity-50 shrink-0"
            >
              {quickSaving ? 'Saving...' : 'Log'}
            </button>
          </form>

          {/* Clean Onboarding Card for Fresh Accounts */}
          {!guideDismissed && data?.recentTransactions?.length === 0 && (
            <div className="rounded-3xl bg-gradient-to-br from-emerald-500/10 via-sky-500/5 to-transparent border border-emerald-500/20 p-4 sm:p-5">
              <div className="flex items-start justify-between gap-2 mb-3">
                <div>
                  <h2 className="font-display font-bold text-sm sm:text-base">Get started in 3 quick steps</h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Your account syncs across phone and laptop automatically.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Dismiss welcome guide"
                  onClick={() => {
                    setGuideDismissed(true);
                    localStorage.setItem('hp_setup_dismissed', '1');
                  }}
                  className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5">
                <Link
                  to="/accounts"
                  className="p-3 rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 hover:border-emerald-500/50 transition"
                >
                  <div className="text-xs font-bold">1. Set Wallet Balances</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Update bank, UPI, or cash balances &rarr;</div>
                </Link>
                <Link
                  to="/settings"
                  className="p-3 rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 hover:border-emerald-500/50 transition"
                >
                  <div className="text-xs font-bold">2. Set Monthly Budget</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Track your target spend limit &rarr;</div>
                </Link>
                <Link
                  to="/add"
                  className="p-3 rounded-2xl bg-white/90 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800 hover:border-emerald-500/50 transition"
                >
                  <div className="text-xs font-bold">3. Add First Entry</div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">Log an expense, income, or transfer &rarr;</div>
                </Link>
              </div>
            </div>
          )}

          {/* Hero Row: Monthly Budget Progress + Quick KPI Cards + Financial Health Pulse */}
          <div className="grid lg:grid-cols-12 gap-4">
            {/* Primary Budget & Spend Hero Card */}
            <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Spent this month
                  </span>
                  {data?.expenseChangePct !== null && data?.expenseChangePct !== undefined && (
                    <span
                      className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        data.expenseChangePct <= 0
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                          : 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {data.expenseChangePct <= 0 ? <ArrowDownRight className="w-3 h-3" /> : <ArrowUpRight className="w-3 h-3" />}
                      {Math.abs(data.expenseChangePct)}% vs prev
                    </span>
                  )}
                </div>

                <div className="mt-2 font-display font-extrabold text-3xl sm:text-4xl tabular-nums">
                  {formatMoney(data?.curMonthSpend || 0, currency)}
                </div>

                {data?.monthlyBudget > 0 ? (
                  <div className="mt-4">
                    <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${
                          data.budgetPct >= 100
                            ? 'bg-rose-500'
                            : data.budgetPct >= 80
                              ? 'bg-amber-500'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${Math.min(100, data.budgetPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>Budget {formatMoney(data.monthlyBudget, currency)}</span>
                      <span className={data.budgetLeft < 0 ? 'text-rose-500 font-semibold' : ''}>
                        {data.budgetLeft < 0
                          ? `Over ${formatMoney(Math.abs(data.budgetLeft), currency)}`
                          : `Left ${formatMoney(data.budgetLeft, currency)}`}
                      </span>
                    </div>
                  </div>
                ) : (
                  <Link
                    to="/settings"
                    className="inline-flex items-center gap-1 mt-3 text-sm font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Set a monthly budget &rarr;
                  </Link>
                )}
              </div>

              {/* Quick Pair inside Hero + Primary CTA */}
              <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Today</div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">{formatMoney(data?.todaySpend || 0, currency)}</div>
                </div>
                <Link
                  to="/fixed"
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
                    <span>Fixed / month</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">{formatMoney(data?.fixedMonthlyCommitment || 0, currency)}</div>
                </Link>
              </div>
            </div>

            {/* 4 Key Fintech Metric Tiles */}
            <div className="lg:col-span-4 grid grid-cols-2 gap-3.5 min-w-0">
              <div className="min-w-0 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">Total Balance</span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                    <Wallet className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 min-w-0">
                  <div className="font-display font-bold text-base min-[380px]:text-lg sm:text-xl tabular-nums truncate">
                    {formatMoney(data?.totalAccountBalance || 0, currency)}
                  </div>
                  <Link to="/accounts" className="text-[11px] text-indigo-600 dark:text-indigo-400 font-medium hover:underline truncate block">
                    {data?.accounts?.length || 0} active wallets &rarr;
                  </Link>
                </div>
              </div>

              <div className="min-w-0 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">Income</span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 min-w-0">
                  <div className="font-display font-bold text-base min-[380px]:text-lg sm:text-xl text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                    {formatMoney(data?.totalIncome || 0, currency)}
                  </div>
                  <span className="text-[11px] text-zinc-400 block truncate">Selected range</span>
                </div>
              </div>

              <div className="min-w-0 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">Period Spend</span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                    <ArrowDownRight className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 min-w-0">
                  <div className="font-display font-bold text-base min-[380px]:text-lg sm:text-xl text-rose-600 dark:text-rose-400 tabular-nums truncate">
                    {formatMoney(data?.totalExpense || 0, currency)}
                  </div>
                  <span className="text-[11px] text-zinc-400 block truncate">Net {formatMoney(data?.netCashflow || 0, currency)}</span>
                </div>
              </div>

              <div className="min-w-0 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-3.5 sm:p-4 flex flex-col justify-between">
                <div className="flex items-center justify-between gap-1.5">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">Safe / Day</span>
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4" />
                  </div>
                </div>
                <div className="mt-3 min-w-0">
                  <div className="font-display font-bold text-base min-[380px]:text-lg sm:text-xl tabular-nums truncate">
                    {formatMoney(data?.healthPulse?.safeToSpendDaily || 0, currency)}
                  </div>
                  <span className="text-[11px] text-zinc-400 block truncate">{data?.healthPulse?.remainingDays || 0} days left</span>
                </div>
              </div>
            </div>

            {/* Unique WealthPulse Financial Health Card */}
            <div className="lg:col-span-3 rounded-3xl bg-gradient-to-br from-emerald-600 to-indigo-700 text-white p-5 flex flex-col justify-between shadow-md shadow-emerald-600/15">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-emerald-100">WealthPulse Score</span>
                <ShieldCheck className="w-4 h-4 text-emerald-200" />
              </div>

              <div className="my-3 flex items-end gap-3">
                <div className="font-display font-extrabold text-5xl tabular-nums leading-none">
                  {data?.healthPulse?.score || 0}
                </div>
                <div className="pb-1">
                  <div className="text-xs font-semibold text-emerald-200">/ 100</div>
                  <div className="text-sm font-bold">{data?.healthPulse?.tier || 'Healthy'}</div>
                </div>
              </div>

              <div className="space-y-1.5 text-xs text-white/85 pt-3 border-t border-white/15">
                <div className="flex justify-between">
                  <span>Savings Rate</span>
                  <strong className="tabular-nums">{data?.healthPulse?.savingsRate || 0}%</strong>
                </div>
                <div className="flex justify-between">
                  <span>Daily Burn</span>
                  <strong className="tabular-nums">{formatMoney(data?.healthPulse?.dailyBurnRate || 0, currency)}/d</strong>
                </div>
                <div className="flex justify-between">
                  <span>Owed via Splits</span>
                  <strong className="tabular-nums">{formatMoney(data?.pendingSplitsTotal || 0, currency)}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Prominent Mobile + Quick Add Button */}
          <Link
            to="/add"
            className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm shadow-emerald-600/20 transition lg:hidden"
          >
            <Plus className="w-5 h-5" />
            Add Expense / Income / Transfer
          </Link>

          {/* Upcoming Payments (1-Tap Record Flow) + Recent Transactions */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Left Column: Upcoming Fixed + Smart Insights + Recent Expenses */}
            <div className="lg:col-span-7 space-y-5 min-w-0">
              {data?.upcomingPayments?.length > 0 && (
                <section>
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Upcoming Payments (30 Days)
                    </h2>
                    <Link to="/fixed" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                      All fixed
                    </Link>
                  </div>

                  <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/80">
                    {data.upcomingPayments.map((item) => (
                      <div key={item._id} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 font-bold text-sm"
                            style={{ backgroundColor: item.categoryId?.color || item.color || '#059669' }}
                          >
                            <DynamicIcon name={item.categoryId?.icon || item.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold truncate">{item.title}</div>
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">
                              {formatRelativeDateLabel(item.nextDate) === 'Today'
                                ? 'Due today'
                                : `Due ${formatRelativeDateLabel(item.nextDate)}`}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="text-right">
                            <div className="text-sm font-bold tabular-nums">{formatMoney(item.amount, currency)}</div>
                          </div>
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

              {/* Recent Transactions */}
              <section>
                <div className="flex items-center justify-between mb-2.5">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Recent Transactions
                  </h2>
                  <Link to="/history" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                    See all
                  </Link>
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
                  {!data?.recentTransactions?.length ? (
                    <div className="p-8 text-center">
                      <p className="font-semibold text-sm">No transactions yet</p>
                      <p className="text-xs text-zinc-500 mt-1">Tap + to record your first expense or income in seconds.</p>
                    </div>
                  ) : (
                    data.recentTransactions.map((tx) => {
                      const color =
                        tx.type === 'income'
                          ? '#10b981'
                          : tx.type === 'transfer'
                            ? '#4c6fff'
                            : tx.categoryId?.color || '#059669';
                      return (
                        <Link
                          key={tx._id}
                          to={`/add?id=${tx._id}`}
                          className="p-3.5 sm:p-4 flex items-center justify-between gap-3 hover:bg-zinc-50 dark:hover:bg-zinc-900/50 transition"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className="w-10 h-10 rounded-full flex items-center justify-center text-white shrink-0 font-bold text-sm"
                              style={{ backgroundColor: color }}
                            >
                              <DynamicIcon name={tx.categoryId?.icon || (tx.type === 'transfer' ? 'repeat' : 'tag')} className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-sm font-semibold truncate">{tx.title}</span>
                                {tx.recurringId && (
                                  <Repeat className="w-3 h-3 text-emerald-500 shrink-0" title="Recorded from Fixed / Recurring" />
                                )}
                                {tx.splits?.length > 0 && (
                                  <Users className="w-3 h-3 text-indigo-500 shrink-0" title="Split expense" />
                                )}
                              </div>
                              <div className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                {tx.type === 'transfer'
                                  ? `${tx.accountId?.name || 'Wallet'} → ${tx.toAccountId?.name || 'Wallet'}`
                                  : `${tx.categoryId?.name || 'General'} · ${formatRelativeDateLabel(tx.transactionDate)}${
                                      tx.paymentMethodId?.name ? ` · ${tx.paymentMethodId.name}` : ''
                                    }`}
                              </div>
                            </div>
                          </div>

                          <div
                            className={`text-sm font-bold tabular-nums shrink-0 ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.type === 'transfer'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                            {formatMoney(tx.amount, currency)}
                          </div>
                        </Link>
                      );
                    })
                  )}
                </div>
              </section>
            </div>

            {/* Right Column: Charts, Smart Insights & Goals */}
            <div className="lg:col-span-5 space-y-5 min-w-0">
              {/* Smart Money Insights */}
              {data?.smartInsights?.length > 0 && (
                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Money Intelligence
                    </h2>
                    <Link to="/analytics" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                      Simulator &rarr;
                    </Link>
                  </div>
                  {data.smartInsights.map((ins, i) => (
                    <div
                      key={i}
                      className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 border border-zinc-100 dark:border-zinc-800/80"
                    >
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">{ins.title}</div>
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">{ins.detail}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* 6-Month Cashflow Chart */}
              {monthlyChartData && (
                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Income vs Expenses
                    </h2>
                    <Link to="/analytics" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                      Deep Dive
                    </Link>
                  </div>
                  <ChartCanvas type="bar" data={monthlyChartData} height={200} />
                </div>
              )}

              {/* Spending by Category Donut */}
              {categoryChartData && (
                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Category Mix
                    </h2>
                    <Link to="/stats" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                      Monthly Stats
                    </Link>
                  </div>
                  <ChartCanvas
                    type="doughnut"
                    data={categoryChartData}
                    height={200}
                    options={{ cutout: '66%' }}
                  />
                </div>
              )}

              {/* Savings Goals Strip */}
              {data?.goals?.length > 0 && (
                <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Savings Goals
                    </h2>
                    <Link to="/goals" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                      Manage
                    </Link>
                  </div>
                  {data.goals.slice(0, 3).map((g) => {
                    const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                    return (
                      <div key={g._id}>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="truncate">{g.name}</span>
                          <span className="tabular-nums text-zinc-500">
                            {formatMoney(g.currentAmount, currency)} / {formatMoney(g.targetAmount, currency)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: g.color || '#059669' }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
