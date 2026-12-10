import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Fingerprint, Lock, LogOut, ScanFace } from 'lucide-react';
import BrandLogo from './BrandLogo';
import UserAvatar from './UserAvatar';
import {
  getBiometricLabel,
  hasAppPin,
  hasBiometricLock,
  unlockAppSession,
  verifyAppPin,
  verifyBiometricLock,
} from '../utils/appLock';
import { isIosDevice } from '../utils/device';
import { haptic } from '../utils/haptics';

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];

export default function AppLockOverlay({ user, onUnlock, onForgotSignOut }) {
  const [digits, setDigits] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [checking, setChecking] = useState(false);

  const pinConfigured = hasAppPin(user?.id);
  const bioConfigured = hasBiometricLock(user?.id);
  const bioLabel = getBiometricLabel();
  const BioIcon = isIosDevice() ? ScanFace : Fingerprint;

  const attemptBiometric = useCallback(async () => {
    if (checking || !bioConfigured) return;
    haptic.tap();
    setChecking(true);
    setErrorMsg('');
    try {
      const ok = await verifyBiometricLock(user?.id);
      if (ok) {
        haptic.success();
        onUnlock?.();
        return;
      }
      haptic.error();
      setErrorMsg(`Could not verify ${bioLabel}. Try again${pinConfigured ? ' or enter PIN' : ''}.`);
    } catch (err) {
      haptic.error();
      setErrorMsg(err?.message || 'Biometric check cancelled.');
    } finally {
      setChecking(false);
    }
  }, [bioConfigured, bioLabel, checking, onUnlock, pinConfigured, user?.id]);

  const attemptVerifyPin = useCallback(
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
        setErrorMsg('Incorrect 4-digit PIN — try again');
        setDigits('');
      }
      setChecking(false);
    },
    [checking, onUnlock, user?.id]
  );

  const pressDigit = useCallback(
    (d) => {
      if (!pinConfigured || checking || digits.length >= 4) return;
      haptic.tap();
      setErrorMsg('');
      const next = `${digits}${d}`;
      setDigits(next);
      if (next.length === 4) {
        attemptVerifyPin(next);
      }
    },
    [attemptVerifyPin, checking, digits, pinConfigured]
  );

  const pressBackspace = useCallback(() => {
    if (!digits.length || checking) return;
    haptic.light();
    setDigits((prev) => prev.slice(0, -1));
  }, [checking, digits.length]);

  useEffect(() => {
    if (!pinConfigured) return undefined;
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
  }, [pinConfigured, pressDigit, pressBackspace]);

  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#fafafa] dark:bg-[#09090b] text-zinc-900 dark:text-zinc-100 px-6 py-8">
      <div className="w-full max-w-xs flex flex-col items-center text-center space-y-5">
        <BrandLogo brandSettings={user?.brandSettings} size={36} />

        <div className="space-y-2 flex flex-col items-center">
          <UserAvatar user={user} size={56} />
          <div>
            <h1 className="font-display text-lg font-extrabold tracking-tight flex items-center justify-center gap-1.5">
              <Lock className="w-4 h-4 text-emerald-500" />
              <span>{pinConfigured ? 'Unlock App' : `Unlock with ${bioLabel}`}</span>
            </h1>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              {errorMsg ? (
                <span className="text-rose-500 font-semibold">{errorMsg}</span>
              ) : (
                `Signed in as ${user?.name || 'User'}`
              )}
            </p>
          </div>
        </div>

        {/* One-Tap Hardware Biometric Button (Face ID / Fingerprint / Windows Hello) */}
        {bioConfigured && (
          <button
            type="button"
            disabled={checking}
            onClick={attemptBiometric}
            className="w-full max-w-[260px] py-3 px-4 rounded-2xl hp-accent-btn font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-sm transition disabled:opacity-60"
          >
            <BioIcon className="w-4 h-4 shrink-0" />
            <span>{checking ? 'Verifying...' : `Unlock with ${bioLabel}`}</span>
          </button>
        )}

        {/* 4-Digit PIN Keypad (if configured or as backup) */}
        {pinConfigured && (
          <>
            <div className="flex items-center gap-4 py-1">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < digits.length;
                return (
                  <span
                    key={idx}
                    className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                      errorMsg && !digits.length
                        ? 'border-rose-500 scale-105'
                        : filled
                          ? 'border-emerald-500 bg-emerald-500 scale-110'
                          : 'border-zinc-300 dark:border-zinc-700 bg-transparent'
                    }`}
                  />
                );
              })}
            </div>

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
          </>
        )}

        <button
          type="button"
          onClick={onForgotSignOut}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-rose-500 transition pt-1"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Forgot Lock? Sign out to reset</span>
        </button>
      </div>
    </div>
  );
}
