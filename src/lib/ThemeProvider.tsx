import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  THEMES,
  THEME_STORAGE_KEY,
  activeThemeId,
  applyThemePrefs,
  readThemePrefs,
  themeById,
  themesForMode,
  type ThemeDefinition,
  type ThemeMode,
  type ThemePrefs,
} from './themes';

interface ThemeContextValue {
  prefs: ThemePrefs;
  mode: ThemeMode;
  activeTheme: ThemeDefinition;
  lightThemes: ThemeDefinition[];
  darkThemes: ThemeDefinition[];
  setMode: (mode: ThemeMode) => void;
  setTheme: (id: string) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<ThemePrefs>(() => {
    const initial = readThemePrefs();
    applyThemePrefs(initial);
    return initial;
  });

  const persist = useCallback((next: ThemePrefs) => {
    // Apply before state updates so every consumer re-renders with the new CSS variables already live.
    applyThemePrefs(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // localStorage can be unavailable in private contexts
    }
    setPrefs(next);
  }, []);

  const setMode = useCallback(
    (mode: ThemeMode) => {
      if (mode === prefs.mode) return;
      persist({ ...prefs, mode });
    },
    [persist, prefs],
  );

  const setTheme = useCallback(
    (id: string) => {
      const theme = themeById(id);
      if (!theme) return;
      if (theme.mode === 'dark') persist({ ...prefs, dark: id, mode: 'dark' });
      else persist({ ...prefs, light: id, mode: 'light' });
    },
    [persist, prefs],
  );

  const value = useMemo<ThemeContextValue>(() => {
    const activeId = activeThemeId(prefs);
    const active = themeById(activeId) || THEMES[0];
    return {
      prefs,
      mode: prefs.mode,
      activeTheme: active,
      lightThemes: themesForMode('light'),
      darkThemes: themesForMode('dark'),
      setMode,
      setTheme,
    };
  }, [prefs, setMode, setTheme]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) throw new Error('useTheme must be used inside ThemeProvider');
  return context;
}

/** Resolves a CSS custom property on <html> to a concrete color (for SVG/Recharts props). */
export function cssColor(varName: string, fallback = '#000000'): string {
  if (typeof window === 'undefined') return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(varName).trim();
  return value || fallback;
}
