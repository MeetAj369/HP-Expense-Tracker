import React, { useState } from 'react';
import {
  Sun, Moon, Monitor, Download, Upload, Shield, AlertTriangle,
  ChevronDown, Bell, Image as ImageIcon, CheckCircle2, RefreshCw, LogOut
} from 'lucide-react';
import BrandLogo from '../components/BrandLogo';
import ConfirmModal from '../components/ConfirmModal';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadExportFile } from '../utils/api';
import { CURRENCY_OPTIONS } from '../utils/format';

export default function SettingsPage() {
  const { user, setUser, dbInfo, canInstallPwa, promptPwaInstall, pendingOfflineCount, syncOfflineQueue, logout } = useAuth();
  const { themePreference, setThemePreference } = useTheme();
  const toast = useToast();

  // Budget & Currency & Profile
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [monthlyBudget, setMonthlyBudget] = useState(String(user?.monthlyBudget || ''));
  const [currency, setCurrency] = useState(user?.currency || 'INR');

  // Reminder
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(user?.dailyReminder?.enabled));
  const [reminderTime, setReminderTime] = useState(user?.dailyReminder?.time || '21:00');
  const [showReliability, setShowReliability] = useState(false);

  // Brand Logo Studio (Requirement #4: System Light/Dark + Manual Control)
  const [brand, setBrand] = useState({
    appName: user?.brandSettings?.appName || 'HP',
    subtitle: user?.brandSettings?.subtitle || 'Personal Expense Tracker',
    logoMode: user?.brandSettings?.logoMode || 'system',
    singleLogoUrl: user?.brandSettings?.singleLogoUrl || '',
    lightLogoUrl: user?.brandSettings?.lightLogoUrl || '',
    darkLogoUrl: user?.brandSettings?.darkLogoUrl || '',
    autoInvertDark: Boolean(user?.brandSettings?.autoInvertDark),
    autoInvertLight: Boolean(user?.brandSettings?.autoInvertLight),
  });

  // Password
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [saving, setSaving] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const handleSaveMainSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: {
          name: name.trim(),
          email: email.trim(),
          currency,
          monthlyBudget: Number(monthlyBudget) || 0,
          themePreference,
          dailyReminder: { enabled: reminderEnabled, time: reminderTime },
        },
      });
      setUser(res.data);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.message || 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleThemeSelect = async (nextTheme) => {
    setThemePreference(nextTheme);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { themePreference: nextTheme },
      });
      setUser(res.data);
    } catch {
      // local persisted
    }
  };

  const handleToggleReminder = async () => {
    const nextEnabled = !reminderEnabled;
    if (nextEnabled && 'Notification' in window && Notification.permission === 'default') {
      await Notification.requestPermission().catch(() => {});
    }
    setReminderEnabled(nextEnabled);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { dailyReminder: { enabled: nextEnabled, time: reminderTime } },
      });
      setUser(res.data);
      toast.success(nextEnabled ? 'Daily reminder enabled' : 'Daily reminder paused');
    } catch (err) {
      toast.error(err.message || 'Failed');
    }
  };

  const handleLogoUpload = (field) => (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_200_000) {
      toast.error('Please upload an image/SVG under 1.2 MB');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setBrand((prev) => ({ ...prev, [field]: String(reader.result || '') }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBrand = async () => {
    setSaving(true);
    try {
      const res = await apiFetch('/api/users/brand-logo', { method: 'PATCH', body: brand });
      setUser(res.data);
      toast.success('Brand & theme logo saved');
    } catch (err) {
      toast.error(err.message || 'Failed to save brand');
    } finally {
      setSaving(false);
    }
  };

  const handleResetBrandLogos = async () => {
    const defaults = {
      ...brand,
      logoMode: 'system',
      singleLogoUrl: '',
      lightLogoUrl: '',
      darkLogoUrl: '',
      autoInvertDark: false,
      autoInvertLight: false,
    };
    setBrand(defaults);
    try {
      const res = await apiFetch('/api/users/brand-logo', { method: 'PATCH', body: defaults });
      setUser(res.data);
      toast.success('Restored default HP theme logos');
    } catch {
      // ignore
    }
  };

  const handleExport = async (format) => {
    try {
      await downloadExportFile(format, `hp-expense-tracker-${new Date().toISOString().slice(0, 10)}.${format}`);
      toast.success(`${format.toUpperCase()} exported`);
    } catch {
      toast.error('Export failed');
    }
  };

  const handleImportFile = (format) => async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const payload = format === 'json' ? JSON.parse(text) : text;
      const res = await apiFetch('/api/transactions/import', {
        method: 'POST',
        body: { format, payload },
      });
      toast.success(res.message);
      window.dispatchEvent(new Event('hp-data-updated'));
    } catch (err) {
      toast.error(err.message || 'Invalid backup file');
    } finally {
      e.target.value = '';
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/users/password', {
        method: 'PATCH',
        body: { currentPassword, newPassword },
      });
      toast.success('Password updated');
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error(err.message || 'Password change failed');
    } finally {
      setSaving(false);
    }
  };

  const handleResetAllData = async () => {
    setSaving(true);
    try {
      await apiFetch('/api/users/reset-data', { method: 'DELETE' });
      toast.success('All financial data deleted');
      setMonthlyBudget('0');
      window.dispatchEvent(new Event('hp-data-updated'));
      setResetConfirmOpen(false);
    } catch (err) {
      toast.error(err.message || 'Reset failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">Settings &amp; Brand Studio</h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Budget, multi-currency, system/manual dark theme, custom adaptive logo, PWA &amp; data backup.
        </p>
      </div>

      {/* Appearance (System / Light / Dark) */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Appearance</h2>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
          {[
            { id: 'system', icon: Monitor, label: 'System' },
            { id: 'light', icon: Sun, label: 'Light' },
            { id: 'dark', icon: Moon, label: 'Dark' },
          ].map((opt) => {
            const Icon = opt.icon;
            const active = themePreference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => handleThemeSelect(opt.id)}
                className={`flex items-center justify-center gap-2 py-2.5 rounded-2xl border text-xs sm:text-sm font-semibold ${
                  active
                    ? 'border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Theme-Adaptive Logo Studio (Requirement #4) */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Custom Logo &amp; Theme Studio</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Upload your logo once — follows System Light/Dark automatically or let you switch manually.
            </p>
          </div>
          <button type="button" onClick={handleResetBrandLogos} className="text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200">
            Reset Default
          </button>
        </div>

        {/* Live Dual Light/Dark Preview */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="p-4 rounded-2xl bg-[#fafafa] text-zinc-900 border border-zinc-200">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-2">Light Theme Preview</div>
            <BrandLogo brandSettings={brand} forceTheme="light" size={40} />
          </div>
          <div className="p-4 rounded-2xl bg-[#09090b] text-zinc-100 border border-zinc-800">
            <div className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-2">Dark Theme Preview</div>
            <BrandLogo brandSettings={brand} forceTheme="dark" size={40} />
          </div>
        </div>

        {/* Logo Mode Options */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {[
            { id: 'system', label: 'Follow Theme (Auto)' },
            { id: 'single-auto', label: 'Single Logo + Filter' },
            { id: 'light', label: 'Manual: Light Only' },
            { id: 'dark', label: 'Manual: Dark Only' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setBrand((prev) => ({ ...prev, logoMode: m.id }))}
              className={`py-2 px-2.5 rounded-xl border text-xs font-semibold ${
                brand.logoMode === m.id
                  ? 'border-emerald-600 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-3">
          <input
            value={brand.appName}
            onChange={(e) => setBrand((p) => ({ ...p, appName: e.target.value }))}
            placeholder="Brand Title (e.g. HP)"
            className="px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
          />
          <input
            value={brand.subtitle}
            onChange={(e) => setBrand((p) => ({ ...p, subtitle: e.target.value }))}
            placeholder="Subtitle (e.g. Personal Expense Tracker)"
            className="px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm text-zinc-900 dark:text-zinc-100"
          />
        </div>

        {brand.logoMode === 'single-auto' ? (
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs font-semibold cursor-pointer">
              <ImageIcon className="w-4 h-4 text-emerald-600" />
              <span>{brand.singleLogoUrl ? 'Change Single Logo File' : 'Upload Single Logo (PNG / SVG / WEBP)'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload('singleLogoUrl')} />
            </label>
            <div className="flex flex-wrap gap-4 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brand.autoInvertDark}
                  onChange={(e) => setBrand((p) => ({ ...p, autoInvertDark: e.target.checked }))}
                  className="accent-emerald-600"
                />
                <span>Auto-invert colors in Dark Mode</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={brand.autoInvertLight}
                  onChange={(e) => setBrand((p) => ({ ...p, autoInvertLight: e.target.checked }))}
                  className="accent-emerald-600"
                />
                <span>Auto-invert colors in Light Mode</span>
              </label>
            </div>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-center gap-2 p-3 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer hover:border-emerald-500 transition">
              <ImageIcon className="w-4 h-4 text-emerald-600" />
              <span>{brand.lightLogoUrl ? 'Light Logo Uploaded ✓' : 'Upload Light Mode Logo'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload('lightLogoUrl')} />
            </label>
            <label className="flex items-center justify-center gap-2 p-3 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 text-xs font-semibold cursor-pointer hover:border-emerald-500 transition">
              <ImageIcon className="w-4 h-4 text-indigo-500" />
              <span>{brand.darkLogoUrl ? 'Dark Logo Uploaded ✓' : 'Upload Dark Mode Logo'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload('darkLogoUrl')} />
            </label>
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={handleSaveBrand}
          className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
        >
          Save Logo Settings
        </button>
      </section>

      {/* Budget, Currency & Profile */}
      <form onSubmit={handleSaveMainSettings} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Budget, Currency &amp; Profile</h2>
        <div className="grid sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1">Full Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1">Monthly Budget</label>
            <input
              type="number"
              min="0"
              value={monthlyBudget}
              onChange={(e) => setMonthlyBudget(e.target.value)}
              placeholder="e.g. 30000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-zinc-500 mb-1">Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            >
              {CURRENCY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>{c.label}</option>
              ))}
            </select>
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition"
        >
          {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </form>

      {/* Daily Reminder & Reliability */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Remind me every day</div>
              <div className="text-xs text-zinc-500">&ldquo;Don&apos;t forget to record today&apos;s expenses.&rdquo;</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {reminderEnabled && (
              <input
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="px-2 py-1 rounded-lg bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs"
              />
            )}
            <button
              type="button"
              role="switch"
              aria-checked={reminderEnabled}
              onClick={handleToggleReminder}
              className={`w-11 h-6 rounded-full p-0.5 transition ${reminderEnabled ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
            >
              <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${reminderEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowReliability((v) => !v)}
          className="inline-flex items-center gap-1 text-xs font-semibold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
        >
          <ChevronDown className={`w-3.5 h-3.5 transition ${showReliability ? 'rotate-180' : ''}`} />
          <span>How reliable is this?</span>
        </button>

        {showReliability && (
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5 leading-relaxed">
            <p>Browsers limit exact background wakeups when a PWA is fully closed. Here is how HP Tracker handles reminders:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>If open or installed as a PWA, we show a browser notification at your chosen time.</li>
              <li>Whenever you open the app past your reminder time with ₹0 recorded today, a smart banner reminds you right at the top of Dashboard.</li>
            </ul>
          </div>
        )}
      </section>

      {/* PWA, Backup & CSV Migration */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">PWA, Database &amp; Backup</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Engine: <span className="font-semibold text-zinc-600 dark:text-zinc-300">{dbInfo?.note || 'MongoDB Connected'}</span>
            </p>
          </div>
          {canInstallPwa && (
            <button
              type="button"
              onClick={promptPwaInstall}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
            >
              Install App (PWA)
            </button>
          )}
        </div>

        {pendingOfflineCount > 0 && (
          <button
            type="button"
            onClick={syncOfflineQueue}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-semibold"
          >
            <RefreshCw className="w-4 h-4" />
            Sync {pendingOfflineCount} offline queued item(s) now
          </button>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            onClick={() => handleExport('json')}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            type="button"
            onClick={() => handleExport('csv')}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <label className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900">
            <Upload className="w-3.5 h-3.5" /> Import JSON
            <input type="file" accept=".json" className="hidden" onChange={handleImportFile('json')} />
          </label>
          <label className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-900">
            <Upload className="w-3.5 h-3.5" /> Import CSV / v1
            <input type="file" accept=".csv" className="hidden" onChange={handleImportFile('csv')} />
          </label>
        </div>
        <p className="text-[11px] text-zinc-400">
          JSON exports your entire workspace. CSV Import supports both full exports and legacy V1 <code>data.csv</code> files.
        </p>
      </section>

      {/* Security / Password */}
      <form onSubmit={handleChangePassword} className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-600" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Change Password</h2>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
          <input
            type="password"
            required
            minLength={6}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (6+ chars)"
            className="px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
          />
        </div>
        <button type="submit" disabled={saving} className="px-4 py-2 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 text-xs font-semibold">
          Update Password
        </button>
      </form>

      {/* Danger Zone + Sign Out */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-rose-500/30 p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
          <div>
            <div className="text-sm font-bold text-rose-600 dark:text-rose-400">Danger zone</div>
            <div className="text-xs text-zinc-500">Permanently clear all transactions, budgets, recurring items &amp; goals.</div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
          <button
            type="button"
            onClick={() => setResetConfirmOpen(true)}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            Delete all data
          </button>
        </div>
      </section>

      <div className="text-center text-xs text-zinc-400 pb-4 flex items-center justify-center gap-1.5">
        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
        <span>HP Personal Expense Tracker &bull; MERN + PWA v3.0 &bull; Built by Meet Chauhan</span>
      </div>

      <ConfirmModal
        open={resetConfirmOpen}
        title="Delete all financial data?"
        message="This permanently removes all transactions, budgets, recurring rules, and savings goals from your MongoDB workspace. Export JSON backup first if needed."
        confirmLabel="Yes, Delete All"
        loading={saving}
        onConfirm={handleResetAllData}
        onClose={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
