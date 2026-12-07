import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

const ThemeContext = createContext(null);
const THEME_KEY = 'hp_theme_pref';

function resolveSystemDark() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function ThemeProvider({ children }) {
  const [themePreference, setThemePreferenceState] = useState(() => {
    return localStorage.getItem(THEME_KEY) || 'system';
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

  const setThemePreference = (nextPref) => {
    const valid = ['system', 'light', 'dark'].includes(nextPref) ? nextPref : 'system';
    setThemePreferenceState(valid);
    localStorage.setItem(THEME_KEY, valid);
  };

  return (
    <ThemeContext.Provider
      value={{
        themePreference,
        effectiveTheme,
        isDark: effectiveTheme === 'dark',
        setThemePreference,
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
