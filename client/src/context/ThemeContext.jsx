import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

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
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const effectiveTheme = useMemo(() => {
    if (themePreference === 'dark') return 'dark';
    if (themePreference === 'light') return 'light';
    return systemDark ? 'dark' : 'light';
  }, [themePreference, systemDark]);

  useEffect(() => {
    const root = document.documentElement;
    if (effectiveTheme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    // Update theme-color & iOS status bar seamlessly for standalone PWAs
    const metas = document.querySelectorAll('meta[name="theme-color"]');
    metas.forEach((m) => {
      if (!m.media) {
        m.setAttribute('content', effectiveTheme === 'dark' ? '#09090b' : '#fafafa');
      }
    });
  }, [effectiveTheme]);

  useEffect(() => {
    document.documentElement.dataset.accent = accentPalette;
  }, [accentPalette]);

  const setThemePreference = (nextPref) => {
    const valid = ['system', 'light', 'dark'].includes(nextPref) ? nextPref : 'system';
    setThemePreferenceState(valid);
    localStorage.setItem(THEME_KEY, valid);
  };

  const setAccentPalette = (nextAccent) => {
    const valid = ['emerald', 'sky', 'indigo', 'amber'].includes(nextAccent) ? nextAccent : 'emerald';
    setAccentPaletteState(valid);
    localStorage.setItem(ACCENT_KEY, valid);
  };

  const togglePrivacyMode = () => {
    setPrivacyModeState((prev) => {
      const next = !prev;
      localStorage.setItem(PRIVACY_KEY, next ? '1' : '0');
      return next;
    });
  };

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
