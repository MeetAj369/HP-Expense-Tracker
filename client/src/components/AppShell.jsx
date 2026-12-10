import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, History, Plus, Repeat, BarChart3, Wallet,
  PieChart, Target, FileText, Tag, CreditCard, Settings,
  Bell, Search, Sun, Moon, LogOut, Menu, X,
  WifiOff, RefreshCw, Download, ChevronLeft, ChevronRight, ChevronDown, Tv, Sparkles, Eye, EyeOff
} from 'lucide-react';
import BrandLogo from './BrandLogo';
import CommandPalette from './CommandPalette';
import NotificationCenter from './NotificationCenter';
import UserAvatar from './UserAvatar';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../utils/api';
import { getSystemIcon, useDeviceType } from '../utils/device';
import {
  getBrowserNotificationPermission,
  isSoundEnabledLocally,
  playNotificationChime,
  requestBrowserNotificationPermission,
  setSoundEnabledLocally,
  unlockNotificationAudio,
} from '../utils/notify';

const ESSENTIAL_NAV = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/history', label: 'Transactions', icon: History },
  { to: '/accounts', label: 'Wallets', icon: Wallet },
  { to: '/budgets', label: 'Budgets', icon: PieChart },
  { to: '/goals', label: 'Goals', icon: Target },
];

const MORE_TOOLS_NAV = [
  { to: '/fixed', label: 'Fixed Bills', icon: Repeat },
  { to: '/subscriptions', label: 'Subscriptions', icon: Tv },
  { to: '/stats', label: 'Spending Stats', icon: BarChart3 },
  { to: '/analytics', label: 'Analytics', icon: Sparkles },
  { to: '/reports', label: 'Reports & PDF', icon: FileText },
  { to: '/categories', label: 'Categories', icon: Tag },
  { to: '/payment-methods', label: 'Payment Modes', icon: CreditCard },
];

const SETTINGS_NAV = [{ to: '/settings', label: 'Settings', icon: Settings }];

