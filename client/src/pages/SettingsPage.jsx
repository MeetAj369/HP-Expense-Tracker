import React, { useEffect, useState } from 'react';
import {
  Sun, Moon, Download, Upload, Shield, AlertTriangle,
  ChevronDown, Bell, CheckCircle2, RefreshCw, LogOut, Smartphone, Sparkles, Volume2, Lock, Fingerprint, ScanFace
} from 'lucide-react';
import ConfirmModal from '../components/ConfirmModal';
import ProfilePhotoEditor from '../components/ProfilePhotoEditor';
import { useAuth } from '../context/AuthContext';
import { ACCENT_PALETTES, useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch, downloadExportFile } from '../utils/api';
import { CURRENCY_OPTIONS } from '../utils/format';
import {
  enrollBiometricLock,
  getBiometricLabel,
  hasAppPin,
  hasBiometricLock,
  isBiometricSupported,
  removeAppPin,
  removeBiometricLock,
  setAppPin,
} from '../utils/appLock';
import { haptic, isHapticsEnabled, setHapticsEnabled } from '../utils/haptics';
import { getSystemIcon, isIosDevice, isStandalonePwa, useDeviceType } from '../utils/device';
import {
  getBrowserNotificationPermission,
  getUserTimezone,
  isBrowserNotifsEnabledLocally,
  isSoundEnabledLocally,
  isWebPushSupported,
  playNotificationChime,
  requestBrowserNotificationPermission,
  setBrowserNotifsEnabledLocally,
  setSoundEnabledLocally,
  subscribeToWebPush,
  unlockNotificationAudio,
  unsubscribeFromWebPush,
} from '../utils/notify';

