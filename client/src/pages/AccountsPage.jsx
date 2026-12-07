import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, ArrowLeftRight, Wallet } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { formatMoney } from '../utils/format';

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
  const toast = useToast();
  const currency = user?.currency || 'INR';

  const [accounts, setAccounts] = useState([]);
  const [totalBalance, setTotalBalance] = useState(0);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [name, setName] = useState('');
  const [type, setType] = useState('bank');
  const [openingBalance, setOpeningBalance] = useState('');
  const [creditLimit, setCreditLimit] = useState('');
  const [color, setColor] = useState('#059669');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/accounts');
      setAccounts(res.data?.items || []);
      setTotalBalance(res.data?.totalBalance || 0);
    } catch (err) {
      toast.error(err.message || 'Failed to load wallets');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAccounts();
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
            to="/add"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-indigo-500" />
            Transfer
          </Link>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
          >
            <Plus className="w-4 h-4" />
            New Account
          </button>
        </div>
      </div>

      {/* Net Liquid Balance Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-zinc-900 to-zinc-800 dark:from-[#121217] dark:to-zinc-900 text-white border border-zinc-800 p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-zinc-400">Combined Net Balance</div>
          <div className="font-display font-extrabold text-3xl sm:text-4xl tabular-nums mt-1">
            {formatMoney(totalBalance, currency)}
          </div>
        </div>
        <div className="text-xs text-zinc-300">
          Transfers between your accounts are automatically excluded from income &amp; expense KPIs.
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
            const usedCredit = acc.type === 'credit' ? Math.max(0, -Number(acc.currentBalance)) : 0;
            const utilPct = acc.creditLimit > 0 ? Math.min(100, Math.round((usedCredit / acc.creditLimit) * 100)) : 0;
            return (
              <div
                key={acc._id}
                className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <div
                        className="w-11 h-11 rounded-2xl flex items-center justify-center text-white"
                        style={{ backgroundColor: acc.color || meta.color }}
                      >
                        <DynamicIcon name={acc.icon || meta.icon} className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="font-bold text-sm">{acc.name}</div>
                        <div className="text-[11px] text-zinc-400">{meta.label}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(acc)}
                      className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-5">
                    <div className="text-[11px] text-zinc-500">Current Balance</div>
                    <div
                      className={`font-display font-extrabold text-2xl tabular-nums mt-0.5 ${
                        acc.currentBalance < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                      }`}
                    >
                      {formatMoney(acc.currentBalance, currency)}
                    </div>
                  </div>

                  {acc.type === 'credit' && acc.creditLimit > 0 && (
                    <div className="mt-3">
                      <div className="flex justify-between text-[11px] text-zinc-500 mb-1">
                        <span>Credit Utilization ({utilPct}%)</span>
                        <span>Limit {formatMoney(acc.creditLimit, currency)}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                        <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${utilPct}%` }} />
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between text-xs text-zinc-500">
                  <span>{acc.txCount || 0} transaction(s)</span>
                  <Link to={`/history`} className="font-semibold text-emerald-600 dark:text-emerald-400 hover:underline">
                    View ledger &rarr;
                  </Link>
                </div>
              </div>
            );
          })}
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
