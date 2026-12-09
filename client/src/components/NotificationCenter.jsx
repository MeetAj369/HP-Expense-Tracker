import React, { useMemo, useState } from 'react';
import {
  Sparkles, CheckCheck, Trash2, X, Volume2, VolumeX, ArrowRight, BellRing, Check, Bell
} from 'lucide-react';
import {
  formatTimeAgo,
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../utils/notify';
import { isIosDevice, isStandalonePwa, useDeviceType } from '../utils/device';

const FILTER_TABS = [
  { id: 'all', label: 'All' },
  { id: 'unread', label: 'Unread' },
  { id: 'fun', label: '🌶️ Fun' },
  { id: 'bills', label: '💸 Bills' },
  { id: 'wins', label: '🎉 Wins' },
];

function matchesTab(n, tabId) {
  if (tabId === 'all') return true;
  if (tabId === 'unread') return !n.isRead;
  if (tabId === 'fun') return ['fun', 'roast', 'reminder'].includes(n.category) || ['fun', 'reminder'].includes(n.type);
  if (tabId === 'bills') return ['budget', 'bill'].includes(n.category) || ['warning', 'danger', 'bill'].includes(n.type);
  if (tabId === 'wins') return ['celebration', 'goal'].includes(n.category) || ['celebration', 'success'].includes(n.type);
  return true;
}

function typeAccentClass(n) {
  if (n.type === 'danger') return 'bg-rose-500/12 text-rose-600 dark:text-rose-400 border-rose-500/25';
  if (n.type === 'warning') return 'bg-amber-500/12 text-amber-600 dark:text-amber-400 border-amber-500/25';
  if (n.type === 'celebration' || n.type === 'success') return 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border-emerald-500/25';
  if (n.type === 'fun') return 'bg-violet-500/12 text-violet-600 dark:text-violet-300 border-violet-500/25';
  if (n.type === 'bill') return 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border-sky-500/25';
  return 'bg-zinc-500/10 text-zinc-600 dark:text-zinc-300 border-zinc-500/20';
}

export default function NotificationCenter({
  open,
  onClose,
  notifications = [],
  unreadCount = 0,
  loading = false,
  sendingTest = false,
  soundEnabled = true,
  onToggleSound,
  onNavigate,
  onMarkRead,
  onMarkAllRead,
  onDismiss,
  onClearAll,
  onSendTest,
}) {
  const [tab, setTab] = useState('all');
  const [permState, setPermState] = useState(getBrowserNotificationPermission);
  const isMobileView = useDeviceType() === 'mobile';
  const showIosInstallPushHint = isIosDevice() && !isStandalonePwa() && permState === 'unsupported';

  const filtered = useMemo(
    () => notifications.filter((n) => matchesTab(n, tab)),
    [notifications, tab]
  );

  if (!open) return null;

  return (
    <>
      {/* Backdrop on mobile for comfortable tap-outside close */}
      <div
        className={`fixed inset-0 z-30 bg-black/25 backdrop-blur-[1px] ${isMobileView ? '' : 'sm:bg-transparent sm:backdrop-blur-none'}`}
        onClick={onClose}
      />

      <div
        className={`fixed inset-x-3 top-16 ${isMobileView ? '' : 'sm:inset-auto sm:absolute sm:right-0 sm:top-full sm:mt-2 sm:w-[25rem]'} rounded-3xl bg-white dark:bg-[#13131a] border border-zinc-200 dark:border-zinc-800 shadow-2xl z-40 overflow-hidden hp-sheet-in`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 pt-3.5 pb-2.5 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-extrabold uppercase tracking-wider text-zinc-800 dark:text-zinc-100">
              Alerts &amp; Vibes
            </span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold hp-accent-soft tabular-nums">
                {unreadCount} new
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              disabled={sendingTest}
              onClick={onSendTest}
              title="Send a fun test alert"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl hp-accent-soft text-[11px] font-semibold hover:opacity-90 transition disabled:opacity-50"
            >
              <Sparkles className="w-3 h-3" />
              <span>{sendingTest ? 'Sending...' : 'Test'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
              aria-label={soundEnabled ? 'Mute alert chime' : 'Enable alert chime'}
              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                title="Mark all as read"
                aria-label="Mark all as read"
                className="p-1.5 rounded-xl text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <CheckCheck className="w-3.5 h-3.5" />
              </button>
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={onClearAll}
                title="Clear all alerts"
                aria-label="Clear all alerts"
                className="p-1.5 rounded-xl text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="p-1.5 rounded-xl text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Category Filter Tabs (clean horizontal layout with no scrollbar overlap) */}
        <div className="px-3 py-2 border-b border-zinc-100 dark:border-zinc-800/60 flex items-center gap-1 overflow-x-auto no-scrollbar">
          {FILTER_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold whitespace-nowrap transition shrink-0 ${
                tab === t.id
                  ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-900'
                  : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Device Push Permission / Status Hint Banner */}
        {(permState === 'default' || showIosInstallPushHint || !soundEnabled) && (
          <div className="px-3.5 py-2 bg-zinc-50 dark:bg-zinc-900/80 border-b border-zinc-100 dark:border-zinc-800/80 flex items-center justify-between gap-2 text-[11px]">
            {permState === 'default' ? (
              <>
                <span className="text-zinc-600 dark:text-zinc-300 truncate">Allow browser alerts for popups</span>
                <button
                  type="button"
                  onClick={async () => {
                    const next = await requestBrowserNotificationPermission();
                    setPermState(next);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg hp-accent-btn font-semibold shrink-0"
                >
                  <Bell className="w-3 h-3" /> Enable
                </button>
              </>
            ) : showIosInstallPushHint ? (
              <span className="text-zinc-500 dark:text-zinc-400">
                iPhone: Share &rarr; Add to Home Screen unlocks iOS OS alerts.
              </span>
            ) : (
              <span className="text-zinc-500 dark:text-zinc-400">
                🔇 Sound muted — tap speaker icon above to unmute chime.
              </span>
            )}
          </div>
        )}

        {/* List */}
        <div className="max-h-[60dvh] sm:max-h-96 overflow-y-auto p-3 space-y-2">
          {loading && notifications.length === 0 ? (
            <div className="space-y-2 animate-pulse py-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-2xl bg-zinc-100 dark:bg-zinc-800/60" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-2">
              <div className="w-10 h-10 rounded-2xl hp-accent-soft flex items-center justify-center mx-auto">
                <BellRing className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-zinc-800 dark:text-zinc-100">
                {tab === 'unread' ? 'All caught up!' : 'Inbox is squeaky clean'}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Log a chai, split a bill, or tap <strong className="hp-accent-text">Test</strong> above for an instant vibe check.
              </p>
            </div>
          ) : (
            filtered.map((n) => (
              <div
                key={n._id}
                className={`group relative rounded-2xl p-3 border transition ${
                  n.isRead
                    ? 'bg-zinc-50/70 dark:bg-zinc-900/40 border-zinc-200/60 dark:border-zinc-800/70'
                    : 'bg-white dark:bg-zinc-900 border-emerald-500/35 shadow-xs'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div className={`w-9 h-9 rounded-xl border flex items-center justify-center text-base shrink-0 ${typeAccentClass(n)}`}>
                    <span>{n.emoji || '🔔'}</span>
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 leading-snug flex items-center gap-1.5">
                        {!n.isRead && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />}
                        <span className="break-words">{n.title}</span>
                      </div>
                      <span className="text-[10px] text-zinc-400 shrink-0 tabular-nums">
                        {formatTimeAgo(n.createdAt)}
                      </span>
                    </div>

                    <p className="text-[11px] text-zinc-600 dark:text-zinc-400 mt-1 leading-relaxed">
                      {n.message}
                    </p>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      {n.actionUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (!n.isRead) onMarkRead(n._id);
                            onNavigate(n.actionUrl);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold hp-accent-text hover:underline"
                        >
                          <span>Open</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1">
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => onMarkRead(n._id)}
                            title="Mark read"
                            className="p-1 rounded-lg text-zinc-400 hover:text-emerald-600 dark:hover:text-emerald-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDismiss(n._id)}
                          title="Dismiss"
                          className="p-1 rounded-lg text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </>
  );
}
