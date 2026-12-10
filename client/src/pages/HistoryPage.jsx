import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search, SlidersHorizontal, Trash2, Repeat, Users, CheckCircle2, Download, Plus, MessageCircle, Copy, X
} from 'lucide-react';
import MerchantAvatar from '../components/MerchantAvatar';
import ConfirmModal from '../components/ConfirmModal';
import PaymentMethodVisual from '../components/PaymentMethodVisual';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadExportFile } from '../utils/api';
import { getCachedData, getCachedUrl, setCachedData, setCachedUrl } from '../utils/metaCache';
import { formatDayHeading, formatDisplayMoney, formatMoney } from '../utils/format';
import { haptic } from '../utils/haptics';

export default function HistoryPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';
  const defaultHistoryCache = getCachedUrl(cacheScope, '/api/transactions?limit=120');
  const cachedMeta = getCachedData(cacheScope, 'tx_meta');
  const cachedAccs = getCachedData(cacheScope, 'tx_accounts') || [];

  const [items, setItems] = useState(() => defaultHistoryCache?.items || []);
  const [summary, setSummary] = useState(() => defaultHistoryCache?.summary || { totalExpense: 0, totalIncome: 0, totalTransfer: 0 });
  const [total, setTotal] = useState(() => defaultHistoryCache?.total || 0);
  const [loading, setLoading] = useState(() => !defaultHistoryCache);

  const [categories, setCategories] = useState(() => cachedMeta?.categories || []);
  const [paymentMethods, setPaymentMethods] = useState(() => cachedMeta?.paymentMethods || []);
  const [accounts, setAccounts] = useState(() => cachedAccs);

  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [hasSplits, setHasSplits] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [activeRemindKey, setActiveRemindKey] = useState(null);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/categories'),
      apiFetch('/api/payment-methods'),
      apiFetch('/api/accounts'),
    ])
      .then(([c, pm, a]) => {
        const cats = c.data || [];
        const pms = pm.data || [];
        const accs = a.data?.items || [];
        setCategories(cats);
        setPaymentMethods(pms);
        setAccounts(accs);
        setCachedData(cacheScope, 'tx_meta', { categories: cats, paymentMethods: pms });
        setCachedData(cacheScope, 'tx_accounts', accs);
      })
      .catch(() => {});
  }, [cacheScope]);

  const fetchHistory = useCallback(async ({ silent = false } = {}) => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (type) params.set('type', type);
    if (categoryId) params.set('categoryId', categoryId);
    if (paymentMethodId) params.set('paymentMethodId', paymentMethodId);
    if (accountId) params.set('accountId', accountId);
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);
    if (hasSplits) params.set('hasSplits', 'true');
    params.set('limit', '120');

    const reqUrl = `/api/transactions?${params.toString()}`;
    const cached = getCachedUrl(cacheScope, reqUrl);
    if (cached) {
      setItems(cached.items || []);
      setTotal(cached.total || 0);
      setSummary(cached.summary || { totalExpense: 0, totalIncome: 0, totalTransfer: 0 });
      setLoading(false);
    } else if (!silent) {
      setLoading(true);
    }

    try {
      const res = await apiFetch(reqUrl);
      if (res.data) {
        setCachedUrl(cacheScope, reqUrl, res.data);
      }
      setItems(res.data?.items || []);
      setTotal(res.data?.total || 0);
      setSummary(res.data?.summary || { totalExpense: 0, totalIncome: 0, totalTransfer: 0 });
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load history');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, search, type, categoryId, paymentMethodId, accountId, dateFrom, dateTo, hasSplits, toast]);

  useEffect(() => {
    if (!search.trim()) {
      fetchHistory();
      return undefined;
    }
    const timer = setTimeout(() => fetchHistory(), 180);
    return () => clearTimeout(timer);
  }, [search, fetchHistory]);

  useEffect(() => {
    const onRefresh = () => fetchHistory({ silent: true });
    window.addEventListener('hp-data-updated', onRefresh);
    return () => window.removeEventListener('hp-data-updated', onRefresh);
  }, [fetchHistory]);

  // Group items cleanly by calendar day (with daily expense subtotal like Money Tracker)
  const groupedDays = useMemo(() => {
    const groups = new Map();
    for (const tx of items) {
      const key = new Date(tx.transactionDate).toISOString().slice(0, 10);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          heading: formatDayHeading(tx.transactionDate),
          dayExpense: 0,
          dayIncome: 0,
          items: [],
        });
      }
      const g = groups.get(key);
      if (tx.type === 'expense') g.dayExpense += Number(tx.amount) || 0;
      if (tx.type === 'income') g.dayIncome += Number(tx.amount) || 0;
      g.items.push(tx);
    }
    return Array.from(groups.values());
  }, [items]);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/transactions/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Transaction deleted');
      window.dispatchEvent(new Event('hp-data-updated'));
      setDeleteTarget(null);
      fetchHistory();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setDeleting(false);
    }
  };

  const toggleSplitPaid = async (txId, splitId) => {
    haptic.tap();
    try {
      await apiFetch(`/api/transactions/${txId}/splits/${splitId}`, { method: 'PATCH', body: {} });
      haptic.success();
      toast.success('Split status updated');
      fetchHistory();
    } catch (err) {
      toast.error(err.message || 'Update failed');
    }
  };

  const buildSplitReminder = (tx, split) => {
    const amtText = formatMoney(split.amount, currency);
    const upiLine = user?.upiId
      ? `\nPay via UPI: upi://pay?pa=${encodeURIComponent(user.upiId)}&pn=${encodeURIComponent(user.name || 'Friend')}&am=${Number(split.amount).toFixed(2)}&cu=${currency}&tn=${encodeURIComponent(tx.title || 'Split share')}`
      : '';
    const msg = `Hey ${split.personName}! Friendly reminder for "${tx.title}" — your share is ${amtText}.${upiLine}\n(Sent from HP Expense Tracker)`;
    return {
      text: msg,
      whatsappUrl: `https://wa.me/?text=${encodeURIComponent(msg)}`,
    };
  };

  const handleCopyReminder = async (tx, split) => {
    const { text } = buildSplitReminder(tx, split);
    try {
      await navigator.clipboard?.writeText(text);
      haptic.success();
      toast.success(`Copied ${split.personName}'s reminder${user?.upiId ? ' with UPI link' : ''}!`);
      setActiveRemindKey(null);
    } catch {
      toast.info(text);
    }
  };

  const handleExportCsv = async () => {
    try {
      await downloadExportFile('csv', `hp-transactions-${new Date().toISOString().slice(0, 10)}.csv`);
      toast.success('CSV exported');
    } catch {
      toast.error('Export failed');
    }
  };

  const activeFiltersCount = [type, categoryId, paymentMethodId, accountId, dateFrom, dateTo, hasSplits].filter(Boolean).length;

  return (
    <div className="space-y-5 max-w-4xl mx-auto">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">History</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Search, filter, and settle shared bill splits across your entire ledger.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export CSV</span>
          </button>
          <Link
            to="/add"
            className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Entry
          </Link>
        </div>
      </div>

      {/* Search + Filter Toggle Bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes, merchants, amounts..."
            aria-label="Search transactions"
            className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>
        <button
          type="button"
          onClick={() => setShowFilters((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border text-xs font-semibold transition shrink-0 ${
            showFilters || activeFiltersCount > 0
              ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          <span>Filters{activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}</span>
        </button>
      </div>

      {/* 1-Tap Quick Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {[
          { id: 'all', label: 'All' },
          { id: 'expense', label: 'Expenses' },
          { id: 'income', label: 'Income' },
          { id: 'transfer', label: 'Transfers' },
          { id: 'splits', label: 'Splits Due' },
        ].map((pill) => {
          const active =
            pill.id === 'splits'
              ? hasSplits
              : pill.id === 'all'
                ? !type && !hasSplits
                : type === pill.id && !hasSplits;
          return (
            <button
              key={pill.id}
              type="button"
              onClick={() => {
                if (pill.id === 'splits') {
                  setHasSplits((v) => !v);
                  setType('');
                } else if (pill.id === 'all') {
                  setType('');
                  setHasSplits(false);
                } else {
                  setHasSplits(false);
                  setType(pill.id);
                }
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap border transition shrink-0 ${
                active
                  ? 'hp-accent-btn border-transparent'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#121217] text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
              }`}
            >
              {pill.label}
            </button>
          );
        })}
      </div>

      {/* Expandable Inline Filters */}
      {showFilters && (
        <div className="p-4 rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="Type"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          >
            <option value="">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="transfer">Transfers</option>
          </select>

          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-label="Category"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          >
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>{c.name}</option>
            ))}
          </select>

          <select
            value={paymentMethodId}
            onChange={(e) => setPaymentMethodId(e.target.value)}
            aria-label="Payment method"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          >
            <option value="">All methods</option>
            {paymentMethods.map((pm) => (
              <option key={pm._id} value={pm._id}>{pm.name}</option>
            ))}
          </select>

          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            aria-label="Account"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          >
            <option value="">All wallets</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>{a.name}</option>
            ))}
          </select>

          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          />

          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To"
            className="w-full min-w-0 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium"
          />

          <div className="col-span-1 min-[420px]:col-span-2 sm:col-span-3 flex items-center justify-between pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={hasSplits}
                onChange={(e) => setHasSplits(e.target.checked)}
                className="rounded accent-emerald-600"
              />
              <span>Only show split expenses</span>
            </label>

            {activeFiltersCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  setType('');
                  setCategoryId('');
                  setPaymentMethodId('');
                  setAccountId('');
                  setDateFrom('');
                  setDateTo('');
                  setHasSplits(false);
                }}
                className="text-xs font-semibold text-rose-500 hover:underline"
              >
                Reset filters
              </button>
            )}
          </div>
        </div>
      )}

      {/* Summary Line */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-zinc-500 dark:text-zinc-400 px-1">
        <span>
          <strong className="text-zinc-900 dark:text-zinc-100">{total}</strong> transaction{total === 1 ? '' : 's'}
        </span>
        <div className="flex items-center gap-3 tabular-nums">
          <span>Outflow: <strong className="text-zinc-900 dark:text-zinc-100">{formatDisplayMoney(summary.totalExpense, currency, privacyMode)}</strong></span>
          {summary.totalIncome > 0 && (
            <span>Inflow: <strong className="text-emerald-600 dark:text-emerald-400">+{formatDisplayMoney(summary.totalIncome, currency, privacyMode)}</strong></span>
          )}
        </div>
      </div>

      {/* Grouped Ledger */}
      {loading ? (
        <div className="space-y-3 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-24 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60" />)}
        </div>
      ) : groupedDays.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <p className="font-semibold text-sm">No matching transactions</p>
          <p className="text-xs text-zinc-500 mt-1">Try adjusting your search or tap + to add an entry.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {groupedDays.map((group) => (
            <div key={group.key} className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs font-bold text-zinc-700 dark:text-zinc-300">{group.heading}</h2>
                <span className="text-xs font-semibold text-zinc-500 tabular-nums">
                  {group.dayExpense > 0
                    ? formatDisplayMoney(group.dayExpense, currency, privacyMode)
                    : `+${formatDisplayMoney(group.dayIncome, currency, privacyMode)}`}
                </span>
              </div>

              <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800/80 overflow-hidden">
                {group.items.map((tx) => {
                  return (
                    <div key={tx._id} className="p-3.5 sm:p-4 hover:bg-zinc-50/70 dark:hover:bg-zinc-900/40 transition">
                      <div className="flex items-center justify-between gap-3">
                        <Link to={`/add?id=${tx._id}`} className="flex items-center gap-3 min-w-0 flex-1">
                          <MerchantAvatar tx={tx} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold truncate">{tx.title}</span>
                              {tx.recurringId && <Repeat className="w-3 h-3 text-emerald-500 shrink-0" />}
                              {tx.splits?.length > 0 && <Users className="w-3 h-3 text-indigo-500 shrink-0" />}
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 truncate">
                              {tx.type === 'transfer' ? (
                                <span className="truncate">
                                  Transfer &middot; {tx.accountId?.name || 'Wallet'} &rarr; {tx.toAccountId?.name || 'Wallet'}
                                </span>
                              ) : (
                                <>
                                  <span className="truncate">{tx.categoryId?.name || 'General'}</span>
                                  {tx.paymentMethodId?.name && (
                                    <span className="inline-flex items-center gap-1 shrink-0 text-zinc-600 dark:text-zinc-300">
                                      <span>&middot;</span>
                                      <PaymentMethodVisual method={tx.paymentMethodId} size="xs" />
                                      <span>{tx.paymentMethodId.name}</span>
                                    </span>
                                  )}
                                  {tx.accountId?.name && <span className="truncate">&middot; {tx.accountId.name}</span>}
                                </>
                              )}
                            </div>
                          </div>
                        </Link>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className={`text-sm font-bold tabular-nums ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : tx.type === 'transfer'
                                  ? 'text-indigo-600 dark:text-indigo-400'
                                  : 'text-zinc-900 dark:text-zinc-100'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : tx.type === 'expense' ? '-' : ''}
                            {formatDisplayMoney(tx.amount, currency, privacyMode)}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(tx)}
                            aria-label={`Delete ${tx.title}`}
                            className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-500/10 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Split Shares Strip + 1-Tap WhatsApp / UPI Reminder */}
                      {tx.splits?.length > 0 && (
                        <div className="mt-2.5 pl-13 flex flex-wrap items-center gap-1.5">
                          {tx.splits.map((s) => {
                            const remindKey = `${tx._id}_${s._id}`;
                            const isReminding = activeRemindKey === remindKey;
                            const { whatsappUrl } = buildSplitReminder(tx, s);
                            return (
                              <div key={s._id} className="inline-flex items-center gap-1 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => toggleSplitPaid(tx._id, s._id)}
                                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition ${
                                    s.isPaid
                                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300 line-through opacity-75'
                                      : 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                                  }`}
                                  title="Click to toggle settled status"
                                >
                                  {s.isPaid && <CheckCircle2 className="w-3 h-3" />}
                                  <span>{s.personName}: {formatDisplayMoney(s.amount, currency, privacyMode)}</span>
                                </button>
                                {!s.isPaid && !isReminding && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      haptic.light();
                                      setActiveRemindKey(remindKey);
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition"
                                    title={`Remind ${s.personName}`}
                                  >
                                    <MessageCircle className="w-3 h-3" />
                                    <span>Remind</span>
                                  </button>
                                )}
                                {!s.isPaid && isReminding && (
                                  <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-xs">
                                    <a
                                      href={whatsappUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={() => {
                                        haptic.tap();
                                        setActiveRemindKey(null);
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-semibold hover:bg-emerald-700"
                                    >
                                      <MessageCircle className="w-2.5 h-2.5" />
                                      WhatsApp
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() => handleCopyReminder(tx, s)}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 text-[10px] font-semibold hover:bg-zinc-200 dark:hover:bg-zinc-700"
                                    >
                                      <Copy className="w-2.5 h-2.5" />
                                      Copy{user?.upiId ? ' UPI' : ''}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setActiveRemindKey(null)}
                                      aria-label="Close reminder"
                                      className="p-0.5 text-zinc-400 hover:text-zinc-700"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete transaction?"
        message={`Delete "${deleteTarget?.title}" (${formatDisplayMoney(deleteTarget?.amount || 0, currency, privacyMode)})? Account balance will update automatically.`}
        confirmLabel="Delete"
        loading={deleting}
        onConfirm={confirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
