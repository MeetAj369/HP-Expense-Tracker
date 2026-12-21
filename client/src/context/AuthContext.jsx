import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, isPreviewMode, setPreviewMode, setStoredToken } from '../utils/api';
import { clearScopedCache, prefetchWorkspace } from '../utils/metaCache';
import {
  installAudioUnlock,
  isSoundEnabledLocally,
  playNotificationChime,
  pushDeviceNotification,
  syncExistingPushSubscription,
} from '../utils/notify';
import { clearOfflineQueue, getOfflineQueue } from '../utils/offlineQueue';
import { useTheme } from './ThemeContext';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);
const BRAND_CACHE_KEY = 'hp_brand_settings_cache';
const USER_CACHE_KEY = 'hp_user_cache_v1';

function readCachedUser() {
  try {
    if (!getStoredToken()) return null;
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(readCachedUser);
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()) && !readCachedUser());
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [dbInfo, setDbInfo] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingOfflineCount, setPendingOfflineCount] = useState(() => getOfflineQueue().length);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [previewMode, setPreviewModeState] = useState(() => isPreviewMode());
  const { setThemePreference } = useTheme();
  const toast = useToast();

  const applyUserState = useCallback(
    (u, { syncThemeFromServer = false } = {}) => {
      setUser(u);
      try {
        if (u) {
          localStorage.setItem(USER_CACHE_KEY, JSON.stringify(u));
          if (u.brandSettings) {
            localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(u.brandSettings));
          }
        } else {
          localStorage.removeItem(USER_CACHE_KEY);
        }
      } catch {
        // ignore storage quota errors on very large images
      }
      // Only adopt server themePreference on initial account sign-in or if this device has no saved preference yet
      if (u?.themePreference && (syncThemeFromServer || !localStorage.getItem('hp_theme_pref'))) {
        if (!localStorage.getItem('hp_theme_pref')) {
          setThemePreference(u.themePreference);
        }
      }
    },
    [setThemePreference]
  );

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      localStorage.removeItem(USER_CACHE_KEY);
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const res = await apiFetch('/api/auth/me');
      applyUserState(res.data.user);
      setUnreadNotifications(res.data.unreadNotifications || 0);
      setDbInfo(res.data.db || null);
    } catch (err) {
      if (err.status === 401) {
        setPreviewMode(false);
        setPreviewModeState(false);
        setStoredToken('');
        localStorage.removeItem(USER_CACHE_KEY);
        clearScopedCache();
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  }, [applyUserState]);

  useEffect(() => {
    refreshUser();
    installAudioUnlock();
  }, [refreshUser]);

  useEffect(() => {
    if (!user?.id) return undefined;
    prefetchWorkspace(user.id, apiFetch);
    if (!user?.isPreview) {
      syncExistingPushSubscription(apiFetch);
    }
    const onMutated = () => prefetchWorkspace(user.id, apiFetch, { force: true });
    window.addEventListener('hp-data-updated', onMutated);
    return () => window.removeEventListener('hp-data-updated', onMutated);
  }, [user?.id, user?.isPreview]);

  // Listen to PWA install prompt
  useEffect(() => {
    const handler = (e) => {
      e.preventDefault();
      setInstallPromptEvent(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // Online / Offline + Offline Queue Auto-Sync
  const syncOfflineQueue = useCallback(async () => {
    const queue = getOfflineQueue();
    if (!queue.length || !navigator.onLine || !getStoredToken()) return 0;
    try {
      const res = await apiFetch('/api/transactions/batch-sync', {
        method: 'POST',
        body: { items: queue },
      });
      clearOfflineQueue();
      setPendingOfflineCount(0);
      if (res.data?.syncedCount > 0) {
        toast.success(`Synced ${res.data.syncedCount} offline transaction(s)`);
        window.dispatchEvent(new Event('hp-data-updated'));
      }
      return res.data?.syncedCount || 0;
    } catch {
      return 0;
    }
  }, [toast]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };
    const onOffline = () => setIsOnline(false);
    const onQueueChange = () => setPendingOfflineCount(getOfflineQueue().length);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('hp-offline-queue-change', onQueueChange);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('hp-offline-queue-change', onQueueChange);
    };
  }, [syncOfflineQueue]);

  // Live Notification Bridge: updates bell counter, plays chime, displays witty toast, and pushes OS notification
  useEffect(() => {
    const onNotifs = (e) => {
      const list = Array.isArray(e.detail) ? e.detail : [];
      if (!list.length) return;
      setUnreadNotifications((prev) => prev + list.length);
      if (isSoundEnabledLocally()) {
        playNotificationChime();
      }
      list.forEach((n, idx) => {
        const label = `${n.emoji || '🔔'} ${n.title}${n.message ? ` — ${n.message}` : ''}`;
        setTimeout(() => {
          if (n.type === 'danger') toast.error(label);
          else if (n.type === 'warning') toast.warning(label);
          else if (n.type === 'celebration' || n.type === 'success') toast.success(label);
          else toast.info(label);
        }, idx * 250);

        pushDeviceNotification({
          title: `${n.emoji || '🔔'} ${n.title}`,
          body: n.message || '',
          url: n.actionUrl || '/',
          tag: n._id || n.dedupeKey || `hp-notif-${Date.now()}-${idx}`,
        });
      });
    };

    window.addEventListener('hp-notifications-arrived', onNotifs);
    return () => window.removeEventListener('hp-notifications-arrived', onNotifs);
  }, [toast, user?.notificationPrefs?.soundEnabled]);

  // Active Daily Reminder Scheduler when PWA / tab is open
  useEffect(() => {
    if (!user?.dailyReminder?.enabled) return undefined;
    const checkReminder = () => {
      const now = new Date();
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const firedKey = `hp_daily_rem_fired_${user.id || 'u'}_${todayKey}`;
      if (localStorage.getItem(firedKey)) return;

      const [rh = 21, rm = 0] = String(user.dailyReminder.time || '21:00').split(':').map(Number);
      const isDue = now.getHours() > rh || (now.getHours() === rh && now.getMinutes() >= rm);
      if (!isDue) return;

      localStorage.setItem(firedKey, '1');
      window.dispatchEvent(
        new CustomEvent('hp-notifications-arrived', {
          detail: [
            {
              _id: `daily_rem_${todayKey}`,
              emoji: '🧘',
              type: 'reminder',
              category: 'reminder',
              title: 'Daily Check-In: Did Any Chai Slip By?',
              message: "Quick 10-second log keeps your budget streak crisp and future-you chill!",
              actionUrl: '/add',
            },
          ],
        })
      );
    };
    checkReminder();
    const timer = setInterval(checkReminder, 45_000);
    return () => clearInterval(timer);
  }, [user?.dailyReminder?.enabled, user?.dailyReminder?.time, user?.id]);

  const enterPreview = () => {
    clearScopedCache();
    const previewUser = setPreviewMode(true, { resetData: true });
    setPreviewModeState(true);
    setStoredToken('hp_preview_token');
    applyUserState(previewUser);
    return previewUser;
  };

  const login = async (email, password) => {
    setPreviewMode(false);
    setPreviewModeState(false);
    const res = await apiFetch('/api/auth/login', {
      method: 'POST',
      body: { email, password },
    });
    clearScopedCache();
    setStoredToken(res.data.token);
    applyUserState(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    setPreviewMode(false);
    setPreviewModeState(false);
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    clearScopedCache();
    setStoredToken(res.data.token);
    applyUserState(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    setPreviewMode(false);
    setPreviewModeState(false);
    setStoredToken('');
    localStorage.removeItem(USER_CACHE_KEY);
    clearScopedCache();
    setUser(null);
    setUnreadNotifications(0);
  };

  const promptPwaInstall = async () => {
    if (!installPromptEvent) return false;
    installPromptEvent.prompt();
    const result = await installPromptEvent.userChoice;
    if (result.outcome === 'accepted') {
      setInstallPromptEvent(null);
      return true;
    }
    return false;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser: applyUserState,
        loading,
        unreadNotifications,
        setUnreadNotifications,
        dbInfo,
        isOnline,
        pendingOfflineCount,
        syncOfflineQueue,
        canInstallPwa: Boolean(installPromptEvent),
        promptPwaInstall,
        isPreview: Boolean(previewMode || user?.isPreview),
        enterPreview,
        login,
        register,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
