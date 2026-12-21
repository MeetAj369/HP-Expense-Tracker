import React, { useState } from 'react';
import { useTheme } from '../context/ThemeContext';

/**
 * Theme-Adaptive HP Personal Expense Tracker Brand Logo
 * Automatically follows System / Light / Dark appearance.
 */
export default function BrandLogo({
  forceTheme = null,
  size = 38,
  showWordmark = true,
  compact = false,
  className = '',
}) {
  const { effectiveTheme } = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  const activeTheme = forceTheme === 'light' || forceTheme === 'dark' ? forceTheme : effectiveTheme;
  const base = import.meta.env.BASE_URL || '/';
  const logoSrc = activeTheme === 'dark' ? `${base}brand/logo-dark.svg` : `${base}brand/logo-light.svg`;

  const titleCls =
    forceTheme === 'light'
      ? 'text-[#061835]'
      : forceTheme === 'dark'
        ? 'text-zinc-50'
        : 'text-[#061835] dark:text-zinc-50';

  const expenseCls =
    forceTheme === 'light'
      ? 'text-sky-600'
      : forceTheme === 'dark'
        ? 'text-sky-400'
        : 'text-sky-600 dark:text-sky-400';

  const trackerCls =
    forceTheme === 'light'
      ? 'text-emerald-600'
      : forceTheme === 'dark'
        ? 'text-emerald-400'
        : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none min-w-0 ${className}`}>
      <div
        className="shrink-0 rounded-xl overflow-hidden flex items-center justify-center"
        style={{ width: `${size / 16}rem`, height: `${size / 16}rem` }}
      >
        {!imgFailed ? (
          <img
            src={logoSrc}
            alt="HP Personal Expense Tracker Logo"
            draggable={false}
            style={{ width: `${size / 16}rem`, height: `${size / 16}rem`, objectFit: 'contain' }}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-full h-full rounded-xl bg-gradient-to-br from-sky-600 to-emerald-600 flex items-center justify-center text-white font-display font-extrabold text-sm">
            HP
          </div>
        )}
      </div>
      {showWordmark && !compact && (
        <div className="leading-tight min-w-0">
          <div className={`font-display font-extrabold text-sm sm:text-[15px] tracking-tight truncate ${titleCls}`}>
            HP Personal
          </div>
          <div className="text-[11px] font-bold tracking-tight truncate">
            <span className={expenseCls}>Expense</span>{' '}
            <span className={trackerCls}>Tracker</span>
          </div>
        </div>
      )}
    </div>
  );
}