export default function SettingsPage() {
  const { user, setUser, canInstallPwa, promptPwaInstall, pendingOfflineCount, syncOfflineQueue, logout } = useAuth();
  const { themePreference, setThemePreference, accentPalette, setAccentPalette } = useTheme();
  const deviceType = useDeviceType();
  const SystemIcon = getSystemIcon(deviceType);
  const inStandalone = isStandalonePwa();
  const isIos = isIosDevice();
  const toast = useToast();

  // Budget & Currency & Profile
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [monthlyBudget, setMonthlyBudget] = useState(String(user?.monthlyBudget || ''));
  const [currency, setCurrency] = useState(user?.currency || 'INR');
  const [upiId, setUpiId] = useState(user?.upiId || '');

  // App Lock PIN, Biometrics & Tactile Haptics (Device-local)
  const [pinEnabled, setPinEnabled] = useState(() => hasAppPin(user?.id));
  const [bioEnabled, setBioEnabled] = useState(() => hasBiometricLock(user?.id));
  const [bioSupported, setBioSupported] = useState(false);
  const [enrollingBio, setEnrollingBio] = useState(false);
  const bioLabel = getBiometricLabel();
  const BioIcon = isIos ? ScanFace : Fingerprint;
  const [showPinForm, setShowPinForm] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [hapticsEnabled, setHapticsOnState] = useState(isHapticsEnabled);

  useEffect(() => {
    let active = true;
    isBiometricSupported().then((ok) => {
      if (active) setBioSupported(Boolean(ok));
    });
    return () => {
      active = false;
    };
  }, []);

  // Reminder & Notification Studio
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(user?.dailyReminder?.enabled));
  const [reminderTime, setReminderTime] = useState(user?.dailyReminder?.time || '21:00');
  const [funAlerts, setFunAlerts] = useState(user?.notificationPrefs?.funAlerts !== false);
  const [soundEnabled, setSoundEnabled] = useState(
    user?.notificationPrefs?.soundEnabled !== false && isSoundEnabledLocally()
  );
  const [browserPerm, setBrowserPerm] = useState(getBrowserNotificationPermission);
  const [browserPushEnabled, setBrowserPushEnabled] = useState(isBrowserNotifsEnabledLocally);
  const [pushDevicesCount, setPushDevicesCount] = useState(0);
  const [testingNotif, setTestingNotif] = useState(false);
  const [showReliability, setShowReliability] = useState(false);

  useEffect(() => {
    if (user?.isPreview) return undefined;
    let active = true;
    apiFetch('/api/users/push/status')
      .then((res) => {
        if (active && typeof res?.data?.subscribedCount === 'number') {
          setPushDevicesCount(res.data.subscribedCount);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.isPreview]);

  useEffect(() => {
    const onSoundSync = (e) => setSoundEnabled(Boolean(e.detail));
    window.addEventListener('hp-sound-pref-changed', onSoundSync);
    return () => window.removeEventListener('hp-sound-pref-changed', onSoundSync);
  }, []);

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
          upiId: upiId.trim(),
          themePreference,
          dailyReminder: { enabled: reminderEnabled, time: reminderTime, timezone: getUserTimezone() },
        },
      });
      setUser(res.data);
      haptic.success();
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
    if (nextEnabled) {
      if (isWebPushSupported()) {
        const subRes = await subscribeToWebPush(apiFetch);
        setBrowserPerm(getBrowserNotificationPermission());
        if (subRes.ok) {
          setBrowserPushEnabled(true);
          setPushDevicesCount(subRes.subscribedCount || 1);
        }
      } else {
        const perm = await requestBrowserNotificationPermission();
        setBrowserPerm(perm);
      }
    }
    setReminderEnabled(nextEnabled);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { dailyReminder: { enabled: nextEnabled, time: reminderTime, timezone: getUserTimezone() } },
      });
      setUser(res.data);
      toast.success(
        nextEnabled
          ? `Daily reminder enabled (${reminderTime} ${getUserTimezone()})`
          : 'Daily reminder paused'
      );
    } catch (err) {
      toast.error(err.message || 'Failed');
    }
  };

  const handleToggleFunAlerts = async () => {
    const next = !funAlerts;
    setFunAlerts(next);
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { notificationPrefs: { funAlerts: next } },
      });
      setUser(res.data);
      toast.success(next ? 'Fun roasts & milestones enabled!' : 'Switched to essential alerts only');
    } catch (err) {
      toast.error(err.message || 'Failed');
    }
  };

  const handleToggleSound = async () => {
    unlockNotificationAudio();
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundEnabledLocally(next);
    if (next) {
      playNotificationChime({ force: true });
      toast.success('🔊 Alert chime enabled!');
    } else {
      toast.info('🔇 Alert chime muted');
    }
    try {
      const res = await apiFetch('/api/users/profile', {
        method: 'PATCH',
        body: { notificationPrefs: { soundEnabled: next } },
      });
      setUser(res.data);
    } catch {}
  };

  const handleEnableBrowserAlerts = async () => {
    if (browserPerm === 'granted' && browserPushEnabled && pushDevicesCount > 0) {
      setBrowserPushEnabled(false);
      setBrowserNotifsEnabledLocally(false);
      await unsubscribeFromWebPush(apiFetch);
      setPushDevicesCount((c) => Math.max(0, c - 1));
      toast.info('Background push paused on this device');
      return;
    }

    if (isWebPushSupported()) {
      const subRes = await subscribeToWebPush(apiFetch);
      const nextPerm = getBrowserNotificationPermission();
      setBrowserPerm(nextPerm);
      if (subRes.ok) {
        setBrowserPushEnabled(true);
        setPushDevicesCount(subRes.subscribedCount || 1);
        toast.success('Background push enabled — alerts arrive even when app is closed!');
      } else if (nextPerm === 'denied') {
        toast.error('Notifications blocked in browser settings — allow them in your site lock icon.');
      } else {
        toast.error(`Could not enable background push (${subRes.reason || 'try again'}).`);
      }
      return;
    }

    const perm = await requestBrowserNotificationPermission();
    setBrowserPerm(perm);
    if (perm === 'granted') {
      setBrowserPushEnabled(true);
      toast.success('Device notifications enabled!');
    } else if (perm === 'denied') {
      toast.error('Notifications blocked in browser settings — allow them in your site lock icon.');
    }
  };

  const handleSendTestAlert = async () => {
    unlockNotificationAudio();
    setTestingNotif(true);
    try {
      let perm = browserPerm;
      if (perm === 'default' && !user?.isPreview) {
        const subRes = await subscribeToWebPush(apiFetch);
        perm = getBrowserNotificationPermission();
        setBrowserPerm(perm);
        if (subRes.ok) {
          setBrowserPushEnabled(true);
          setPushDevicesCount(subRes.subscribedCount || 1);
        }
      }
      const res = await apiFetch('/api/users/notifications/test', { method: 'POST' });
      if (res.data) {
        window.dispatchEvent(new CustomEvent('hp-notifications-arrived', { detail: [res.data] }));
      }
      if (res?.pushSentCount > 0) {
        toast.success(`Background push sent to ${res.pushSentCount} device(s)!`);
      } else if (perm === 'denied') {
        toast.info('In-app alert sent! Allow notifications in browser lock settings for OS banners.');
      }
    } catch (err) {
      toast.error(err.message || 'Could not trigger test alert');
    } finally {
      setTestingNotif(false);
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
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900 dark:text-zinc-50">Settings &amp; Preferences</h1>
        <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
          Manage your profile, monthly budget, currency, appearance, reminders, and backups.
        </p>
      </div>

      {/* Profile Photo & Identity */}
      <ProfilePhotoEditor />

      {/* Appearance (System / Light / Dark) */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Appearance</h2>
        <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
          {[
            { id: 'system', icon: SystemIcon, label: 'System' },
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

        <div className="pt-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">Accent Color</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {ACCENT_PALETTES.map((p) => {
              const active = accentPalette === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setAccentPalette(p.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    active
                      ? 'hp-accent-border hp-accent-soft'
                      : 'border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                  }`}
                >
                  <span className="w-3.5 h-3.5 rounded-full shrink-0 ring-2 ring-white/40 dark:ring-black/30" style={{ backgroundColor: p.swatch }} />
                  <span className="truncate">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>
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
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-zinc-500 mb-1">
              Your UPI ID <span className="font-normal text-zinc-400">(optional — adds instant Pay links to Split reminders)</span>
            </label>
            <input
              type="text"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="e.g. yourname@okaxis"
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm"
            />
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

      {/* Smart Notifications & Alerts Studio */}
      <section id="notifications-studio" className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">Smart Notifications &amp; Vibes</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Get funny coffee roasts, payday cheers, bill knock-knocks &amp; browser push alerts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            {browserPerm !== 'unsupported' ? (
              <button
                type="button"
                onClick={handleEnableBrowserAlerts}
                className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition ${
                  browserPerm === 'granted' && browserPushEnabled
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                    : browserPerm === 'denied'
                      ? 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400'
                      : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900'
                }`}
              >
                {browserPerm === 'granted'
                  ? browserPushEnabled
                    ? pushDevicesCount > 0
                      ? `Background Push: On (${pushDevicesCount})`
                      : 'Enable Background Push'
                    : 'Device Push: Off'
                  : browserPerm === 'denied'
                    ? 'Blocked in Browser'
                    : 'Enable Push Alerts'}
              </button>
            ) : isIos ? (
              <span className="px-2.5 py-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 text-[11px] font-medium">
                Add to Home Screen for iOS Push
              </span>
            ) : null}
            <button
              type="button"
              disabled={testingNotif}
              onClick={handleSendTestAlert}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hp-accent-btn text-xs font-semibold disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{testingNotif ? 'Sending...' : 'Send Test Alert'}</span>
            </button>
          </div>
        </div>

        {/* Fun Roasts & Milestones Switch */}
        <div className="flex items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Fun Roasts, Streaks &amp; Cheers</div>
              <div className="text-xs text-zinc-500">Witty messages for coffee runs, late-night orders, paydays &amp; goal milestones.</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={funAlerts}
            onClick={handleToggleFunAlerts}
            className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${funAlerts ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
          >
            <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${funAlerts ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* Sound Chime Switch */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center">
              <Volume2 className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Soft Alert Chime</div>
              <div className="text-xs text-zinc-500">Play a gentle crisp ding when new alerts arrive.</div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={soundEnabled}
            onClick={handleToggleSound}
            className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${soundEnabled ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
          >
            <div className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${soundEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
          </button>
        </div>

        {/* Daily Check-in Reminder */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center">
              <Bell className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Remind me every day</div>
              <div className="text-xs text-zinc-500">&ldquo;Zero-Spend Zen Day... or did today&apos;s chai slip by?&rdquo;</div>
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
              className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${reminderEnabled ? 'bg-emerald-600' : 'bg-zinc-300 dark:bg-zinc-700'}`}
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
          <span>How device &amp; PWA alerts work</span>
        </button>

        {showReliability && (
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-600 dark:text-zinc-400 space-y-1.5 leading-relaxed">
            <p>All transactions, budgets, goals, and upcoming bills generate alerts inside your Bell Center AND push to your device when allowed:</p>
            <ul className="list-disc pl-4 space-y-1">
              <li>When device notifications are enabled, expenses, income paydays, budget alerts, and daily check-ins trigger OS banners via the PWA Service Worker.</li>
              <li>On iOS, install via Share &rarr; Add to Home Screen first (iOS 16.4+), then tap Enable Push Alerts above.</li>
              <li>Whenever you open the app past your reminder time with ₹0 logged today, both an inbox alert and Dashboard banner prompt you automatically.</li>
            </ul>
          </div>
        )}
      </section>

      {/* App & Data Backup */}
      <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">App &amp; Data Backup</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Export your financial records or import existing statements anytime.
            </p>
          </div>
          {inStandalone ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Installed App
            </span>
          ) : canInstallPwa ? (
            <button
              type="button"
              onClick={promptPwaInstall}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              Install App
            </button>
          ) : isIos ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 text-xs font-medium">
              <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Tap Share &rarr; Add to Home Screen
            </span>
          ) : null}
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
            <Upload className="w-3.5 h-3.5" /> Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleImportFile('csv')} />
          </label>
        </div>
        <p className="text-[11px] text-zinc-400">
          JSON exports your complete account data. CSV import supports standard transaction spreadsheets.
        </p>
      </section>

      {/* Security: 4-Digit App Lock PIN, Per-Device Biometrics & Tactile Haptics */}
      {!user?.isPreview && (
        <section className="rounded-3xl bg-white dark:bg-[#121217] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-600" />
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-zinc-500">App Lock, Biometrics &amp; Haptics</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Lock balances per device with a 4-digit PIN, {bioLabel}, and light touch vibrations.
                </p>
              </div>
            </div>
            <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
              pinEnabled || bioEnabled
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
            }`}>
              {pinEnabled && bioEnabled
                ? 'PIN + Biometrics'
                : bioEnabled
                  ? 'Biometrics Active'
                  : pinEnabled
                    ? 'PIN Active'
                    : 'Unlocked'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                haptic.tap();
                setShowPinForm((v) => !v);
                setPinInput('');
              }}
              className="px-3.5 py-2 rounded-xl hp-accent-soft text-xs font-semibold transition"
            >
              {pinEnabled ? 'Change 4-Digit PIN' : 'Enable 4-Digit PIN'}
            </button>

            {bioSupported && !bioEnabled && (
              <button
                type="button"
                disabled={enrollingBio}
                onClick={async () => {
                  haptic.tap();
                  setEnrollingBio(true);
                  try {
                    const enrolledLabel = await enrollBiometricLock(user);
                    setBioEnabled(true);
                    haptic.success();
                    toast.success(`${enrolledLabel} enabled on this device!`);
                  } catch (err) {
                    haptic.error();
                    toast.error(err.message || 'Biometric setup failed');
                  } finally {
                    setEnrollingBio(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 text-xs font-semibold transition disabled:opacity-60"
              >
                <BioIcon className="w-3.5 h-3.5" />
                <span>{enrollingBio ? 'Verify on device...' : `Enable ${bioLabel}`}</span>
              </button>
            )}

            {bioEnabled && (
              <button
                type="button"
                onClick={() => {
                  removeBiometricLock(user?.id);
                  setBioEnabled(false);
                  haptic.tap();
                  toast.info(`${bioLabel} removed on this device`);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 transition"
              >
                <BioIcon className="w-3.5 h-3.5" />
                <span>Remove {bioLabel}</span>
              </button>
            )}

            {(pinEnabled || bioEnabled) && (
              <button
                type="button"
                onClick={() => {
                  haptic.tap();
                  window.dispatchEvent(new Event('hp-app-lock-trigger'));
                }}
                className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-900 transition"
              >
                Lock App Now
              </button>
            )}

            {pinEnabled && (
              <button
                type="button"
                onClick={() => {
                  removeAppPin(user?.id);
                  setPinEnabled(false);
                  setShowPinForm(false);
                  haptic.tap();
                  toast.info('App Lock PIN removed on this device');
                }}
                className="px-3.5 py-2 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-500/10 transition"
              >
                Remove PIN
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const next = !hapticsEnabled;
                setHapticsEnabled(next);
                setHapticsOnState(next);
                if (next) haptic.success();
                toast.info(next ? 'Touch haptics enabled' : 'Touch haptics muted');
              }}
              className={`ml-auto px-3.5 py-2 rounded-xl border text-xs font-semibold transition ${
                hapticsEnabled
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-zinc-200 dark:border-zinc-800 text-zinc-500'
              }`}
            >
              Haptics: {hapticsEnabled ? 'On' : 'Off'}
            </button>
          </div>

          {!bioSupported && (
            <p className="text-[11px] text-zinc-400 flex items-center gap-1.5">
              <BioIcon className="w-3.5 h-3.5 shrink-0" />
              <span>
                Hardware biometrics ({bioLabel}) automatically appear here when opened on a phone or laptop with a registered device lock.
              </span>
            </p>
          )}

          {showPinForm && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!/^\d{4}$/.test(pinInput)) {
                  haptic.error();
                  toast.error('Please enter exactly 4 digits (0-9).');
                  return;
                }
                await setAppPin(user?.id, pinInput);
                setPinEnabled(true);
                setShowPinForm(false);
                setPinInput('');
                haptic.success();
                toast.success('4-Digit App Lock PIN saved on this device!');
              }}
              className="flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-100 dark:border-zinc-800"
            >
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Enter 4 digits"
                className="w-40 px-3.5 py-2 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-sm tracking-widest text-center font-bold"
              />
              <button type="submit" className="px-4 py-2 rounded-xl hp-accent-btn text-xs font-semibold">
                Save PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowPinForm(false);
                  setPinInput('');
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold text-zinc-500"
              >
                Cancel
              </button>
            </form>
          )}
        </section>
      )}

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
        <span>HP Personal Expense Tracker</span>
      </div>

      <ConfirmModal
        open={resetConfirmOpen}
        title="Delete all financial data?"
        message="This permanently removes all transactions, budgets, recurring rules, and savings goals from your account. Export a JSON backup first if needed."
        confirmLabel="Yes, Delete All"
        loading={saving}
        onConfirm={handleResetAllData}
        onClose={() => setResetConfirmOpen(false)}
      />
    </div>
  );
}
