import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getStoredToken, setStoredToken } from '../utils/api';
import { clearOfflineQueue, getOfflineQueue } from '../utils/offlineQueue';
import { useTheme } from './ThemeContext';
import { useToast } from './ToastContext';

const AuthContext = createContext(null);
const BRAND_CACHE_KEY = 'hp_brand_settings_cache';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [dbInfo, setDbInfo] = useState(null);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [pendingOfflineCount, setPendingOfflineCount] = useState(() => getOfflineQueue().length);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const { setThemePreference } = useTheme();
  const toast = useToast();

  const applyUserState = useCallback(
    (u) => {
      setUser(u);
      if (u?.themePreference) {
        setThemePreference(u.themePreference);
      }
      if (u?.brandSettings) {
        localStorage.setItem(BRAND_CACHE_KEY, JSON.stringify(u.brandSettings));
      }
    },
    [setThemePreference]
  );

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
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
    setStoredToken(res.data.token);
    applyUserState(res.data.user);
    return res.data.user;
  };

  const register = async (payload) => {
    const res = await apiFetch('/api/auth/register', {
      method: 'POST',
      body: payload,
    });
    setStoredToken(res.data.token);
    applyUserState(res.data.user);
    return res.data.user;
  };

  const demoLogin = async () => {
    const res = await apiFetch('/api/auth/demo', { method: 'POST' });
    setStoredToken(res.data.token);
    applyUserState(res.data.user);
    return res.data.user;
  };

  const logout = () => {
    setStoredToken('');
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
        demoLogin,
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
