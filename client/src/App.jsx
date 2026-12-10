import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import AppShell from './components/AppShell';
import AppLockOverlay from './components/AppLockOverlay';
import {
  isAppLockConfigured,
  isAppSessionUnlocked,
  lockAppSession,
  removeAppPin,
  removeBiometricLock,
} from './utils/appLock';

import AuthPage from './pages/AuthPage';
import DashboardPage from './pages/DashboardPage';

const loadAddTransaction = () => import('./pages/AddTransactionPage');
const loadHistory = () => import('./pages/HistoryPage');
const loadFixed = () => import('./pages/FixedPage');
const loadFixedForm = () => import('./pages/FixedFormPage');
const loadSubscriptions = () => import('./pages/SubscriptionsPage');
const loadStats = () => import('./pages/StatsPage');
const loadAnalytics = () => import('./pages/AnalyticsPage');
const loadAccounts = () => import('./pages/AccountsPage');
const loadBudgets = () => import('./pages/BudgetsPage');
const loadGoals = () => import('./pages/GoalsPage');
const loadReports = () => import('./pages/ReportsPage');
const loadCategories = () => import('./pages/CategoriesPage');
const loadPaymentMethods = () => import('./pages/PaymentMethodsPage');
const loadSettings = () => import('./pages/SettingsPage');

const AddTransactionPage = lazy(loadAddTransaction);
const HistoryPage = lazy(loadHistory);
const FixedPage = lazy(loadFixed);
const FixedFormPage = lazy(loadFixedForm);
const SubscriptionsPage = lazy(loadSubscriptions);
const StatsPage = lazy(loadStats);
const AnalyticsPage = lazy(loadAnalytics);
const AccountsPage = lazy(loadAccounts);
const BudgetsPage = lazy(loadBudgets);
const GoalsPage = lazy(loadGoals);
const ReportsPage = lazy(loadReports);
const CategoriesPage = lazy(loadCategories);
const PaymentMethodsPage = lazy(loadPaymentMethods);
const SettingsPage = lazy(loadSettings);

function preloadAllRouteChunks() {
  const loaders = [
    loadAddTransaction,
    loadHistory,
    loadAccounts,
    loadBudgets,
    loadFixed,
    loadFixedForm,
    loadSubscriptions,
    loadGoals,
    loadStats,
    loadAnalytics,
    loadReports,
    loadCategories,
    loadPaymentMethods,
    loadSettings,
  ];
  loaders.forEach((fn) => {
    fn().catch(() => {});
  });
}

function RouteFallback() {
  return (
    <div className="min-h-[40vh] w-full animate-pulse space-y-4">
      <div className="h-7 w-44 rounded-xl bg-zinc-200/70 dark:bg-zinc-800/60" />
      <div className="h-28 rounded-3xl bg-zinc-200/60 dark:bg-zinc-800/50" />
    </div>
  );
}

function ProtectedRoutes() {
  const { user, loading, logout } = useAuth();
  const [, setLockTick] = React.useState(0);

  useEffect(() => {
    const onLockNow = () => {
      if (user?.id && isAppLockConfigured(user.id)) {
        lockAppSession(user.id);
        setLockTick((t) => t + 1);
      }
    };
    window.addEventListener('hp-app-lock-trigger', onLockNow);
    return () => window.removeEventListener('hp-app-lock-trigger', onLockNow);
  }, [user?.id]);

  useEffect(() => {
    if (!user) return undefined;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(preloadAllRouteChunks, { timeout: 1200 });
      return () => window.cancelIdleCallback(id);
    }
    const t = setTimeout(preloadAllRouteChunks, 250);
    return () => clearTimeout(t);
  }, [user]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#fafafa] dark:bg-[#09090b] text-zinc-500 text-sm font-medium">
        Loading workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  const isPinLocked = Boolean(
    user?.id && !user?.isPreview && isAppLockConfigured(user.id) && !isAppSessionUnlocked(user.id)
  );

  if (isPinLocked) {
    return (
      <AppLockOverlay
        user={user}
        onUnlock={() => setLockTick((t) => t + 1)}
        onForgotSignOut={() => {
          removeAppPin(user?.id);
          removeBiometricLock(user?.id);
          logout();
        }}
      />
    );
  }

  return (
    <AppShell>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/add" element={<AddTransactionPage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/fixed" element={<FixedPage />} />
          <Route path="/fixed/edit" element={<FixedFormPage />} />
          <Route path="/fixed/edit/:id" element={<FixedFormPage />} />
          <Route path="/subscriptions" element={<SubscriptionsPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/analytics" element={<AnalyticsPage />} />
          <Route path="/accounts" element={<AccountsPage />} />
          <Route path="/budgets" element={<BudgetsPage />} />
          <Route path="/goals" element={<GoalsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/categories" element={<CategoriesPage />} />
          <Route path="/payment-methods" element={<PaymentMethodsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  const useHash =
    import.meta.env.VITE_STATIC_DEMO === 'true' ||
    (typeof window !== 'undefined' && window.location.hostname.endsWith('github.io'));
  const Router = useHash ? HashRouter : BrowserRouter;

  return (
    <Router>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <ProtectedRoutes />
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </Router>
  );
}
