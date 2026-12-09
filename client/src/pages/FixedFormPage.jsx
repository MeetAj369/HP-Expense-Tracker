import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChevronLeft, Trash2 } from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import PaymentMethodVisual from '../components/PaymentMethodVisual';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, getCachedUrl, setCachedData } from '../utils/metaCache';
import { getCurrencyMeta, toInputDate } from '../utils/format';

export default function FixedFormPage() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const nameRef = useRef(null);

  const initialKind = searchParams.get('kind') || 'fixed';
  const currencyMeta = getCurrencyMeta(user?.currency || 'INR');
  const cacheScope = user?.id || 'default';
  const cachedMeta = getCachedData(cacheScope, 'tx_meta');
  const cachedAccs = getCachedData(cacheScope, 'tx_accounts') || [];
  const cachedFixedItem = id ? getCachedUrl(cacheScope, '/api/recurring')?.items?.find((x) => x._id === id) : null;

  const [categories, setCategories] = useState(() => cachedMeta?.categories || []);
  const [paymentMethods, setPaymentMethods] = useState(() => cachedMeta?.paymentMethods || []);
  const [accounts, setAccounts] = useState(() => cachedAccs);

  const [kind, setKind] = useState(() => cachedFixedItem?.kind || initialKind);
  const [type, setType] = useState(() => cachedFixedItem?.type || (initialKind === 'income' ? 'income' : 'expense'));
  const [title, setTitle] = useState(() => cachedFixedItem?.title || '');
  const [amount, setAmount] = useState(() => (cachedFixedItem ? String(cachedFixedItem.amount) : ''));
  const [categoryId, setCategoryId] = useState(() => cachedFixedItem?.categoryId?._id || cachedFixedItem?.categoryId || '');
  const [paymentMethodId, setPaymentMethodId] = useState(() => {
    if (cachedFixedItem) return cachedFixedItem.paymentMethodId?._id || cachedFixedItem.paymentMethodId || '';
    const pms = cachedMeta?.paymentMethods || [];
    const bankPm = pms.find((p) => p.name.toLowerCase() === 'bank transfer') || pms[0];
    return bankPm?._id || '';
  });
  const [accountId, setAccountId] = useState(() => {
    if (cachedFixedItem) return cachedFixedItem.accountId?._id || cachedFixedItem.accountId || '';
    return cachedAccs[0]?._id || '';
  });
  const [frequency, setFrequency] = useState(() => cachedFixedItem?.frequency || 'monthly');
  const [paymentDay, setPaymentDay] = useState(() => String(cachedFixedItem?.paymentDay || new Date().getDate()));
  const [startDate, setStartDate] = useState(() => (cachedFixedItem ? toInputDate(cachedFixedItem.startDate) : toInputDate(new Date())));
  const [endDate, setEndDate] = useState(() => (cachedFixedItem?.endDate ? toInputDate(cachedFixedItem.endDate) : ''));
  const [isActive, setIsActive] = useState(() => (cachedFixedItem ? Boolean(cachedFixedItem.isActive) : true));
  const [note, setNote] = useState(() => cachedFixedItem?.note || '');

  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch('/api/categories'),
      apiFetch('/api/payment-methods'),
      apiFetch('/api/accounts'),
    ]).then(([c, pm, a]) => {
      const cats = c.data || [];
      const pms = pm.data || [];
      const accs = a.data?.items || [];
      setCategories(cats);
      setPaymentMethods(pms);
      setAccounts(accs);
      setCachedData(cacheScope, 'tx_meta', { categories: cats, paymentMethods: pms });
      setCachedData(cacheScope, 'tx_accounts', accs);

      if (!id) {
        const bankPm = pms.find((p) => p.name.toLowerCase() === 'bank transfer') || pms[0];
        if (bankPm) setPaymentMethodId((prev) => prev || bankPm._id);
        if (accs[0]) setAccountId((prev) => prev || accs[0]._id);
      }
    });

    if (id) {
      apiFetch(`/api/recurring/${id}`).then((res) => {
        const item = res.data;
        if (!item) return;
        setKind(item.kind || 'fixed');
        setType(item.type || 'expense');
        setTitle(item.title || '');
        setAmount(String(item.amount));
        setCategoryId(item.categoryId?._id || item.categoryId || '');
        setPaymentMethodId(item.paymentMethodId?._id || item.paymentMethodId || '');
        setAccountId(item.accountId?._id || item.accountId || '');
        setFrequency(item.frequency || 'monthly');
        setPaymentDay(String(item.paymentDay || 1));
        setStartDate(toInputDate(item.startDate));
        setEndDate(item.endDate ? toInputDate(item.endDate) : '');
        setIsActive(Boolean(item.isActive));
        setNote(item.note || '');
      });
    }

    setTimeout(() => nameRef.current?.focus(), 60);
  }, [cacheScope, id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!title.trim() || Number(amount) <= 0) {
      toast.error('Please enter both name and valid amount.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        kind,
        type,
        title: title.trim(),
        amount: Number(amount),
        categoryId: categoryId || null,
        paymentMethodId: paymentMethodId || null,
        accountId: accountId || null,
        frequency,
        paymentDay: Number(paymentDay) || 1,
        startDate,
        nextDate: startDate,
        endDate: endDate || null,
        isActive,
        note: note.trim(),
      };

      if (id) {
        await apiFetch(`/api/recurring/${id}`, { method: 'PUT', body: payload });
        toast.success('Fixed item updated');
      } else {
        await apiFetch('/api/recurring', { method: 'POST', body: payload });
        toast.success('Fixed expense added');
      }
      navigate(-1);
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/recurring/${id}`, { method: 'DELETE' });
      toast.success('Deleted');
      navigate('/fixed');
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setSaving(false);
      setDeleteOpen(false);
    }
  };

  const filteredCats = categories.filter((c) => c.type === type || c.type === 'both');

  return (
    <div className="max-w-xl mx-auto pb-12">
      <div className="flex items-center justify-between gap-2 mb-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Back"
            className="p-2 -ml-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">
            {id ? 'Edit fixed item' : 'New fixed item'}
          </h1>
        </div>

        {id && (
          <button
            type="button"
            onClick={() => setDeleteOpen(true)}
            className="p-2.5 rounded-xl text-rose-600 hover:bg-rose-500/10"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Kind Selector */}
        <div className="grid grid-cols-3 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900">
          {[
            { id: 'fixed', label: 'Fixed Bill / SIP', txType: 'expense' },
            { id: 'subscription', label: 'Subscription', txType: 'expense' },
            { id: 'income', label: 'Fixed Income', txType: 'income' },
          ].map((k) => (
            <button
              key={k.id}
              type="button"
              onClick={() => {
                setKind(k.id);
                setType(k.txType);
              }}
              className={`py-2 rounded-xl text-xs font-semibold transition ${
                kind === k.id
                  ? 'bg-white dark:bg-zinc-800 text-emerald-600 dark:text-emerald-400 shadow-xs'
                  : 'text-zinc-500'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Name</label>
          <input
            ref={nameRef}
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Mutual Fund SIP, Home Loan EMI, Netflix"
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Amount</label>
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 focus-within:ring-2 focus-within:ring-emerald-500">
            <span className="font-bold text-zinc-400">{currencyMeta.symbol}</span>
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent text-lg font-bold tabular-nums focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-500 mb-2">Category</label>
          <div className="grid grid-cols-3 gap-2">
            {filteredCats.map((cat) => {
              const selected = categoryId === cat._id;
              return (
                <button
                  key={cat._id}
                  type="button"
                  onClick={() => setCategoryId(selected ? '' : cat._id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    selected
                      ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <DynamicIcon name={cat.icon} className="w-3.5 h-3.5 shrink-0" style={{ color: cat.color }} />
                  <span className="truncate">{cat.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-500 mb-2">Payment Method</label>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {paymentMethods.map((pm) => {
              const selected = paymentMethodId === pm._id;
              return (
                <button
                  key={pm._id}
                  type="button"
                  onClick={() => setPaymentMethodId(selected ? '' : pm._id)}
                  className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    selected
                      ? 'hp-accent-border hp-accent-soft'
                      : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <PaymentMethodVisual method={pm} size="sm" />
                  <span className="truncate">{pm.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Frequency</label>
            <select
              value={frequency}
              onChange={(e) => setFrequency(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Payment day of month</label>
            <input
              type="number"
              min="1"
              max="31"
              value={paymentDay}
              onChange={(e) => setPaymentDay(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
            <p className="text-[11px] text-zinc-400 mt-1">Days 29–31 fall on the last day of shorter months.</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Start date</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1.5">End date (optional)</label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-zinc-500 mb-1.5">Linked Account</label>
          <select
            value={accountId}
            onChange={(e) => setAccountId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          >
            <option value="">None</option>
            {accounts.map((a) => (
              <option key={a._id} value={a._id}>{a.name}</option>
            ))}
          </select>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold">Active</div>
            <div className="text-xs text-zinc-500">Paused items don&apos;t count toward your commitment.</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isActive}
            onClick={() => setIsActive((v) => !v)}
            className={`w-11 h-6 rounded-full p-0.5 transition ${isActive ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
          >
            <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${isActive ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm shadow-emerald-600/20 transition disabled:opacity-60"
        >
          {saving ? 'Saving...' : id ? 'Save changes' : 'Add fixed expense'}
        </button>
      </form>

      <ConfirmModal
        open={deleteOpen}
        title="Delete fixed item?"
        message="This stops future tracking for this recurring item."
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteOpen(false)}
      />
    </div>
  );
}
