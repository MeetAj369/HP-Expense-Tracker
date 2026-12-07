import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';

export default function PaymentMethodsPage() {
  const toast = useToast();
  const [methods, setMethods] = useState([]);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState('credit-card');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadMethods = useCallback(async () => {
    try {
      const res = await apiFetch('/api/payment-methods');
      setMethods(res.data || []);
    } catch {
      // ignore
    }
  }, []);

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

  const customPms = methods.filter((m) => !m.isDefault);
  const systemPms = methods.filter((m) => m.isDefault);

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
        <button type="submit" disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
          <Plus className="w-4 h-4" />
          Add Method
        </button>
      </form>

      {customPms.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Your Custom Methods</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customPms.map((m) => (
              <div key={m._id} className="p-3.5 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
                    <DynamicIcon name={m.icon} className="w-4 h-4" />
                  </div>
                  <span className="text-sm font-semibold">{m.name}</span>
                </div>
                <button type="button" onClick={() => setDeleteTarget(m)} className="p-1.5 text-zinc-400 hover:text-rose-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Built-In Methods ({systemPms.length})</h2>
        <div className="flex flex-wrap gap-2">
          {systemPms.map((m) => (
            <div
              key={m._id}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
            >
              <DynamicIcon name={m.icon} className="w-3.5 h-3.5 text-emerald-600" />
              <span>{m.name}</span>
            </div>
          ))}
        </div>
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
