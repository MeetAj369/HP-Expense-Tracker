import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, getCachedUrl, setCachedData, setCachedUrl } from '../utils/metaCache';

const ICON_OPTIONS = [
  'tag', 'utensils', 'shopping-bag', 'car', 'fuel', 'receipt',
  'trending-up', 'film', 'heart-pulse', 'home', 'shopping-cart', 'book-open',
  'plane', 'tv', 'sparkles', 'briefcase', 'laptop', 'gift',
];

export default function CategoriesPage() {
  const { user } = useAuth();
  const cacheScope = user?.id || 'default';
  const toast = useToast();
  const initialCats = getCachedUrl(cacheScope, '/api/categories') || getCachedData(cacheScope, 'tx_meta')?.categories || [];
  const [categories, setCategories] = useState(() => initialCats);
  const [name, setName] = useState('');
  const [type, setType] = useState('expense');
  const [icon, setIcon] = useState('tag');
  const [color, setColor] = useState('#059669');
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const loadCategories = useCallback(async () => {
    try {
      const res = await apiFetch('/api/categories');
      const list = res.data || [];
      setCategories(list);
      setCachedUrl(cacheScope, '/api/categories', list);
      const prevMeta = getCachedData(cacheScope, 'tx_meta') || {};
      setCachedData(cacheScope, 'tx_meta', { ...prevMeta, categories: list });
    } catch {
      // ignore
    }
  }, [cacheScope]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!name.trim()) return toast.error('Category name required');
    setSaving(true);
    try {
      await apiFetch('/api/categories', { method: 'POST', body: { name: name.trim(), type, icon, color } });
      toast.success('Category added');
      setName('');
      loadCategories();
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
      await apiFetch(`/api/categories/${deleteTarget._id}`, { method: 'DELETE' });
      toast.success('Category deleted');
      setDeleteTarget(null);
      loadCategories();
    } catch (err) {
      toast.error(err.message || 'Failed');
    } finally {
      setSaving(false);
    }
  };

  const customCats = categories.filter((c) => !c.isDefault);
  const systemCats = categories.filter((c) => c.isDefault);

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">Categories</h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Create custom expense or income categories alongside built-in defaults.
        </p>
      </div>

      <form onSubmit={handleCreate} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Custom category name (e.g. Pets, Side Hustle)"
            className="sm:col-span-2 px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          >
            <option value="expense">Expense</option>
            <option value="income">Income</option>
            <option value="both">Both</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {ICON_OPTIONS.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setIcon(ic)}
                className={`p-2 rounded-xl border transition ${
                  icon === ic
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
                }`}
              >
                <DynamicIcon name={ic} className="w-4 h-4" />
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {['#059669', '#4c6fff', '#ef4444', '#f59e0b', '#8b5cf6', '#ec4899'].map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className={`w-6 h-6 rounded-full border-2 ${color === c ? 'border-zinc-900 dark:border-white scale-110' : 'border-transparent'}`}
                style={{ backgroundColor: c }}
              />
            ))}
            <button
              type="submit"
              disabled={saving}
              className="ml-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              Add Category
            </button>
          </div>
        </div>
      </form>

      {customCats.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Your Custom Categories</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {customCats.map((c) => (
              <div key={c._id} className="p-3.5 rounded-2xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center text-white" style={{ backgroundColor: c.color }}>
                    <DynamicIcon name={c.icon} className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold">{c.name}</div>
                    <div className="text-[11px] text-zinc-400 capitalize">{c.type}</div>
                  </div>
                </div>
                <button type="button" onClick={() => setDeleteTarget(c)} className="p-1.5 text-zinc-400 hover:text-rose-500">
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-2.5">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">System Default Categories ({systemCats.length})</h2>
        <div className="flex flex-wrap gap-2">
          {systemCats.map((c) => (
            <div
              key={c._id}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 text-xs font-semibold"
            >
              <DynamicIcon name={c.icon} className="w-3.5 h-3.5" style={{ color: c.color }} />
              <span>{c.name}</span>
              <span className="text-[10px] text-zinc-400 capitalize">({c.type})</span>
            </div>
          ))}
        </div>
      </section>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete custom category?"
        message={`Delete "${deleteTarget?.name}"? Existing transactions remain preserved.`}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
