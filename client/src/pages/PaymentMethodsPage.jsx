import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import PaymentMethodVisual, { getPaymentMethodMeta } from '../components/PaymentMethodVisual';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, setCachedData } from '../utils/metaCache';

export default function PaymentMethodsPage() {
  const { user } = useAuth();
  const cacheScope = user?.id || 'default';
  const toast = useToast();
  const [methods, setMethods] = useState(() => getCachedData(cacheScope, 'tx_meta')?.paymentMethods || []);
  const [loading, setLoading] = useState(() => !(getCachedData(cacheScope, 'tx_meta')?.paymentMethods?.length));
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('credit-card');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadMethods = useCallback(async () => {
    try {
      const res = await apiFetch('/api/payment-methods');
      const list = Array.isArray(res.data) ? res.data : res.data?.items || [];
      setMethods(list);
      const prevMeta = getCachedData(cacheScope, 'tx_meta') || {};
      setCachedData(cacheScope, 'tx_meta', { ...prevMeta, paymentMethods: list });
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [cacheScope]);

  useEffect(() => {
    loadMethods();
  }, [loadMethods]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Name required');
    setSaving(true);
    try {
      await apiFetch('/api/payment-methods', { method: 'POST', body: { name: name.trim(), icon } });
      toast.success('Payment method added');
      setName('');
      loadMethods();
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
      await apiFetch(`/api/payment-methods/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Deleted');
      setDeleteTarget(null);
      loadMethods();
    } catch (err) {
      toast.error(err.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const customPms = methods.filter((m) => !m.isDefault && Boolean(m.userId));
  const systemPms = methods.filter((m) => m.isDefault || !m.userId);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Payment Methods</h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Add custom payment channels (e.g. RuPay UPI, Simpl Pay Later) alongside defaults.
        </p>
      </div>

      <form onSubmit={handleCreate} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-wrap items-center gap-3">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. RuPay Credit UPI, Sodexo"
          className="w-full sm:flex-1 sm:min-w-[200px] min-w-0 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
        />
        <select
          value={icon}
          onChange={(e) => setIcon(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
        >
          <option value="smartphone">UPI / Phone</option>
          <option value="credit-card">Card</option>
          <option value="banknote">Cash</option>
          <option value="landmark">Bank</option>
          <option value="wallet">Wallet</option>
          <option value="repeat">Auto Debit</option>
        </select>
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl hp-accent-btn text-xs font-semibold">
          <Plus className="w-4 h-4" />
          Add Method
        </button>
      </form>

      {customPms.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Your Custom Methods</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {customPms.map((m) => {
              const meta = getPaymentMethodMeta(m);
              return (
                <div key={m._id} className="relative overflow-hidden p-4 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
                  <div className={`h-1 inset-x-0 top-0 absolute bg-gradient-to-r ${meta.barColor}`} />
                  <div className="flex items-center gap-3 min-w-0">
                    <PaymentMethodVisual method={m} size="lg" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold truncate">{m.name}</div>
                      <div className="text-[11px] text-zinc-400 truncate">{meta.tagline}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => setDeleteTarget(m)} className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10 transition shrink-0">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">
          Payment Channels {loading && systemPms.length === 0 ? '' : `(${systemPms.length})`}
        </h2>
        {loading && systemPms.length === 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 animate-pulse">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-16 rounded-2xl bg-zinc-200/70 dark:bg-zinc-800/60" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {systemPms.map((m) => {
              const meta = getPaymentMethodMeta(m);
              return (
                <div
                  key={m._id}
                  className="relative overflow-hidden p-3.5 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 flex items-center gap-3 shadow-xs hover:border-zinc-300 dark:hover:border-zinc-700 transition"
                >
                  <div className={`h-1 inset-x-0 top-0 absolute bg-gradient-to-r ${meta.barColor}`} />
                  <PaymentMethodVisual method={m} size="md" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold truncate">{m.name}</div>
                    <div className="text-[10px] sm:text-[11px] text-zinc-400 truncate">{meta.tagline}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete custom method?"
        message={`Delete "${deleteTarget?.name}"?`}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
