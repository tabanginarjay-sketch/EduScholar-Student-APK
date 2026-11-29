import React, { createContext, useContext, useEffect, useState } from 'react';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNativeAndroid } from '../utils/serverConfig';

export type ThemeMode = 'light' | 'dark';
export type FontScale = 'sm' | 'md' | 'lg';

interface ThemeContextValue {
  theme: ThemeMode;
  fontScale: FontScale;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setFontScale: (scale: FontScale) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_KEY = 'eduscholar_mobile_theme';
const FONT_KEY = 'eduscholar_mobile_font';

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {}
    return 'light';
  });

  const [fontScale, setFontScaleState] = useState<FontScale>(() => {
    try {
      const saved = localStorage.getItem(FONT_KEY);
      if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
    } catch {}
    return 'md';
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {}

    if (isNativeAndroid()) {
      StatusBar.setBackgroundColor({ color: theme === 'dark' ? '#0A1120' : '#0D1F3F' }).catch(
        () => {}
      );
      StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = fontScale === 'sm' ? '15px' : fontScale === 'lg' ? '17px' : '16px';
    try {
      localStorage.setItem(FONT_KEY, fontScale);
    } catch {}
  }, [fontScale]);

  const setTheme = (mode: ThemeMode) => setThemeState(mode);
  const toggleTheme = () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark'));
  const setFontScale = (scale: FontScale) => setFontScaleState(scale);

  return (
    <ThemeContext.Provider value={{ theme, fontScale, setTheme, toggleTheme, setFontScale }}>
      {children}
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
