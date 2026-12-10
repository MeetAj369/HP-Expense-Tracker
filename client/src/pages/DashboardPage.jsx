import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, ArrowUpRight, ArrowDownRight, Wallet, ShieldCheck,
  Repeat, CheckCircle2, ChevronRight, ChevronDown, Sparkles, BellRing, Zap, X, Users, PieChart, Target
} from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ChartCanvas from '../components/ChartCanvas';
import UserAvatar from '../components/UserAvatar';
import MerchantAvatar from '../components/MerchantAvatar';
import PaymentMethodVisual from '../components/PaymentMethodVisual';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, setCachedData } from '../utils/metaCache';
import { unlockNotificationAudio } from '../utils/notify';
import { useDeviceType } from '../utils/device';
import { formatDisplayMoney, formatRelativeDateLabel, getGreeting, toInputDate } from '../utils/format';
import { haptic } from '../utils/haptics';
import { parseQuickEntry } from '../utils/nlpParser';

const DEFAULT_QUICK_TEMPLATES = [
  { label: '☕ Chai ₹30', value: '30 chai coffee upi' },
  { label: '☕ Coffee ₹150', value: '150 coffee upi' },
  { label: '🚇 Metro ₹60', value: '60 metro transport upi' },
  { label: '🍲 Lunch ₹180', value: '180 lunch food upi' },
  { label: '💼 Salary +₹25k', value: '+25000 salary' },
];

