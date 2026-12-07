import React, { useMemo, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

const BRAND_CACHE_KEY = 'hp_brand_settings_cache';

function getCachedBrand() {
  try {
    const raw = localStorage.getItem(BRAND_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Theme-Adaptive Brand Logo Renderer
 * Automatically follows System / Light / Dark mode or respects manual override in brandSettings.
 */
export default function BrandLogo({
  brandSettings: propBrand,
  forceTheme = null,
  size = 38,
  showWordmark = true,
  compact = false,
  className = '',
}) {
  const { effectiveTheme } = useTheme();
  const [imgFailed, setImgFailed] = useState(false);

  const brand = useMemo(() => ({ ...getCachedBrand(), ...(propBrand || {}) }), [propBrand]);

  const activeTheme = useMemo(() => {
    if (forceTheme === 'light' || forceTheme === 'dark') return forceTheme;
    if (brand.logoMode === 'light') return 'light';
    if (brand.logoMode === 'dark') return 'dark';
    return effectiveTheme;
  }, [forceTheme, brand.logoMode, effectiveTheme]);

  const base = import.meta.env.BASE_URL || '/';

  const logoSrc = useMemo(() => {
    if (brand.logoMode === 'single-auto' && brand.singleLogoUrl) {
      return brand.singleLogoUrl;
    }
    if (activeTheme === 'dark') {
      return brand.darkLogoUrl || brand.singleLogoUrl || `${base}brand/logo-dark.svg`;
    }
    return brand.lightLogoUrl || brand.singleLogoUrl || `${base}brand/logo-light.svg`;
  }, [brand, activeTheme, base]);

  const filterStyle = useMemo(() => {
    if (brand.logoMode === 'single-auto' || (brand.singleLogoUrl && !brand.lightLogoUrl && !brand.darkLogoUrl)) {
      if (activeTheme === 'dark' && brand.autoInvertDark) {
        return { filter: 'invert(1) hue-rotate(180deg) brightness(1.08)' };
      }
      if (activeTheme === 'light' && brand.autoInvertLight) {
        return { filter: 'invert(1) hue-rotate(180deg)' };
      }
    }
    return undefined;
  }, [brand, activeTheme]);

  const appName = brand.appName || 'HP';
  const subtitle = brand.subtitle || 'Personal Expense Tracker';
  const isDefaultBrand = appName === 'HP' && subtitle === 'Personal Expense Tracker';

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

  const subtitleCls =
    forceTheme === 'light'
      ? 'text-zinc-500'
      : forceTheme === 'dark'
        ? 'text-zinc-400'
        : 'text-zinc-500 dark:text-zinc-400';

  return (
    <div className={`inline-flex items-center gap-2.5 select-none min-w-0 ${className}`}>
      <div
        className="shrink-0 rounded-xl overflow-hidden flex items-center justify-center"
        style={{ width: size, height: size }}
      >
        {!imgFailed ? (
          <img
            src={logoSrc}
            alt={`${appName} Logo`}
            style={{ width: size, height: size, objectFit: 'contain', ...filterStyle }}
            onError={() => setImgFailed(true)}
          />
        ) : (
          <div className="w-full h-full rounded-xl bg-gradient-to-br from-sky-600 to-emerald-600 flex items-center justify-center text-white font-display font-extrabold text-sm">
            {appName.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
      {showWordmark && !compact && (
        <div className="leading-tight min-w-0">
          {isDefaultBrand ? (
            <>
              <div className={`font-display font-extrabold text-sm sm:text-[15px] tracking-tight truncate ${titleCls}`}>
                HP Personal
              </div>
              <div className="text-[11px] font-bold tracking-tight truncate">
                <span className={expenseCls}>Expense</span>{' '}
                <span className={trackerCls}>Tracker</span>
              </div>
            </>
          ) : (
            <>
              <div className={`font-display font-bold text-base tracking-tight truncate ${titleCls}`}>
                {appName}
              </div>
              <div className={`text-[11px] font-medium truncate ${subtitleCls}`}>
                {subtitle}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
