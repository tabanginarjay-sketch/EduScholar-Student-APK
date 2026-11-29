import React, { createContext, useContext, useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { StatusBar, Style } from '@capacitor/status-bar';
import { isNativeAndroid } from '../utils/serverConfig';

export type ThemeMode = 'light' | 'dark';
export type FontScale = 'sm' | 'md' | 'lg' | 'xl';

interface ThemeContextValue {
  theme: ThemeMode;
  fontScale: FontScale;
  highContrast: boolean;
  reducedMotion: boolean;
  largeTouchTargets: boolean;
  setTheme: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  setFontScale: (scale: FontScale) => void;
  setHighContrast: (enabled: boolean) => void;
  setReducedMotion: (enabled: boolean) => void;
  setLargeTouchTargets: (enabled: boolean) => void;
  resetAccessibility: () => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

const THEME_KEY = 'eduscholar_mobile_theme';
const FONT_KEY = 'eduscholar_mobile_font';
const CONTRAST_KEY = 'eduscholar_mobile_high_contrast';
const MOTION_KEY = 'eduscholar_mobile_reduced_motion';
const TOUCH_KEY = 'eduscholar_mobile_large_touch';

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
      if (saved === 'sm' || saved === 'md' || saved === 'lg' || saved === 'xl') return saved;
    } catch {}
    return 'md';
  });

  const [highContrast, setHighContrastState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONTRAST_KEY) === '1';
    } catch {
      return false;
    }
  });

  const [reducedMotion, setReducedMotionState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(MOTION_KEY);
      if (saved === '1') return true;
      if (saved === '0') return false;
      return typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  const [largeTouchTargets, setLargeTouchTargetsState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(TOUCH_KEY) === '1';
    } catch {
      return false;
    }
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
    const sizeMap: Record<FontScale, string> = {
      sm: '14.5px',
      md: '16px',
      lg: '17.5px',
      xl: '19px',
    };
    root.style.fontSize = sizeMap[fontScale];
    try {
      localStorage.setItem(FONT_KEY, fontScale);
    } catch {}
  }, [fontScale]);

  useEffect(() => {
    const root = document.documentElement;
    if (highContrast) root.setAttribute('data-contrast', 'high');
    else root.removeAttribute('data-contrast');
    try {
      localStorage.setItem(CONTRAST_KEY, highContrast ? '1' : '0');
    } catch {}
  }, [highContrast]);

  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion) root.setAttribute('data-motion', 'reduced');
    else root.removeAttribute('data-motion');
    try {
      localStorage.setItem(MOTION_KEY, reducedMotion ? '1' : '0');
    } catch {}
  }, [reducedMotion]);

  useEffect(() => {
    const root = document.documentElement;
    if (largeTouchTargets) root.setAttribute('data-touch', 'large');
    else root.removeAttribute('data-touch');
    try {
      localStorage.setItem(TOUCH_KEY, largeTouchTargets ? '1' : '0');
    } catch {}
  }, [largeTouchTargets]);

  const setTheme = (mode: ThemeMode) => setThemeState(mode);
  const toggleTheme = () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark'));
  const setFontScale = (scale: FontScale) => setFontScaleState(scale);
  const setHighContrast = (enabled: boolean) => setHighContrastState(enabled);
  const setReducedMotion = (enabled: boolean) => setReducedMotionState(enabled);
  const setLargeTouchTargets = (enabled: boolean) => setLargeTouchTargetsState(enabled);
  const resetAccessibility = () => {
    setFontScaleState('md');
    setHighContrastState(false);
    setReducedMotionState(false);
    setLargeTouchTargetsState(false);
  };

  return (
    <ThemeContext.Provider
      value={{
        theme,
        fontScale,
        highContrast,
        reducedMotion,
        largeTouchTargets,
        setTheme,
        toggleTheme,
        setFontScale,
        setHighContrast,
        setReducedMotion,
        setLargeTouchTargets,
        resetAccessibility,
      }}
    >
      <MotionConfig reducedMotion={reducedMotion ? 'always' : 'user'}>
        {children}
      </MotionConfig>
    </ThemeContext.Provider>
  );
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider');
  return ctx;
}