export default function DashboardPage() {
  const { user, setUnreadNotifications } = useAuth();
  const { privacyMode } = useTheme();
  const isMobileView = useDeviceType() === 'mobile';
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const cacheScope = user?.id || 'default';
  const [range, setRange] = useState('this_month');
  const [data, setData] = useState(() => getCachedData(cacheScope, 'dashboard_this_month'));
  const [loading, setLoading] = useState(() => !getCachedData(cacheScope, 'dashboard_this_month'));
  const [quickInput, setQuickInput] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [metaCache, setMetaCache] = useState(() => getCachedData(cacheScope, 'tx_meta'));
  const [guideDismissed, setGuideDismissed] = useState(() => localStorage.getItem('hp_setup_dismissed') === '1');
  const [showInsights, setShowInsights] = useState(() => localStorage.getItem('hp_dash_insights') === '1');

  const toggleInsights = () => {
    setShowInsights((prev) => {
      const next = !prev;
      localStorage.setItem('hp_dash_insights', next ? '1' : '0');
      return next;
    });
  };

  const ensureMeta = useCallback(async () => {
    if (metaCache?.categories?.length && metaCache?.paymentMethods?.length) {
      return metaCache;
    }
    const [catRes, pmRes] = await Promise.all([apiFetch('/api/categories'), apiFetch('/api/payment-methods')]);
    const fresh = { categories: catRes.data || [], paymentMethods: pmRes.data || [] };
    setMetaCache(fresh);
    setCachedData(cacheScope, 'tx_meta', fresh);
    return fresh;
  }, [cacheScope, metaCache]);

  const loadDashboard = useCallback(async (selectedRange = range, { silent = false } = {}) => {
    const cacheKey = `dashboard_${selectedRange}`;
    const cached = getCachedData(cacheScope, cacheKey);
    if (cached) {
      setData(cached);
      setLoading(false);
    } else if (!silent) {
      setLoading(true);
    }
    try {
      const res = await apiFetch(`/api/dashboard/summary?range=${selectedRange}`);
      setData(res.data);
      setCachedData(cacheScope, cacheKey, res.data);
      if (typeof res.data?.unreadNotifications === 'number') {
        setUnreadNotifications(res.data.unreadNotifications);
      }
    } catch {
      // ignore if offline fallback didn't cache yet
    } finally {
      setLoading(false);
    }
  }, [cacheScope, range, setUnreadNotifications]);

  const submitQuickText = async (rawText) => {
    const raw = String(rawText || '').trim();
    if (!raw || quickSaving) return;
    unlockNotificationAudio();
    haptic.tap();
    setQuickSaving(true);
    const prevInput = quickInput;
    const prevData = data;
    try {
      const meta = await ensureMeta();
      const parsed = parseQuickEntry(raw, { ...meta, accounts: data?.accounts || [] });
      const amt = Number(parsed?.amount);
      if (!amt || amt <= 0) {
        haptic.error();
        toast.error('Include an amount, e.g. "250 lunch upi"');
        return;
      }
      const cat = meta.categories.find((c) => c._id === parsed.categoryId);
      const pm = meta.paymentMethods.find((p) => p._id === parsed.paymentMethodId) || meta.paymentMethods[0];
      const acc = (data?.accounts || []).find((a) => a._id === parsed.accountId) || data?.accounts?.[0];
      const txType = parsed.type || 'expense';
      const entryTitle = parsed.title || cat?.name || 'Quick Expense';
      const txDate = parsed.transactionDate || toInputDate(new Date());

      // Optimistically clear bar & reflect entry immediately without blocking UI
      const optId = `opt_${Date.now()}`;
      setQuickInput('');
      if (data) {
        const isExpense = txType === 'expense';
        const isIncome = txType === 'income';
        const balDelta = isIncome ? amt : isExpense ? -amt : 0;
        const optimisticTx = {
          _id: optId,
          type: txType,
          title: entryTitle,
          amount: amt,
          transactionDate: txDate,
          categoryId: cat || null,
          paymentMethodId: pm || null,
          accountId: acc || null,
        };
        const nextTotalBal = (data.totalAccountBalance || 0) + balDelta;
        const nextCurMonthSpend = (data.curMonthSpend || 0) + (isExpense ? amt : 0);
        const monthlyBudget = data.monthlyBudget || 0;
        setData({
          ...data,
          todaySpend: (data.todaySpend || 0) + (isExpense ? amt : 0),
          curMonthSpend: nextCurMonthSpend,
          totalExpense: (data.totalExpense || 0) + (isExpense ? amt : 0),
          totalIncome: (data.totalIncome || 0) + (isIncome ? amt : 0),
          totalAccountBalance: nextTotalBal,
          budgetLeft: monthlyBudget > 0 ? monthlyBudget - nextCurMonthSpend : 0,
          budgetPct: monthlyBudget > 0 ? Number(Math.min(999, (nextCurMonthSpend / monthlyBudget) * 100).toFixed(1)) : 0,
          recentTransactions: [optimisticTx, ...(data.recentTransactions || [])].slice(0, 8),
        });
      }

      const savedRes = await apiFetch('/api/transactions', {
        method: 'POST',
        body: {
          type: txType,
          amount: amt,
          title: entryTitle,
          categoryId: parsed.categoryId || null,
          paymentMethodId: pm?._id || null,
          accountId: acc?._id || null,
          transactionDate: txDate,
        },
      });
      if (savedRes?.data?._id) {
        setData((cur) =>
          cur
            ? {
                ...cur,
                recentTransactions: (cur.recentTransactions || []).map((t) =>
                  t._id === optId ? savedRes.data : t
                ),
              }
            : cur
        );
      }
      haptic.success();
      toast.success(`Logged ${formatDisplayMoney(amt, currency, false)} (${entryTitle})`);
      loadDashboard(range, { silent: true });
    } catch (err) {
      haptic.error();
      setQuickInput(prevInput);
      if (prevData) setData(prevData);
      toast.error(err.message || 'Could not save entry');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleQuickLog = (e) => {
    e.preventDefault();
    submitQuickText(quickInput);
  };

  // Build smart 1-Tap quick-spend buttons from user's recent recurring spends + crisp defaults
  const quickTemplates = (() => {
    const seen = new Set();
    const list = [];
    for (const t of data?.recentTransactions || []) {
      if (t.type !== 'expense' || !t.title || !t.amount) continue;
      const cleanName = t.title.split(' ').slice(0, 2).join(' ');
      const key = `${cleanName.toLowerCase()}_${Math.round(t.amount)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        label: `⚡ ${cleanName} ${formatDisplayMoney(t.amount, currency, false)}`,
        value: `${t.amount} ${t.title} ${t.paymentMethodId?.name || 'upi'}`,
      });
      if (list.length >= 2) break;
    }
    for (const def of DEFAULT_QUICK_TEMPLATES) {
      if (list.length >= 5) break;
      list.push(def);
    }
    return list;
  })();

  useEffect(() => {
    loadDashboard(range);
    ensureMeta().catch(() => {});
    const onRefresh = () => loadDashboard(range, { silent: true });
    window.addEventListener('hp-data-updated', onRefresh);
    return () => window.removeEventListener('hp-data-updated', onRefresh);
  }, [range, loadDashboard, ensureMeta]);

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
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/settings" title="Edit profile photo" className="shrink-0">
            <UserAvatar user={user} size={40} />
          </Link>
          <div className="min-w-0">
            <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 truncate">
              {getGreeting(user?.name)} &bull; {dateLabel}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight mt-0.5 truncate">
              {todayTitle}
            </h1>
          </div>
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
          {/* Instant 1-Line Quick Add Bar + Starter Chips */}
          <div className="space-y-2 hp-animate-in">
            <form
              onSubmit={handleQuickLog}
              className="rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-2 sm:p-2.5 flex items-center gap-2 shadow-xs focus-within:ring-2 focus-within:ring-emerald-500/30 transition"
            >
              <div className="w-8 h-8 rounded-xl hp-accent-soft flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <input
                type="text"
                value={quickInput}
                onChange={(e) => setQuickInput(e.target.value)}
                placeholder='Type e.g. "250 lunch upi" or tap a quick item below'
                aria-label="Quick expense entry"
                className="flex-1 min-w-0 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none px-1"
              />
              <button
                type="submit"
                disabled={quickSaving || !quickInput.trim()}
                className="px-3.5 py-2 rounded-xl hp-accent-btn text-xs font-semibold transition disabled:opacity-50 shrink-0"
              >
                {quickSaving ? 'Saving...' : 'Log'}
              </button>
            </form>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 shrink-0 mr-0.5">
                1-Tap Log
              </span>
              {quickTemplates.map((chip) => (
                <button
                  key={chip.label}
                  type="button"
                  disabled={quickSaving}
                  onClick={() => submitQuickText(chip.value)}
                  className="px-2.5 py-1 rounded-full border border-zinc-200/90 dark:border-zinc-800 bg-white dark:bg-[#121217] text-[11px] font-medium text-zinc-700 dark:text-zinc-200 hover:border-emerald-500/60 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300 whitespace-nowrap transition shrink-0 disabled:opacity-50"
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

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

          {/* Clean 2-Card Summary Grid (Understand Money in Seconds) */}
          <div className="grid lg:grid-cols-12 gap-4 hp-animate-in">
            {/* Primary Spend & Budget Hero Card */}
            <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#121217] hp-hero-surface border border-zinc-200 dark:border-zinc-800 ring-1 ring-inset ring-black/5 dark:ring-white/5 p-5 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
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
                      {Math.abs(data.expenseChangePct)}% vs last month
                    </span>
                  )}
                </div>

                <div className="mt-2 flex items-end justify-between gap-3">
                  <div className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums">
                    {formatDisplayMoney(data?.curMonthSpend || 0, currency, privacyMode)}
                  </div>
                  {(() => {
                    const days = Math.max(7, new Date().getDate());
                    const map = new Map(
                      (data?.dailyTrend || []).map((d) => [Number(d.day ?? d._id), Number(d.amount ?? d.total) || 0])
                    );
                    const pts = [];
                    for (let i = Math.max(1, days - 11); i <= days; i += 1) pts.push(map.get(i) || 0);
                    const max = Math.max(1, ...pts);
                    if (!pts.some((v) => v > 0)) return null;
                    const W = 96;
                    const H = 32;
                    const coords = pts.map((v, idx) => {
                      const x = pts.length > 1 ? (idx / (pts.length - 1)) * (W - 4) + 2 : W / 2;
                      const y = H - 4 - (v / max) * (H - 8);
                      return `${x.toFixed(1)},${y.toFixed(1)}`;
                    });
                    const areaPts = `2,${H - 2} ${coords.join(' ')} ${(W - 2).toFixed(1)},${H - 2}`;
                    return (
                      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="shrink-0 overflow-visible" aria-hidden="true">
                        <polygon points={areaPts} fill="var(--hp-accent-soft)" />
                        <polyline fill="none" stroke="var(--hp-accent)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" points={coords.join(' ')} />
                      </svg>
                    );
                  })()}
                </div>

                {data?.monthlyBudget > 0 ? (
                  <div className="mt-4">
                    <div className="h-2.5 w-full rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.min(100, data.budgetPct)}%`,
                          backgroundColor:
                            data.budgetPct >= 100
                              ? '#ef4444'
                              : data.budgetPct >= 80
                                ? '#f59e0b'
                                : 'var(--hp-accent)',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between mt-2 text-xs font-medium text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>Budget {formatDisplayMoney(data.monthlyBudget, currency, privacyMode)}</span>
                      <span className={data.budgetLeft < 0 ? 'text-rose-500 font-semibold' : ''}>
                        {data.budgetLeft < 0
                          ? `Over ${formatDisplayMoney(Math.abs(data.budgetLeft), currency, privacyMode)}`
                          : `Left ${formatDisplayMoney(data.budgetLeft, currency, privacyMode)}`}
                      </span>
                    </div>
                  </div>
                ) : (
                  <Link
                    to="/settings"
                    className="inline-flex items-center gap-1 mt-3 text-sm font-semibold hp-accent-text hover:underline"
                  >
                    Set a monthly budget &rarr;
                  </Link>
                )}
              </div>

              <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">Spent today</div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">{formatDisplayMoney(data?.todaySpend || 0, currency, privacyMode)}</div>
                </div>
                <Link
                  to="/fixed"
                  className="p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/70 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                >
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
                    <span>Monthly Bills</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </div>
                  <div className="text-lg font-bold tabular-nums mt-0.5">{formatDisplayMoney(data?.fixedMonthlyCommitment || 0, currency, privacyMode)}</div>
                </Link>
              </div>
            </div>

            {/* Balance & Cashflow Summary Card */}
            <div className="lg:col-span-6 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 shadow-xs flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Total Wallet Balance
                  </span>
                  <div className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums mt-2">
                    {formatDisplayMoney(data?.totalAccountBalance || 0, currency, privacyMode)}
                  </div>
                  <Link to="/accounts" className="inline-flex items-center gap-1 text-xs font-semibold hp-accent-text hover:underline mt-1">
                    Across {data?.accounts?.length || 0} wallets &rarr;
                  </Link>
                </div>
                <div className="w-10 h-10 rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-zinc-100 dark:border-zinc-800/80 grid grid-cols-3 gap-2.5">
                <div className="min-w-0 p-2.5 sm:p-3 rounded-2xl bg-emerald-500/8 border border-emerald-500/15">
                  <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 truncate">Money In</div>
                  <div className="font-display font-bold text-sm sm:text-base text-emerald-600 dark:text-emerald-400 tabular-nums truncate mt-0.5">
                    +{formatDisplayMoney(data?.totalIncome || 0, currency, privacyMode)}
                  </div>
                </div>
                <div className="min-w-0 p-2.5 sm:p-3 rounded-2xl bg-rose-500/8 border border-rose-500/15">
                  <div className="text-[11px] font-medium text-rose-700 dark:text-rose-300 truncate">Money Out</div>
                  <div className="font-display font-bold text-sm sm:text-base text-rose-600 dark:text-rose-400 tabular-nums truncate mt-0.5">
                    -{formatDisplayMoney(data?.totalExpense || 0, currency, privacyMode)}
                  </div>
                </div>
                <div className="min-w-0 p-2.5 sm:p-3 rounded-2xl bg-zinc-100/80 dark:bg-zinc-900/90 border border-zinc-200/70 dark:border-zinc-800">
                  <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 truncate">Net Saved</div>
                  <div className="font-display font-bold text-sm sm:text-base tabular-nums truncate mt-0.5">
                    {formatDisplayMoney(data?.netCashflow || 0, currency, privacyMode)}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Prominent Mobile + Quick Add Button */}
          <Link
            to="/add"
            className={`w-full py-3.5 rounded-2xl hp-accent-btn font-semibold text-sm flex items-center justify-center gap-2 transition ${isMobileView ? '' : 'lg:hidden'}`}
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
                    {data.upcomingPayments.slice(0, 3).map((item) => (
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
                            <div className="text-sm font-bold tabular-nums">{formatDisplayMoney(item.amount, currency, privacyMode)}</div>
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
                      const isPending = String(tx._id).startsWith('opt_');
                      const RowTag = isPending ? 'div' : Link;
                      const rowProps = isPending ? {} : { to: `/add?id=${tx._id}` };
                      return (
                        <RowTag
                          key={tx._id}
                          {...rowProps}
                          className={`p-3.5 sm:p-4 flex items-center justify-between gap-3 transition ${
                            isPending ? 'opacity-80 cursor-wait' : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <MerchantAvatar tx={tx} />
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
                              <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                                {tx.type === 'transfer' ? (
                                  <span className="truncate">
                                    {tx.accountId?.name || 'Wallet'} &rarr; {tx.toAccountId?.name || 'Wallet'}
                                  </span>
                                ) : (
                                  <>
                                    <span className="truncate">
                                      {tx.categoryId?.name || 'General'} &middot; {formatRelativeDateLabel(tx.transactionDate)}
                                    </span>
                                    {tx.paymentMethodId?.name && (
                                      <span className="inline-flex items-center gap-1 shrink-0">
                                        <span>&middot;</span>
                                        <PaymentMethodVisual method={tx.paymentMethodId} size="xs" />
                                        <span>{tx.paymentMethodId.name}</span>
                                      </span>
                                    )}
                                  </>
                                )}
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
                            {formatDisplayMoney(tx.amount, currency, privacyMode)}
                          </div>
                        </RowTag>
                      );
                    })
                  )}
                </div>
              </section>
            </div>

            {/* Right Column: Where Money Went & Savings Goals */}
            <div className="lg:col-span-5 space-y-5 min-w-0">
              {/* Spending by Category Donut (or Clean Preview Empty State) */}
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Where Money Went
                  </h2>
                  <Link to="/stats" className="text-xs font-semibold hp-accent-text hover:underline">
                    Breakdown &rarr;
                  </Link>
                </div>
                {categoryChartData ? (
                  <ChartCanvas
                    type="doughnut"
                    data={categoryChartData}
                    height={200}
                    options={{ cutout: '66%' }}
                  />
                ) : (
                  <div className="py-6 px-3 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <div className="w-10 h-10 rounded-full hp-accent-soft flex items-center justify-center mx-auto mb-2">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold">Category breakdown appears here</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 mb-3">Log your first expense above to see live charts.</p>
                    <Link to="/add" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl hp-accent-soft text-xs font-semibold">
                      + Add Expense
                    </Link>
                  </div>
                )}
              </div>

              {/* Savings Goals Strip (or Clean Preview Empty State) */}
              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Savings Goals
                  </h2>
                  <Link to="/goals" className="text-xs font-semibold hp-accent-text hover:underline">
                    Manage
                  </Link>
                </div>
                {data?.goals?.length > 0 ? (
                  data.goals.slice(0, 3).map((g) => {
                    const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
                    return (
                      <div key={g._id}>
                        <div className="flex justify-between text-xs font-semibold mb-1">
                          <span className="truncate">{g.name}</span>
                          <span className="tabular-nums text-zinc-500">
                            {formatDisplayMoney(g.currentAmount, currency, privacyMode)} / {formatDisplayMoney(g.targetAmount, currency, privacyMode)} ({pct}%)
                          </span>
                        </div>
                        <div className="h-2 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: g.color || '#059669' }} />
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="py-5 px-3 text-center rounded-2xl border border-dashed border-zinc-200 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-900/40">
                    <div className="w-10 h-10 rounded-full hp-accent-soft flex items-center justify-center mx-auto mb-2">
                      <Target className="w-5 h-5" />
                    </div>
                    <p className="text-xs font-semibold">No savings goals yet</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 mb-3">Set an emergency reserve or wishlist target.</p>
                    <Link to="/goals" className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl hp-accent-soft text-xs font-semibold">
                      + Create Goal
                    </Link>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Progressive Disclosure Toggle: Detailed Health Score, Tips & 6-Month Chart */}
          <div className="space-y-4">
            <button
              type="button"
              onClick={toggleInsights}
              className="w-full rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 px-4 py-3 flex items-center justify-between gap-3 hover:border-emerald-500/40 transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-xl hp-accent-soft flex items-center justify-center shrink-0">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="text-left min-w-0">
                  <div className="text-xs sm:text-sm font-bold text-zinc-900 dark:text-zinc-100 truncate">
                    {showInsights ? 'Hide Detailed Insights & Trends' : 'View Financial Health Score, Tips & 6-Month Trends'}
                  </div>
                  <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                    Health score {data?.healthPulse?.score || 0}/100 ({data?.healthPulse?.tier || 'Healthy'}) &middot; Safe/day {formatDisplayMoney(data?.healthPulse?.safeToSpendDaily || 0, currency, privacyMode)}
                  </div>
                </div>
              </div>
              <ChevronDown className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${showInsights ? 'rotate-180' : ''}`} />
            </button>

            {showInsights && (
              <div className="grid lg:grid-cols-12 gap-4 hp-animate-in">
                <div className="lg:col-span-4 rounded-3xl hp-wealth-card text-white p-5 flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-white/80">Financial Health</span>
                    <ShieldCheck className="w-4 h-4 text-white/80" />
                  </div>
                  <div className="my-3 flex items-end gap-3">
                    <div className="font-display font-extrabold text-5xl tabular-nums leading-none">
                      {data?.healthPulse?.score || 0}
                    </div>
                    <div className="pb-1">
                      <div className="text-xs font-semibold text-white/80">/ 100</div>
                      <div className="text-sm font-bold">{data?.healthPulse?.tier || 'Healthy'}</div>
                    </div>
                  </div>
                  <div className="space-y-1.5 text-xs text-white/85 pt-3 border-t border-white/15">
                    <div className="flex justify-between">
                      <span>Safe to Spend / Day</span>
                      <strong className="tabular-nums">{formatDisplayMoney(data?.healthPulse?.safeToSpendDaily || 0, currency, privacyMode)}</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Savings Rate</span>
                      <strong className="tabular-nums">{data?.healthPulse?.savingsRate || 0}%</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Daily Average</span>
                      <strong className="tabular-nums">{formatDisplayMoney(data?.healthPulse?.dailyBurnRate || 0, currency, privacyMode)}/d</strong>
                    </div>
                    <div className="flex justify-between">
                      <span>Owed via Splits</span>
                      <strong className="tabular-nums">{formatDisplayMoney(data?.pendingSplitsTotal || 0, currency, privacyMode)}</strong>
                    </div>
                  </div>
                </div>

                {monthlyChartData && (
                  <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        6-Month Income vs Expenses
                      </h2>
                      <Link to="/analytics" className="text-xs font-semibold hp-accent-text hover:underline">
                        Full Analytics &rarr;
                      </Link>
                    </div>
                    <ChartCanvas type="bar" data={monthlyChartData} height={200} />
                  </div>
                )}

                {data?.smartInsights?.length > 0 && (
                  <div className="lg:col-span-3 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-4 space-y-2.5">
                    <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Quick Insights
                    </h2>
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
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
