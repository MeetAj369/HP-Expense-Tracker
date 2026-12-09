import React, { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const THEME_KEY = 'hp_theme_pref';
const ACCENT_KEY = 'hp_accent_palette';
const PRIVACY_KEY = 'hp_privacy_mode';

export const ACCENT_PALETTES = [
  { id: 'emerald', label: 'Emerald Mint', swatch: '#059669' },
  { id: 'sky', label: 'Ocean Sky', swatch: '#0284c7' },
  { id: 'indigo', label: 'Indigo Slate', swatch: '#4f46e5' },
  { id: 'amber', label: 'Amber Gold', swatch: '#d97706' },
];

function resolveSystemDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDom(effective) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const isDark = effective === 'dark';
  root.classList.toggle('dark', isDark);
  root.style.colorScheme = isDark ? 'dark' : 'light';

  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((m) => {
    if (!m.media) {
      m.setAttribute('content', isDark ? '#09090b' : '#fafafa');
    }
  });
}

function applyAccentToDom(accent) {
  if (typeof document === 'undefined') return;
  document.documentElement.dataset.accent = accent;
}

export function ThemeProvider({ children }) {
  const [themePreference, setThemePreferenceState] = useState(() => {
    return localStorage.getItem(THEME_KEY) || 'system';
  });
  const [accentPalette, setAccentPaletteState] = useState(() => {
    const saved = localStorage.getItem(ACCENT_KEY);
    return ['emerald', 'sky', 'indigo', 'amber'].includes(saved) ? saved : 'emerald';
  });
  const [privacyMode, setPrivacyModeState] = useState(() => {
    return localStorage.getItem(PRIVACY_KEY) === '1';
  });
  const [systemDark, setSystemDark] = useState(resolveSystemDark);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemDark(e.matches);
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else if (mq.removeListener) mq.removeListener(onChange);
    };
  }, []);

  const effectiveTheme = useMemo(() => {
    if (themePreference === 'dark') return 'dark';
    if (themePreference === 'light') return 'light';
    return systemDark ? 'dark' : 'light';
  }, [themePreference, systemDark]);

  useLayoutEffect(() => {
    applyThemeToDom(effectiveTheme);
  }, [effectiveTheme]);

  useLayoutEffect(() => {
    applyAccentToDom(accentPalette);
  }, [accentPalette]);

  const setThemePreference = useCallback((nextPref) => {
    const valid = ['system', 'light', 'dark'].includes(nextPref) ? nextPref : 'system';
    const nextEffective = valid === 'dark' ? 'dark' : valid === 'light' ? 'light' : resolveSystemDark() ? 'dark' : 'light';
    localStorage.setItem(THEME_KEY, valid);
    applyThemeToDom(nextEffective);
    setThemePreferenceState(valid);
  }, []);

  const setAccentPalette = useCallback((nextAccent) => {
    const valid = ['emerald', 'sky', 'indigo', 'amber'].includes(nextAccent) ? nextAccent : 'emerald';
    localStorage.setItem(ACCENT_KEY, valid);
    applyAccentToDom(valid);
    setAccentPaletteState(valid);
  }, []);

  const togglePrivacyMode = useCallback(() => {
    setPrivacyModeState((prev) => {
      const next = !prev;
      localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
      return next;
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        themePreference,
        effectiveTheme,
        isDark: effectiveTheme === 'dark',
        setThemePreference,
        accentPalette,
        setAccentPalette,
        privacyMode,
        togglePrivacyMode,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
