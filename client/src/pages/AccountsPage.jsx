import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, ArrowLeftRight, Wallet, Pencil, X } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedUrl, setCachedData, setCachedUrl } from '../utils/metaCache';
import { formatDisplayMoney } from '../utils/format';

const TYPE_META = {
  bank: { label: 'Bank Account', icon: 'landmark', color: '#4c6fff' },
  cash: { label: 'Cash Wallet', icon: 'banknote', color: '#f59e0b' },
  wallet: { label: 'Mobile Wallet', icon: 'smartphone', color: '#059669' },
  credit: { label: 'Credit Card', icon: 'credit-card', color: '#8b5cf6' },
  debit: { label: 'Debit Card', icon: 'credit-card', color: '#0ea5e9' },
  other: { label: 'Other', icon: 'wallet', color: '#64748b' },
};

export default function AccountsPage() {
  const { user } = useAuth();
  const { privacyMode } = useTheme();
  const toast = useToast();
  const currency = user?.currency || 'INR';
  const cacheScope = user?.id || 'default';
  const cachedAccounts = getCachedUrl(cacheScope, '/api/accounts');

  const [accounts, setAccounts] = useState(() => cachedAccounts?.items || []);
  const [totalBalance, setTotalBalance] = useState(() => cachedAccounts?.totalBalance || 0);
  const [loading, setLoading] = useState(() => !cachedAccounts);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState('bank');
  const [openingBalance, setOpeningBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [color, setColor] = useState('#059669');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [editTarget, setEditTarget] = useState(null);
  const [editName, setEditName] = useState('');
  const [editBalance, setEditBalance] = useState('');
  const [editCreditLimit, setEditCreditLimit] = useState('');
  const [editColor, setEditColor] = useState('#059669');

  const loadAccounts = useCallback(async ({ silent = false } = {}) => {
    const cached = getCachedUrl(cacheScope, '/api/accounts');
    if (cached) {
      setAccounts(cached.items || []);
      setTotalBalance(cached.totalBalance || 0);
      setLoading(false);
    } else if (!silent) {
      setLoading(true);
    }
    try {
      const res = await apiFetch('/api/accounts');
      if (res.data) {
        setCachedUrl(cacheScope, '/api/accounts', res.data);
        setCachedData(cacheScope, 'tx_accounts', res.data.items || []);
      }
      setAccounts(res.data?.items || []);
      setTotalBalance(res.data?.totalBalance || 0);
    } catch (err) {
      if (!cached) toast.error(err.message || 'Failed to load wallets');
    } finally {
      setLoading(false);
    }
  }, [cacheScope, toast]);

  useEffect(() => {
    loadAccounts();
    const onRefresh = () => loadAccounts({ silent: true });
    window.addEventListener('hp-data-updated', onRefresh);
    return () => window.removeEventListener('hp-data-updated', onRefresh);
  }, [loadAccounts]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Account name is required.');
    setSaving(true);
    try {
      await apiFetch('/api/accounts', {
        method: 'POST',
        body: {
          name: name.trim(),
          type,
          openingBalance: Number(openingBalance) || 0,
          creditLimit: type === 'credit' ? Number(creditLimit) || 0 : 0,
          icon: TYPE_META[type]?.icon || 'wallet',
          color,
        },
      });
      toast.success('Wallet created');
      setName('');
      setOpeningBalance('');
      setCreditLimit('');
      setShowAdd(false);
      loadAccounts();
    } catch (err) {
      toast.error(err.message || 'Create failed');
    } finally {
      setSaving(false);
    }
  };

  const openEditModal = (acc) => {
    setEditTarget(acc);
    setEditName(acc.name || '');
    setEditBalance(String(acc.currentBalance ?? 0));
    setEditCreditLimit(String(acc.creditLimit ?? 0));
    setEditColor(acc.color || TYPE_META[acc.type]?.color || '#059669');
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editTarget || !editName.trim()) return toast.error('Account name is required.');
    setSaving(true);
    try {
      await apiFetch(`/api/accounts/${editTarget._id}`, {
        method: 'PUT',
        body: {
          name: editName.trim(),
          currentBalance: Number(editBalance) || 0,
          creditLimit: editTarget.type === 'credit' ? Number(editCreditLimit) || 0 : 0,
          color: editColor,
        },
      });
      toast.success('Wallet updated');
      setEditTarget(null);
      window.dispatchEvent(new Event('hp-data-updated'));
      loadAccounts();
    } catch (err) {
      toast.error(err.message || 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await apiFetch(`/api/accounts/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Account removed');
      setDeleteTarget(null);
      loadAccounts();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Accounts &amp; Wallets</h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Track live balances across bank accounts, UPI wallets, cash &amp; credit cards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/add?type=transfer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-500" />
            Transfer
          </Link>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl hp-accent-btn text-xs font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            New Account
          </button>
        </div>
      </div>

      {/* Net Liquid Balance Banner */}
      <div className="hp-wealth-card rounded-3xl text-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hp-animate-in">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-white/80">Combined Net Balance</div>
          <div className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums mt-1">
            {formatDisplayMoney(totalBalance, currency, privacyMode)}
          </div>
        </div>
        <div className="text-xs text-white/85 max-w-xs leading-relaxed">
          Transfers between your accounts are automatically excluded from income &amp; expense totals.
        </div>
      </div>

      {/* Add Wallet Inline Card */}
      {showAdd && (
        <form onSubmit={handleCreate} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <h2 className="font-display font-bold text-base">Create Wallet / Account</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. HDFC Savings"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
            <select
              value={type}
              onChange={(e) => {
                setType(e.target.value);
                setColor(TYPE_META[e.target.value]?.color || '#059669');
              }}
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              {Object.entries(TYPE_META).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              value={openingBalance}
              onChange={(e) => setOpeningBalance(e.target.value)}
              placeholder="Opening balance (₹)"
              className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
            {type === 'credit' ? (
              <input
                type="number"
                step="1"
                value={creditLimit}
                onChange={(e) => setCreditLimit(e.target.value)}
                placeholder="Credit Limit (₹)"
                className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
              />
            ) : (
              <div className="flex items-center gap-2">
                {['#059669', '#4c6fff', '#f59e0b', '#8b5cf6', '#ef4444'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={`w-7 h-7 rounded-full border-2 ${color === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
              {saving ? 'Creating...' : 'Save Account'}
            </button>
          </div>
        </form>
      )}

      {/* Account Cards */}
      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {[1, 2, 3].map((i) => <div key={i} className="h-40 rounded-3xl bg-zinc-200/70 dark:bg-zinc-800/60" />)}
        </div>
      ) : accounts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-10 text-center">
          <Wallet className="w-8 h-8 text-zinc-400 mx-auto mb-2" />
          <p className="font-semibold text-sm">No accounts created yet</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((acc) => {
            const meta = TYPE_META[acc.type] || TYPE_META.other;
            const accentHex = acc.color || meta.color;
            const usedCredit = acc.type === 'credit' ? Math.max(0, -Number(acc.currentBalance)) : 0;
            const utilPct = acc.creditLimit > 0 ? Math.min(100, Math.round((usedCredit / acc.creditLimit) * 100)) : 0;
            return (
              <div
                key={acc._id}
                className="group relative overflow-hidden rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between shadow-xs hover:shadow-md transition hp-animate-in"
                style={{
                  backgroundImage: `radial-gradient(circle at 95% 8%, ${accentHex}1f, transparent 58%)`,
                }}
              >
                <div className="h-1.5 w-full rounded-full mb-4" style={{ background: `linear-gradient(90deg, ${accentHex}, ${accentHex}66)` }} />

                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white shrink-0 shadow-xs"
                        style={{ backgroundColor: accentHex }}
                      >
                        <DynamicIcon name={acc.icon || meta.icon} className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{acc.name}</div>
                        <div className="text-[11px] text-zinc-400 flex items-center gap-1.5">
                          <span>{meta.label}</span>
                          <span>&bull;</span>
                          <span>{acc.txCount || 0} tx</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        aria-label={`Edit ${acc.name}`}
                        onClick={() => openEditModal(acc)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${acc.name}`}
                        onClick={() => setDeleteTarget(acc)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-zinc-500">Current Balance</div>
                      <div
                        className={`font-display font-extrabold text-2xl tabular-nums mt-0.5 truncate ${
                          acc.currentBalance < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                        }`}
                      >
                        {formatDisplayMoney(acc.currentBalance, currency, privacyMode)}
                      </div>
                    </div>
                    {(acc.type === 'bank' || acc.type === 'credit' || acc.type === 'debit') && (
                      <div className="w-8 h-6 rounded-md border border-zinc-300/70 dark:border-zinc-700/80 bg-zinc-100/70 dark:bg-zinc-800/60 shrink-0" aria-hidden="true" />
                    )}
                  </div>

                  {acc.type === 'credit' && acc.creditLimit > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
                        <span>Credit Utilization ({utilPct}%)</span>
                        <span>Limit {formatDisplayMoney(acc.creditLimit, currency, privacyMode)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full transition-all duration-300" style={{ width: `${utilPct}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => openEditModal(acc)}
                    className="font-semibold text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white transition"
                  >
                    Adjust balance
                  </button>
                  <div className="flex items-center gap-3">
                    <Link
                      to={`/add?type=transfer&from=${acc._id}`}
                      className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      Transfer
                    </Link>
                    <Link to="/history" className="font-semibold hp-accent-text hover:underline">
                      Ledger &rarr;
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Adjust Balance / Edit Wallet Bottom Sheet Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => setEditTarget(null)}
        >
          <form
            onSubmit={handleUpdate}
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#121217] border-t sm:border border-zinc-200 dark:border-zinc-800 p-5 pb-safe space-y-4 shadow-2xl hp-sheet-in"
          >
            <div className="w-10 h-1 rounded-full bg-zinc-300 dark:bg-zinc-700 mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Edit Wallet</h3>
              <button type="button" onClick={() => setEditTarget(null)} className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-500 mb-1">Wallet Name</label>
              <input
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-zinc-500 mb-1">Current Balance</label>
              <input
                type="number"
                step="0.01"
                required
                value={editBalance}
                onChange={(e) => setEditBalance(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-base font-bold tabular-nums"
              />
            </div>
            {editTarget.type === 'credit' && (
              <div>
                <label className="block text-xs font-semibold text-zinc-500 mb-1">Credit Limit</label>
                <input
                  type="number"
                  step="1"
                  value={editCreditLimit}
                  onChange={(e) => setEditCreditLimit(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
                />
              </div>
            )}
            <div className="flex items-center gap-2">
              {['#059669', '#4c6fff', '#f59e0b', '#8b5cf6', '#ef4444'].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setEditColor(c)}
                  className={`w-7 h-7 rounded-full border-2 ${editColor === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent'}`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setEditTarget(null)} className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold">
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete wallet?"
        message={`Remove "${deleteTarget?.name}"? Existing transactions remain in your ledger safely.`}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
