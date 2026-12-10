import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, LogOut } from 'lucide-react';
import BrandLogo from './BrandLogo';
import UserAvatar from './UserAvatar';
import { unlockAppSession, verifyAppPin } from '../utils/appLock';
import { haptic } from '../utils/haptics';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export default function AppLockOverlay({ user, onUnlock, onForgotSignOut }) {
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);
  const [checking, setChecking] = useState(false);

  const attemptVerify = useCallback(
    async (candidate) => {
      if (checking) return;
      setChecking(true);
      const ok = await verifyAppPin(user?.id, candidate);
      if (ok) {
        haptic.success();
        unlockAppSession(user?.id);
        onUnlock?.();
      } else {
        haptic.error();
        setError(true);
        setDigits('');
        setTimeout(() => setError(false), 650);
      }
      setChecking(false);
    },
    [checking, onUnlock, user?.id]
  );

  const pressDigit = useCallback(
    (d) => {
      if (checking || digits.length >= 4) return;
      haptic.tap();
      setError(false);
      const next = `${digits}${d}`;
      setDigits(next);
      if (next.length === 4) {
        attemptVerify(next);
      }
    },
    [attemptVerify, checking, digits]
  );

  const pressBackspace = useCallback(() => {
    if (!digits.length || checking) return;
    haptic.light();
    setDigits((prev) => prev.slice(0, -1));
  }, [checking, digits.length]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pressDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        pressBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pressDigit, pressBackspace]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#fafafa] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 px-6 py-8">
      <div className="w-full max-w-xs flex flex-col items-center text-center space-y-6">
        <BrandLogo brandSettings={user?.brandSettings} size={36} />

        <div className="space-y-2 flex flex-col items-center">
          <UserAvatar user={user} size={56} />
          <div>
            <h1 className="font-display text-lg font-extrabold tracking-tight flex items-center justify-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-500" />
              <span>Unlock App PIN</span>
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {error ? (
                <span className="text-rose-500 font-semibold">Incorrect 4-digit PIN — try again</span>
              ) : (
                `Signed in as ${user?.name || 'User'}`
              )}
            </p>
          </div>
        </div>

        {/* 4 Animated PIN Dots */}
        <div className={`flex items-center gap-4 py-1 transition-transform ${error ? 'animate-pulse' : ''}`}>
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < digits.length;
            return (
              <span
                key={idx}
                className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                  error
                    ? 'border-rose-500 bg-rose-500 scale-110'
                    : filled
                      ? 'border-emerald-500 bg-emerald-500 scale-110'
                      : 'border-zinc-300 dark:border-zinc-700 bg-transparent'
                }`}
              />
            );
          })}
        </div>

        {/* Tactile 0-9 Keypad */}
        <div className="grid grid-cols-3 gap-3 w-full max-w-[260px]">
          {KEYPAD.map((key, idx) => {
            if (!key) return <div key={`empty-${idx}`} />;
            if (key === 'del') {
              return (
                <button
                  key="del"
                  type="button"
                  aria-label="Delete digit"
                  onClick={pressBackspace}
                  className="h-14 rounded-2xl flex items-center justify-center text-zinc-500 dark:text-zinc-400 hover:bg-zinc-200/60 dark:hover:bg-zinc-800/70 active:scale-95 transition"
                >
                  <Delete className="w-5 h-5" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                onClick={() => pressDigit(key)}
                className="h-14 rounded-2xl bg-white dark:bg-[#14141b] border border-zinc-200 dark:border-zinc-800 font-display text-xl font-bold shadow-xs hover:bg-zinc-100 dark:hover:bg-zinc-800 active:scale-95 transition"
              >
                {key}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onForgotSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-rose-500 transition pt-2"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Forgot PIN? Sign out to reset</span>
        </button>
      </div>
    </div>
  );
}
