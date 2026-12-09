import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../utils/api';
import { clearScopedCache } from '../utils/metaCache';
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
  }, [refreshUser]);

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

  const login = async (email, password) => {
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
