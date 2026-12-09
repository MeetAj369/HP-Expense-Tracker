import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ChevronLeft, Trash2, Sparkles, Users, Image as ImageIcon, Plus, X, ChevronDown, Check
} from 'lucide-react';
import DynamicIcon from '../components/DynamicIcon';
import ConfirmModal from '../components/ConfirmModal';
import PaymentMethodVisual, { getPaymentMethodMeta } from '../components/PaymentMethodVisual';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getCachedData, setCachedData } from '../utils/metaCache';
import { unlockNotificationAudio } from '../utils/notify';
import { getCurrencyMeta, toInputDate } from '../utils/format';
import { parseQuickEntry } from '../utils/nlpParser';
import { enqueueOfflineTransaction } from '../utils/offlineQueue';

export default function AddTransactionPage() {
  const { user, isOnline } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const amountInputRef = useRef(null);

  const editId = searchParams.get('id');
  const recurringId = searchParams.get('recurring');
  const recurringDateParam = searchParams.get('date');
  const initialQuickParam = searchParams.get('quick');
  const initialTypeParam = searchParams.get('type');
  const initialFromParam = searchParams.get('from');

  const cacheScope = user?.id || 'default';
  const initialMetaCache = getCachedData(cacheScope, 'tx_meta');
  const initialAccCache = getCachedData(cacheScope, 'tx_accounts') || getCachedData(cacheScope, 'dashboard_this_month')?.accounts || [];

  const [categories, setCategories] = useState(() => initialMetaCache?.categories || []);
  const [paymentMethods, setPaymentMethods] = useState(() => initialMetaCache?.paymentMethods || []);
  const [accounts, setAccounts] = useState(() => initialAccCache);

  const [type, setType] = useState(
    ['expense', 'income', 'transfer'].includes(initialTypeParam) ? initialTypeParam : 'expense'
  );
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [paymentMethodId, setPaymentMethodId] = useState(() => {
    const pms = initialMetaCache?.paymentMethods || [];
    const upi = pms.find((p) => p.name.toLowerCase() === 'upi') || pms[0];
    return !editId && !recurringId && upi ? upi._id : '';
  });
  const [accountId, setAccountId] = useState(() => {
    if (editId || recurringId) return '';
    const pref = initialFromParam && initialAccCache.find((a) => a._id === initialFromParam);
    return pref ? pref._id : initialAccCache[0]?._id || '';
  });
  const [toAccountId, setToAccountId] = useState(() => {
    if (editId || recurringId) return '';
    const pref = initialFromParam && initialAccCache.find((a) => a._id === initialFromParam);
    if (pref) return initialAccCache.find((a) => a._id !== pref._id)?._id || '';
    return initialAccCache[1]?._id || '';
  });
  const [title, setTitle] = useState('');
  const [merchant, setMerchant] = useState('');
  const [note, setNote] = useState('');
  const [transactionDate, setTransactionDate] = useState(toInputDate(new Date()));
  const [receiptDataUrl, setReceiptDataUrl] = useState('');
  const [splits, setSplits] = useState([]);
  const [showSplits, setShowSplits] = useState(false);

  const [showQuickEntry, setShowQuickEntry] = useState(Boolean(initialQuickParam));
  const [quickText, setQuickText] = useState(initialQuickParam || '');
  const [pageTitle, setPageTitle] = useState('Add Transaction');
  const [saving, setSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const currencyMeta = getCurrencyMeta(user?.currency || 'INR');

  useEffect(() => {
    let mounted = true;
    async function loadMeta() {
      try {
        const [catRes, pmRes, accRes] = await Promise.all([
          apiFetch('/api/categories'),
          apiFetch('/api/payment-methods'),
          apiFetch('/api/accounts'),
        ]);
        if (!mounted) return;
        const cats = catRes.data || [];
        const pms = pmRes.data || [];
        const accs = accRes.data?.items || [];
        setCategories(cats);
        setPaymentMethods(pms);
        setAccounts(accs);
        setCachedData(cacheScope, 'tx_meta', { categories: cats, paymentMethods: pms });
        setCachedData(cacheScope, 'tx_accounts', accs);

        // Sensible defaults for fresh entry (only fill if still unset so quick user clicks aren't overridden)
        if (!editId && !recurringId) {
          const upiPm = pms.find((p) => p.name.toLowerCase() === 'upi') || pms[0];
          if (upiPm) setPaymentMethodId((prev) => prev || upiPm._id);
          const preferredAcc = initialFromParam && accs.find((a) => a._id === initialFromParam);
          if (preferredAcc) {
            setAccountId((prev) => prev || preferredAcc._id);
            const other = accs.find((a) => a._id !== preferredAcc._id);
            if (other) setToAccountId((prev) => prev || other._id);
          } else {
            if (accs[0]) setAccountId((prev) => prev || accs[0]._id);
            if (accs[1]) setToAccountId((prev) => prev || accs[1]._id);
          }

          if (initialQuickParam) {
            const parsed = parseQuickEntry(initialQuickParam, { categories: cats, paymentMethods: pms, accounts: accs });
            if (parsed) {
              setType(parsed.type);
              if (parsed.amount) setAmount(parsed.amount);
              if (parsed.categoryId) setCategoryId(parsed.categoryId);
              if (parsed.paymentMethodId) setPaymentMethodId(parsed.paymentMethodId);
              if (parsed.accountId) setAccountId(parsed.accountId);
              if (parsed.transactionDate) setTransactionDate(parsed.transactionDate);
              if (parsed.title) setTitle(parsed.title);
            }
          }
        }

        if (editId) {
          const txRes = await apiFetch(`/api/transactions/${editId}`);
          const tx = txRes.data;
          if (tx && mounted) {
            setPageTitle(tx.type === 'income' ? 'Edit Income' : tx.type === 'transfer' ? 'Edit Transfer' : 'Edit Expense');
            setType(tx.type);
            setAmount(String(tx.amount));
            setTitle(tx.title || '');
            setMerchant(tx.merchant || '');
            setNote(tx.note || '');
            setTransactionDate(toInputDate(tx.transactionDate));
            setCategoryId(tx.categoryId?._id || tx.categoryId || '');
            setPaymentMethodId(tx.paymentMethodId?._id || tx.paymentMethodId || '');
            setAccountId(tx.accountId?._id || tx.accountId || '');
            setToAccountId(tx.toAccountId?._id || tx.toAccountId || '');
            setReceiptDataUrl(tx.receiptDataUrl || '');
            setSplits(tx.splits || []);
            if (tx.splits?.length) setShowSplits(true);
          }
        } else if (recurringId) {
          const recRes = await apiFetch(`/api/recurring/${recurringId}`);
          const rec = recRes.data;
          if (rec && mounted) {
            setPageTitle(`Record: ${rec.title}`);
            setType(rec.type || 'expense');
            setAmount(String(rec.amount));
            setTitle(rec.title);
            setNote(rec.note || '');
            setCategoryId(rec.categoryId?._id || rec.categoryId || '');
            setPaymentMethodId(rec.paymentMethodId?._id || rec.paymentMethodId || '');
            setAccountId(rec.accountId?._id || rec.accountId || accs[0]?._id || '');
            setTransactionDate(recurringDateParam || toInputDate(rec.nextDate || new Date()));
          }
        }
      } catch (err) {
        toast.error(err.message || 'Failed to load transaction options');
      }
    }
    loadMeta();
    setTimeout(() => amountInputRef.current?.focus(), 60);
    return () => {
      mounted = false;
    };
  }, [editId, recurringId, recurringDateParam, initialQuickParam, initialFromParam, cacheScope, toast]);

  const filteredCategories = useMemo(() => {
    return categories.filter((c) => c.type === type || c.type === 'both');
  }, [categories, type]);

  const handleQuickFill = () => {
    const parsed = parseQuickEntry(quickText, { categories, paymentMethods, accounts });
    if (!parsed) return;
    setType(parsed.type);
    if (parsed.amount) setAmount(parsed.amount);
    if (parsed.categoryId) setCategoryId(parsed.categoryId);
    if (parsed.paymentMethodId) setPaymentMethodId(parsed.paymentMethodId);
    if (parsed.accountId) setAccountId(parsed.accountId);
    if (parsed.transactionDate) setTransactionDate(parsed.transactionDate);
    if (parsed.title) setTitle(parsed.title);
    if (parsed.merchant) setMerchant(parsed.merchant);
    toast.info('Form filled — check details & tap Save');
  };

  const handleReceiptChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      toast.error('Please pick a receipt image under 1.5 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setReceiptDataUrl(String(reader.result || ''));
    reader.readAsDataURL(file);
  };

  const handleAddSplit = () => {
    const totalAmt = Number(amount) || 0;
    const shareCount = splits.length + 2;
    const equalShare = totalAmt > 0 ? Math.round((totalAmt / shareCount) * 100) / 100 : 0;
    setSplits([...splits, { personName: `Friend ${splits.length + 1}`, amount: equalShare, isPaid: false }]);
    setShowSplits(true);
  };

  const goBackSafely = () => {
    if (window.history.length > 2) navigate(-1);
    else navigate('/');
  };

  const handleSubmit = async (addAnother = false) => {
    const numAmount = Number(amount);
    if (!numAmount || numAmount <= 0) {
      toast.error('Please enter a valid amount greater than 0.');
      amountInputRef.current?.focus();
      return;
    }
    unlockNotificationAudio();
    if (type === 'transfer' && (!accountId || !toAccountId || accountId === toAccountId)) {
      toast.error('Please select two different wallets for a transfer.');
      return;
    }

    const catName = categories.find((c) => c._id === categoryId)?.name;
    const resolvedTitle =
      title.trim() ||
      merchant.trim() ||
      (type === 'transfer'
        ? 'Account Transfer'
        : catName || (type === 'income' ? 'Income Credit' : 'General Expense'));

    const payload = {
      type,
      title: resolvedTitle,
      amount: numAmount,
      transactionDate,
      accountId: accountId || null,
      toAccountId: type === 'transfer' ? toAccountId || null : null,
      categoryId: type === 'transfer' ? null : categoryId || null,
      paymentMethodId: type === 'transfer' ? null : paymentMethodId || null,
      merchant: merchant.trim(),
      note: note.trim(),
      recurringId: recurringId || null,
      receiptDataUrl,
      splits: showSplits ? splits.filter((s) => s.personName.trim() && Number(s.amount) > 0) : [],
    };

    setSaving(true);
    try {
      if (!isOnline && !editId) {
        enqueueOfflineTransaction(payload);
        toast.warning('Offline: saved locally & will sync automatically!');
      } else if (editId) {
        await apiFetch(`/api/transactions/${editId}`, { method: 'PUT', body: payload });
        toast.success('Changes saved');
      } else {
        await apiFetch('/api/transactions', { method: 'POST', body: payload });
        toast.success('Transaction saved');
      }

      window.dispatchEvent(new Event('hp-data-updated'));

      if (addAnother && !editId) {
        setAmount('');
        setTitle('');
        setMerchant('');
        setNote('');
        setCategoryId('');
        setReceiptDataUrl('');
        setSplits([]);
        setShowSplits(false);
        setQuickText('');
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => amountInputRef.current?.focus(), 80);
      } else {
        goBackSafely();
      }
    } catch (err) {
      if (!editId && err.message?.includes('Failed to fetch')) {
        enqueueOfflineTransaction(payload);
        toast.warning('Network unreachable — queued offline cleanly!');
        goBackSafely();
      } else {
        toast.error(err.message || 'Failed to save transaction.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setSaving(true);
    try {
      await apiFetch(`/api/transactions/${editId}`, { method: 'DELETE' });
      toast.success('Transaction deleted');
      window.dispatchEvent(new Event('hp-data-updated'));
      goBackSafely();
    } catch (err) {
      toast.error(err.message || 'Delete failed');
    } finally {
      setSaving(false);
      setDeleteConfirmOpen(false);
    }
  };

  const yesterdayStr = (() => {
    const y = new Date();
    y.setDate(y.getDate() - 1);
    return toInputDate(y);
  })();
  const todayStr = toInputDate(new Date());

  return (
    <div className="max-w-xl mx-auto pb-28">
      {/* Focused Header */}
      <div className="flex items-center justify-between gap-3 mb-5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={goBackSafely}
            aria-label="Back"
            className="p-2 -ml-2 rounded-xl text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight">{pageTitle}</h1>
        </div>

        {editId && (
          <button
            type="button"
            onClick={() => setDeleteConfirmOpen(true)}
            aria-label="Delete transaction"
            className="p-2.5 rounded-xl text-rose-600 hover:bg-rose-500/10 transition"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
      </div>

      {/* Type Selector: Expense / Income / Transfer */}
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-zinc-200/70 dark:bg-zinc-900 mb-5">
        {[
          { id: 'expense', label: 'Expense', activeCls: 'text-rose-600 dark:text-rose-400' },
          { id: 'income', label: 'Income', activeCls: 'text-emerald-600 dark:text-emerald-400' },
          { id: 'transfer', label: 'Transfer', activeCls: 'text-indigo-600 dark:text-indigo-400' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setType(t.id);
              if (t.id !== type) setCategoryId('');
            }}
            className={`py-2 rounded-xl text-xs sm:text-sm font-semibold transition ${
              type === t.id
                ? `bg-white dark:bg-zinc-800 shadow-xs ${t.activeCls}`
                : 'text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="space-y-5">
        {/* Amount */}
        <div>
          <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">Amount</label>
          <div className="flex items-center gap-2 px-4 py-3 rounded-2xl bg-white dark:bg-zinc-900 border-2 border-emerald-500/70 focus-within:border-emerald-500 shadow-xs">
            <span className="text-xl font-bold text-zinc-400 shrink-0">{currencyMeta.symbol}</span>
            <input
              ref={amountInputRef}
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="w-full bg-transparent text-2xl font-display font-bold tabular-nums focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2 mt-2 flex-wrap">
            {[100, 250, 500, 1000, 5000].map((val) => (
              <button
                key={val}
                type="button"
                onClick={() => setAmount(String((Number(amount) || 0) + val))}
                className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-zinc-100 dark:bg-zinc-800 hover:bg-emerald-500/15 hover:text-emerald-700 dark:hover:text-emerald-300 transition tabular-nums"
              >
                +{currencyMeta.symbol}{val}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills (Hidden for Transfer) */}
        {type !== 'transfer' && (
          <div>
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">Category</label>
            <div className="grid grid-cols-3 gap-2">
              {filteredCategories.map((cat) => {
                const selected = categoryId === cat._id;
                return (
                  <button
                    key={cat._id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setCategoryId(selected ? '' : cat._id)}
                    className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-semibold transition text-left ${
                      selected
                        ? 'border-emerald-500 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    <DynamicIcon name={cat.icon} className="w-3.5 h-3.5 shrink-0" style={{ color: cat.color }} />
                    <span className="truncate">{cat.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Payment Method Visual Cards (Hidden for Transfer) */}
        {type !== 'transfer' && (
          <div>
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">Payment Method</label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {paymentMethods.map((pm) => {
                const selected = paymentMethodId === pm._id;
                const meta = getPaymentMethodMeta(pm);
                return (
                  <button
                    key={pm._id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPaymentMethodId(selected ? '' : pm._id)}
                    className={`relative flex items-center gap-2.5 px-3 py-2.5 rounded-2xl border text-left transition ${
                      selected
                        ? 'hp-accent-border hp-accent-soft ring-1 ring-inset ring-emerald-500/20 shadow-xs'
                        : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:border-zinc-300 dark:hover:border-zinc-700'
                    }`}
                  >
                    <PaymentMethodVisual method={pm} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-bold truncate leading-tight">{pm.name}</div>
                      <div className="text-[10px] text-zinc-400 truncate mt-0.5">{meta.tagline}</div>
                    </div>
                    {selected && (
                      <span className="w-4 h-4 rounded-full hp-accent-btn flex items-center justify-center shrink-0">
                        <Check className="w-2.5 h-2.5" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Account / Wallet Selection */}
        <div className={`grid gap-3 ${type === 'transfer' ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
          <div>
            <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
              {type === 'transfer' ? 'From Account' : type === 'income' ? 'Deposit Into Account' : 'Paid From Account'}
            </label>
            <select
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              <option value="">No wallet linked</option>
              {accounts.map((acc) => (
                <option key={acc._id} value={acc._id}>
                  {acc.name} ({currencyMeta.symbol}{Number(acc.currentBalance).toLocaleString('en-IN')})
                </option>
              ))}
            </select>
          </div>

          {type === 'transfer' && (
            <div>
              <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">To Account</label>
              <select
                value={toAccountId}
                onChange={(e) => setToAccountId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              >
                <option value="">Select destination...</option>
                {accounts
                  .filter((a) => a._id !== accountId)
                  .map((acc) => (
                    <option key={acc._id} value={acc._id}>
                      {acc.name} ({currencyMeta.symbol}{Number(acc.currentBalance).toLocaleString('en-IN')})
                    </option>
                  ))}
              </select>
            </div>
          )}
        </div>

        {/* Title / Merchant & Note */}
        <div>
          <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
            Title / Merchant
          </label>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={type === 'income' ? 'e.g. Monthly Salary, Freelance Client' : 'e.g. Swiggy, Shell Petrol Pump'}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {/* Date with Today / Yesterday Chips */}
        <div>
          <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">Date</label>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <input
              type="date"
              value={transactionDate}
              onChange={(e) => setTransactionDate(e.target.value)}
              className="w-full sm:flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setTransactionDate(todayStr)}
                className={`flex-1 sm:flex-none px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                  transactionDate === todayStr
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setTransactionDate(yesterdayStr)}
                className={`flex-1 sm:flex-none px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
                  transactionDate === yesterdayStr
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                Yesterday
              </button>
            </div>
          </div>
        </div>

        {/* Optional Note & Extras (Split Bill + Receipt) */}
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional note..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <div className="flex items-center gap-2">
            {type === 'expense' && (
              <button
                type="button"
                onClick={() => (splits.length === 0 ? handleAddSplit() : setShowSplits(!showSplits))}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition ${
                  showSplits
                    ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Split Bill</span>
              </button>
            )}
            <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-zinc-600 dark:text-zinc-300 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800">
              <ImageIcon className="w-3.5 h-3.5" />
              <span>{receiptDataUrl ? 'Receipt Added' : 'Receipt'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleReceiptChange} />
            </label>
          </div>
        </div>

        {receiptDataUrl && (
          <div className="relative inline-block">
            <img src={receiptDataUrl} alt="Receipt preview" className="h-24 rounded-xl border border-zinc-200 dark:border-zinc-800 object-cover" />
            <button
              type="button"
              onClick={() => setReceiptDataUrl('')}
              className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-zinc-900 text-white flex items-center justify-center shadow"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Split With Friends Panel */}
        {showSplits && type === 'expense' && (
          <div className="p-4 rounded-2xl bg-indigo-500/5 border border-indigo-500/20 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">Split Shares Owed Back</span>
              <button
                type="button"
                onClick={handleAddSplit}
                className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400"
              >
                <Plus className="w-3.5 h-3.5" /> Add Friend
              </button>
            </div>
            {splits.map((s, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  value={s.personName}
                  onChange={(e) => {
                    const copy = [...splits];
                    copy[idx].personName = e.target.value;
                    setSplits(copy);
                  }}
                  placeholder="Friend name"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
                />
                <input
                  type="number"
                  value={s.amount}
                  onChange={(e) => {
                    const copy = [...splits];
                    copy[idx].amount = Number(e.target.value);
                    setSplits(copy);
                  }}
                  placeholder="Amount"
                  className="w-24 px-3 py-1.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => setSplits(splits.filter((_, i) => i !== idx))}
                  className="p-1.5 text-zinc-400 hover:text-rose-500"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Natural-Language Quick Entry (hidden in Edit mode just like reference app) */}
        {!editId && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowQuickEntry((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-emerald-600 dark:hover:text-emerald-400 transition"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Or type it in one line…</span>
              <ChevronDown className={`w-3.5 h-3.5 transition ${showQuickEntry ? 'rotate-180' : ''}`} />
            </button>

            {showQuickEntry && (
              <div className="mt-2 p-3.5 rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={quickText}
                    onChange={(e) => setQuickText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleQuickFill())}
                    placeholder="₹595 fuel UPI Shell pump"
                    className="flex-1 px-3 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleQuickFill}
                    className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold hover:opacity-90"
                  >
                    Fill
                  </button>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Fills the form above (try &quot;₹595 fuel UPI Shell pump&quot; or &quot;+25000 freelance sbi&quot;). Review, then save.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Sticky Footer Bar */}
      <div className="fixed bottom-0 inset-x-0 z-20 bg-white/95 dark:bg-[#09090b]/95 backdrop-blur-md border-t border-zinc-200 dark:border-zinc-800 px-4 pt-3 pb-safe">
        <div className="max-w-xl mx-auto flex gap-2.5">
          {!editId && (
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSubmit(true)}
              className="flex-1 py-3 rounded-2xl bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-900 dark:text-zinc-100 font-semibold text-sm transition disabled:opacity-60"
            >
              Save &amp; add another
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-sm shadow-emerald-600/20 transition disabled:opacity-60"
          >
            {saving ? 'Saving...' : editId ? 'Save changes' : 'Save'}
          </button>
        </div>
      </div>

      <ConfirmModal
        open={deleteConfirmOpen}
        title="Delete transaction?"
        message="This removes the transaction and automatically reconciles your account balance."
        confirmLabel="Delete"
        loading={saving}
        onConfirm={handleDelete}
        onClose={() => setDeleteConfirmOpen(false)}
      />
    </div>
  );
}
