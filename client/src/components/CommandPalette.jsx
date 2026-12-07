import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search, Plus, LayoutDashboard, History, Repeat, BarChart3,
  Wallet, PieChart, Target, FileText, Sun, Moon, Sparkles, ArrowRight, X
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { getSystemIcon, useDeviceType } from '../utils/device';

const QUICK_ROUTES = [
  { label: 'Dashboard Overview', path: '/', icon: LayoutDashboard },
  { label: 'Add Expense / Income / Transfer', path: '/add', icon: Plus },
  { label: 'Transaction History & Ledger', path: '/history', icon: History },
  { label: 'Fixed Expenses & SIPs', path: '/fixed', icon: Repeat },
  { label: 'Subscriptions Center', path: '/subscriptions', icon: Repeat },
  { label: 'Monthly Stats', path: '/stats', icon: BarChart3 },
  { label: 'Deep Analytics & Forecast', path: '/analytics', icon: BarChart3 },
  { label: 'Accounts & Wallets', path: '/accounts', icon: Wallet },
  { label: 'Budgets & Limits', path: '/budgets', icon: PieChart },
  { label: 'Savings Goals', path: '/goals', icon: Target },
  { label: 'Yearly Reports & Print PDF', path: '/reports', icon: FileText },
];

export default function CommandPalette({ open, onClose }) {
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const { setThemePreference } = useTheme();
  const deviceType = useDeviceType();
  const SystemIcon = getSystemIcon(deviceType);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  if (!open) return null;

  const looksLikeQuickEntry = /\d/.test(query.trim());
  const filtered = QUICK_ROUTES.filter((r) =>
    r.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const handleQuickFill = () => {
    navigate(`/add?quick=${encodeURIComponent(query.trim())}`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 sm:pt-24 px-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-zinc-200 dark:border-zinc-800">
          <Search className="w-4 h-4 text-zinc-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && looksLikeQuickEntry) handleQuickFill();
              if (e.key === 'Escape') onClose();
            }}
            placeholder="Jump anywhere or type e.g. ₹595 fuel UPI Shell pump..."
            className="flex-1 bg-transparent text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none"
          />
          <button onClick={onClose} className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {looksLikeQuickEntry && (
            <button
              type="button"
              onClick={handleQuickFill}
              className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-sm font-medium text-left transition"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>
                  Smart Log: <strong className="font-semibold">"{query.trim()}"</strong>
                </span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}

          {filtered.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  navigate(item.path);
                  onClose();
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition text-left"
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 text-zinc-400" />
                  <span>{item.label}</span>
                </span>
                <span className="text-xs text-zinc-400">{item.path}</span>
              </button>
            );
          })}

          <div className="pt-2 mt-2 border-t border-zinc-100 dark:border-zinc-800 px-2 pb-1 flex items-center justify-between">
            <span className="text-xs font-medium text-zinc-400">Theme</span>
            <div className="flex items-center gap-1">
              {[
                { id: 'system', icon: SystemIcon, label: 'System' },
                { id: 'light', icon: Sun, label: 'Light' },
                { id: 'dark', icon: Moon, label: 'Dark' },
              ].map((t) => {
                const TIcon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setThemePreference(t.id);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  >
                    <TIcon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