export default function AppShell({ children }) {
  const {
    user,
    setUser,
    isPreview,
    logout,
    unreadNotifications,
    setUnreadNotifications,
    isOnline,
    pendingOfflineCount,
    syncOfflineQueue,
    canInstallPwa,
    promptPwaInstall,
  } = useAuth();
  const toast = useToast();
  const { themePreference, setThemePreference, privacyMode, togglePrivacyMode } = useTheme();
  const deviceType = useDeviceType();
  const isMobileView = deviceType === 'mobile';
  const SystemIcon = getSystemIcon(deviceType);
  const location = useLocation();
  const navigate = useNavigate();

  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('hp_sidebar_collapsed') === '1');
  const [moreToolsOpen, setMoreToolsOpen] = useState(() => {
    const saved = localStorage.getItem('hp_nav_more_tools') === '1';
    return saved || MORE_TOOLS_NAV.some((item) => location.pathname.startsWith(item.to));
  });
  const [moreDrawerOpen, setMoreDrawerOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [sendingTestNotif, setSendingTestNotif] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(isSoundEnabledLocally);

  useEffect(() => {
    if (typeof user?.notificationPrefs?.soundEnabled === 'boolean') {
      const serverSound = user.notificationPrefs.soundEnabled;
      setSoundEnabled(serverSound);
      if (isSoundEnabledLocally() !== serverSound) {
        setSoundEnabledLocally(serverSound);
      }
    }
  }, [user?.notificationPrefs?.soundEnabled]);

  useEffect(() => {
    const onSoundSync = (e) => setSoundEnabled(Boolean(e.detail));
    window.addEventListener('hp-sound-pref-changed', onSoundSync);
    return () => window.removeEventListener('hp-sound-pref-changed', onSoundSync);
  }, []);

  // Hide bottom tab bar on focused data-entry routes just like reference app
  const isFocusedEntry =
    location.pathname.startsWith('/add') || location.pathname.startsWith('/fixed/edit');

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMoreDrawerOpen(false);
    setNotifOpen(false);
    if (MORE_TOOLS_NAV.some((item) => location.pathname.startsWith(item.to))) {
      setMoreToolsOpen(true);
    }
  }, [location.pathname]);

  const toggleMoreTools = () => {
    const next = !moreToolsOpen;
    setMoreToolsOpen(next);
    localStorage.setItem('hp_nav_more_tools', next ? '1' : '0');
  };

  const toggleCollapse = () => {
    const next = !collapsed;
    setCollapsed(next);
    localStorage.setItem('hp_sidebar_collapsed', next ? '1' : '0');
  };

  // Load initial smart notifications cleanly & keep live feed synced
  useEffect(() => {
    if (!user?.id) return undefined;
    let active = true;
    apiFetch('/api/users/notifications')
      .then((res) => {
        if (!active) return;
        const items = res.data || [];
        setNotifications(items);
        if (typeof res.unreadCount === 'number') {
          setUnreadNotifications(res.unreadCount);
        }
      })
      .catch(() => {});

    const onIncoming = (e) => {
      const arrived = Array.isArray(e.detail) ? e.detail : [];
      if (!arrived.length) return;
      setNotifications((prev) => {
        const seen = new Set(prev.map((x) => x._id));
        const fresh = arrived.filter((x) => !seen.has(x._id));
        return [...fresh, ...prev].slice(0, 40);
      });
    };
    window.addEventListener('hp-notifications-arrived', onIncoming);
    return () => {
      active = false;
      window.removeEventListener('hp-notifications-arrived', onIncoming);
    };
  }, [user?.id, setUnreadNotifications]);

  const handleOpenNotifications = async () => {
    unlockNotificationAudio();
    const nextOpen = !notifOpen;
    setNotifOpen(nextOpen);
    if (nextOpen) {
      setNotifLoading(true);
      try {
        const res = await apiFetch('/api/users/notifications');
        setNotifications(res.data || []);
        if (typeof res.unreadCount === 'number') {
          setUnreadNotifications(res.unreadCount);
        }
      } catch {
        // ignore offline
      } finally {
        setNotifLoading(false);
      }
    }
  };

  const handleMarkOneRead = async (id) => {
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    setUnreadNotifications((c) => Math.max(0, c - 1));
    try {
      const res = await apiFetch('/api/users/notifications/read', { method: 'PATCH', body: { id } });
      if (typeof res.unreadCount === 'number') setUnreadNotifications(res.unreadCount);
    } catch {}
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNotifications(0);
    try {
      await apiFetch('/api/users/notifications/read', { method: 'PATCH' });
    } catch {}
  };

  const handleDismissNotification = async (id) => {
    const target = notifications.find((n) => n._id === id);
    setNotifications((prev) => prev.filter((n) => n._id !== id));
    if (target && !target.isRead) setUnreadNotifications((c) => Math.max(0, c - 1));
    try {
      const res = await apiFetch(`/api/users/notifications/${id}`, { method: 'DELETE' });
      if (typeof res.unreadCount === 'number') setUnreadNotifications(res.unreadCount);
    } catch {}
  };

  const handleClearAllNotifications = async () => {
    setNotifications([]);
    setUnreadNotifications(0);
    try {
      await apiFetch('/api/users/notifications', { method: 'DELETE' });
    } catch {}
  };

  const handleSendTestNotification = async () => {
    if (sendingTestNotif) return;
    unlockNotificationAudio();
    setSendingTestNotif(true);
    try {
      let perm = getBrowserNotificationPermission();
      if (perm === 'default') {
        perm = await requestBrowserNotificationPermission();
      }
      const res = await apiFetch('/api/users/notifications/test', { method: 'POST' });
      if (res.data) {
        window.dispatchEvent(new CustomEvent('hp-notifications-arrived', { detail: [res.data] }));
      }
      if (typeof res.unreadCount === 'number') {
        setUnreadNotifications(res.unreadCount);
      }
      if (perm === 'denied') {
        toast.info('In-app alert sent! Allow notifications in browser lock settings for OS popups.');
      }
    } catch {}
    setSendingTestNotif(false);
  };

  const handleToggleSound = async () => {
    unlockNotificationAudio();
    const next = !soundEnabled;
    setSoundEnabled(next);
    setSoundEnabledLocally(next);
    if (next) {
      playNotificationChime({ force: true });
      toast.success('🔊 Alert chime on!');
    } else {
      toast.info('🔇 Alert chime muted');
    }
    try {
      const res = await apiFetch('/api/users/profile', { method: 'PATCH', body: { notificationPrefs: { soundEnabled: next } } });
      if (res?.data) setUser(res.data);
    } catch {}
  };

  const cycleTheme = async () => {
    const order = ['system', 'light', 'dark'];
    const next = order[(order.indexOf(themePreference) + 1) % order.length];
    setThemePreference(next);
    try {
      await apiFetch('/api/users/profile', { method: 'PATCH', body: { themePreference: next } });
    } catch {
      // local persisted
    }
  };

  const ThemeIcon = themePreference === 'dark' ? Moon : themePreference === 'light' ? Sun : SystemIcon;

  return (
    <div className="min-h-[100dvh] flex bg-[#fafafa] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={`${isMobileView ? 'hidden' : 'hidden lg:flex'} flex-col fixed inset-y-0 left-0 z-30 border-r border-zinc-200 dark:border-zinc-800/80 bg-white dark:bg-[#0e0e13] transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-zinc-100 dark:border-zinc-800/80">
          <Link to="/" className="min-w-0">
            <BrandLogo brandSettings={user?.brandSettings} compact={collapsed} size={36} />
          </Link>
          <button
            type="button"
            onClick={toggleCollapse}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            {collapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3">
          <Link
            to="/add"
            className={`w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl hp-accent-btn font-semibold text-sm transition ${
              collapsed ? 'px-0' : 'px-4'
            }`}
          >
            <Plus className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Add Transaction</span>}
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-1">
          {!collapsed && (
            <div className="px-3 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              Everyday
            </div>
          )}
          {ESSENTIAL_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                title={item.label}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    isActive
                      ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                  } ${collapsed ? 'justify-center px-0' : ''}`
                }
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </NavLink>
            );
          })}

          {!collapsed ? (
            <button
              type="button"
              onClick={toggleMoreTools}
              className="w-full flex items-center justify-between px-3 pt-4 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition"
            >
              <span>More Tools ({MORE_TOOLS_NAV.length})</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${moreToolsOpen ? 'rotate-180' : ''}`} />
            </button>
          ) : (
            <div className="my-2 border-t border-zinc-100 dark:border-zinc-800/80" />
          )}

          {(collapsed || moreToolsOpen) &&
            MORE_TOOLS_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition ${
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                    } ${collapsed ? 'justify-center px-0' : ''}`
                  }
                >
                  <Icon className="w-[17px] h-[17px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}

          <div className="pt-2 mt-2 border-t border-zinc-100 dark:border-zinc-800/70">
            {SETTINGS_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                      isActive
                        ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/60 hover:text-zinc-900 dark:hover:text-zinc-100'
                    } ${collapsed ? 'justify-center px-0' : ''}`
                  }
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-zinc-100 dark:border-zinc-800/80">
          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : 'justify-between'}`}>
            <Link to="/settings" className="flex items-center gap-2.5 min-w-0">
              <UserAvatar user={user} size={32} />
              {!collapsed && (
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{user?.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{user?.email}</div>
                </div>
              )}
            </Link>
            {!collapsed && (
              <button
                type="button"
                onClick={logout}
                title="Sign out"
                className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
              >
                <LogOut className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 transition-[padding] duration-200 ${isMobileView ? '' : collapsed ? 'lg:pl-[76px]' : 'lg:pl-64'}`}>
        {/* Top Bar (Desktop + Compact Mobile Header) */}
        {!isFocusedEntry && (
          <header className="sticky top-0 z-20 pt-safe border-b border-zinc-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-[#0e0e13]/85 backdrop-blur-md">
            <div className={`h-14 sm:h-16 px-3 sm:px-4 ${isMobileView ? '' : 'lg:px-8'} px-safe flex items-center justify-between gap-1.5 sm:gap-3`}>
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <Link
                  to="/"
                  className={`${isMobileView ? '' : 'lg:hidden'} min-w-0 max-w-[9.25rem] min-[375px]:max-w-[11.5rem] overflow-hidden`}
                >
                  <BrandLogo brandSettings={user?.brandSettings} size={32} className="w-full" />
                </Link>

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className={`${isMobileView ? 'hidden' : 'hidden sm:inline-flex'} items-center gap-2.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs text-zinc-500 dark:text-zinc-400 hover:border-emerald-500/50 transition w-56 md:w-72`}
              >
                <Search className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate flex-1 text-left">Quick search or "₹500 food upi"...</span>
                <kbd className="px-1.5 py-0.5 rounded bg-zinc-200/70 dark:bg-zinc-800 text-[10px] font-semibold">Ctrl K</kbd>
              </button>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 shrink-0">
              {(!isOnline || pendingOfflineCount > 0) && (
                <button
                  type="button"
                  onClick={syncOfflineQueue}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30"
                >
                  {!isOnline ? <WifiOff className="w-3.5 h-3.5" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  <span>{!isOnline ? 'Offline' : `Sync ${pendingOfflineCount}`}</span>
                </button>
              )}

              {canInstallPwa && (
                <button
                  type="button"
                  onClick={promptPwaInstall}
                  className={`${isMobileView ? 'hidden' : 'hidden sm:inline-flex'} items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20 transition`}
                >
                  <Download className="w-3.5 h-3.5" />
                  Install App
                </button>
              )}

              <button
                type="button"
                onClick={() => setCmdOpen(true)}
                className={`${isMobileView ? '' : 'sm:hidden'} p-1.5 rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800`}
                aria-label="Quick command"
              >
                <Search className="w-4 h-4" />
              </button>

              {/* Privacy Hide/Show Balances Toggle */}
              <button
                type="button"
                onClick={togglePrivacyMode}
                title={privacyMode ? 'Show amounts' : 'Hide amounts'}
                aria-label={privacyMode ? 'Show amounts' : 'Hide amounts'}
                className={`p-1.5 sm:p-2 rounded-xl transition ${
                  privacyMode
                    ? 'hp-accent-soft'
                    : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>

              {/* System / Light / Dark Theme Cycler */}
              <button
                type="button"
                onClick={cycleTheme}
                title={`Theme: ${themePreference} (tap to cycle System / Light / Dark)`}
                className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition"
              >
                <ThemeIcon className="w-3.5 h-3.5 hp-accent-text" />
                <span className={`${isMobileView ? 'hidden' : 'hidden md:inline'} capitalize`}>{themePreference}</span>
              </button>

              {/* Notifications */}
              <div className="relative">
                <button
                  type="button"
                  onClick={handleOpenNotifications}
                  className={`relative p-2 rounded-xl transition ${
                    notifOpen
                      ? 'hp-accent-soft'
                      : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                  aria-label="Notifications"
                >
                  <Bell className="w-4 h-4" />
                  {unreadNotifications > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-[#0e0e13] tabular-nums">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>

                <NotificationCenter
                  open={notifOpen}
                  onClose={() => setNotifOpen(false)}
                  notifications={notifications}
                  unreadCount={unreadNotifications}
                  loading={notifLoading}
                  sendingTest={sendingTestNotif}
                  soundEnabled={soundEnabled}
                  onToggleSound={handleToggleSound}
                  onNavigate={(url) => {
                    setNotifOpen(false);
                    navigate(url);
                  }}
                  onMarkRead={handleMarkOneRead}
                  onMarkAllRead={handleMarkAllRead}
                  onDismiss={handleDismissNotification}
                  onClearAll={handleClearAllNotifications}
                  onSendTest={handleSendTestNotification}
                />
              </div>

              {/* Mobile More Drawer trigger (Settings inside drawer) */}
              <button
                type="button"
                onClick={() => setMoreDrawerOpen(true)}
                className={`p-1.5 sm:p-2 rounded-xl text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 ${isMobileView ? '' : 'lg:hidden'}`}
                aria-label="All Modules"
              >
                <Menu className="w-4 h-4" />
              </button>
              </div>
            </div>
          </header>
        )}

        {/* Guest Live Preview Banner */}
        {isPreview && (
          <div className="px-3.5 sm:px-6 lg:px-8 py-2 bg-emerald-600 text-white text-xs flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">
                Live Preview Mode (Sample Data) — changes stay local until you sign up.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login?tab=register');
                }}
                className="px-2.5 py-1 rounded-lg bg-white text-emerald-700 font-bold text-[11px] hover:bg-emerald-50 transition"
              >
                Create Free Account
              </button>
              <button
                type="button"
                onClick={logout}
                className="px-2 py-1 rounded-lg bg-emerald-700/70 hover:bg-emerald-800 text-white text-[11px] font-semibold transition"
              >
                Exit
              </button>
            </div>
          </div>
        )}

        {/* Main View */}
        <main className={`flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-6 ${isMobileView ? '' : 'lg:px-8'} py-4 sm:py-5 px-safe ${isFocusedEntry ? 'pt-safe pb-safe' : isMobileView ? 'pb-dock-safe' : 'pb-dock-safe lg:pb-10'}`}>
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation Dock (adapted from moneytracker-dilen with raised center + FAB) */}
      {!isFocusedEntry && (
        <nav
          aria-label="Main"
          className={`${isMobileView ? '' : 'lg:hidden'} fixed bottom-0 inset-x-0 z-30 border-t border-zinc-200 dark:border-zinc-800 bg-white/95 dark:bg-[#0e0e13]/95 backdrop-blur-lg pb-safe`}
        >
          <div className="grid grid-cols-5 items-center h-14 max-w-lg mx-auto relative">
            <NavLink
              to="/"
              end
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`
              }
            >
              <LayoutDashboard className="w-5 h-5" />
              <span>Home</span>
            </NavLink>

            <NavLink
              to="/history"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`
              }
            >
              <History className="w-5 h-5" />
              <span>Activity</span>
            </NavLink>

            <div className="flex items-center justify-center">
              <Link
                to="/add"
                aria-label="Add transaction"
                className="-mt-6 w-14 h-14 rounded-full hp-accent-btn flex items-center justify-center ring-4 ring-[#fafafa] dark:ring-[#09090b] active:scale-95 transition"
              >
                <Plus className="w-6 h-6" />
              </Link>
            </div>

            <NavLink
              to="/accounts"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`
              }
            >
              <Wallet className="w-5 h-5" />
              <span>Wallets</span>
            </NavLink>

            <NavLink
              to="/budgets"
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                  isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-zinc-500 dark:text-zinc-400'
                }`
              }
            >
              <PieChart className="w-5 h-5" />
              <span>Budgets</span>
            </NavLink>
          </div>
        </nav>
      )}

      {/* Mobile "All Modules" Slide-up / Side Sheet */}
      {moreDrawerOpen && (
        <div className={`fixed inset-0 z-50 ${isMobileView ? '' : 'lg:hidden'} flex justify-end bg-black/50 backdrop-blur-xs`} onClick={() => setMoreDrawerOpen(false)}>
          <div
            className="w-72 max-w-[85vw] h-full bg-white dark:bg-[#111116] border-l border-zinc-200 dark:border-zinc-800 p-4 pt-safe pb-safe flex flex-col justify-between overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-zinc-100 dark:border-zinc-800">
                <BrandLogo brandSettings={user?.brandSettings} size={32} />
                <button onClick={() => setMoreDrawerOpen(false)} aria-label="Close menu" className="p-1.5 rounded-lg text-zinc-400">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <Link
                to="/settings"
                className="flex items-center gap-2.5 p-2.5 mb-3 rounded-2xl bg-zinc-50 dark:bg-zinc-900/90 border border-zinc-200/80 dark:border-zinc-800"
              >
                <UserAvatar user={user} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 truncate">{user?.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">{user?.email}</div>
                </div>
              </Link>
              <div className="space-y-1">
                <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  Everyday
                </div>
                {ESSENTIAL_NAV.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium ${
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-zinc-600 dark:text-zinc-300'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}

                <div className="px-3 pt-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                  More Tools
                </div>
                {[...MORE_TOOLS_NAV, ...SETTINGS_NAV].map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) =>
                        `flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium ${
                          isActive
                            ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-semibold'
                            : 'text-zinc-500 dark:text-zinc-400'
                        }`
                      }
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </NavLink>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-zinc-100 dark:border-zinc-800 space-y-2">
              {canInstallPwa && (
                <button
                  type="button"
                  onClick={promptPwaInstall}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold"
                >
                  <Download className="w-4 h-4" />
                  Install App
                </button>
              )}
              <button
                type="button"
                onClick={logout}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-500/30 text-rose-600 dark:text-rose-400 text-sm font-medium"
              >
                <LogOut className="w-4 h-4" />
                Sign Out ({user?.name})
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette open={cmdOpen} onClose={() => setCmdOpen(false)} />
    </div>
  );
}
