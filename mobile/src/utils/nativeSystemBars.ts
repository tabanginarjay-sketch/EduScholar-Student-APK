import { registerPlugin, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { isNativeAndroid } from './serverConfig';

export const LIGHT_SYSTEM_BG = '#EEF4FD';
export const DARK_SYSTEM_BG = '#060D1C';

interface EduScholarSystemBarsPlugin {
  setThemeAppearance(options: {
    isDark: boolean;
    backgroundColor: string;
    lightStatusBar: boolean;
    lightNavigationBar: boolean;
  }): Promise<void>;
}

const EduScholarSystemBars = registerPlugin<EduScholarSystemBarsPlugin>('EduScholarSystemBars');

/**
 * Synchronizes both web/PWA `<meta name="theme-color">` and native Android/iOS
 * SystemBars + edge-to-edge window/WebView chrome with the active resolved theme.
 * Gracefully degrades to browser `<meta name="theme-color">` when running outside native Capacitor.
 */
export async function syncSystemBarsAppearance(resolvedTheme: 'light' | 'dark'): Promise<void> {
  const isDark = resolvedTheme === 'dark';
  const bgColor = isDark ? DARK_SYSTEM_BG : LIGHT_SYSTEM_BG;

  // 1. Browser / PWA top chrome & CSS color-scheme synchronization
  if (typeof document !== 'undefined') {
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    let meta = document.querySelector('meta[name="theme-color"]:not([media])') as HTMLMetaElement | null;
    if (!meta) {
      meta = document.querySelector('meta[name="theme-color"]') as HTMLMetaElement | null;
    }
    if (meta) {
      meta.setAttribute('content', bgColor);
    } else {
      const created = document.createElement('meta');
      created.name = 'theme-color';
      created.content = bgColor;
      document.head.appendChild(created);
    }
  }

  // 2. Native Capacitor 8 SystemBars + Android edge-to-edge Window/DecorView chrome
  if (!isNativeAndroid()) return;

  try {
    // SystemBarsStyle.Light => dark icons on light surface; SystemBarsStyle.Dark => light icons on dark surface
    await SystemBars.setStyle({
      style: isDark ? SystemBarsStyle.Dark : SystemBarsStyle.Light,
    });
  } catch {
    // Ignore on platforms where SystemBars.setStyle is unsupported
  }

  try {
    await EduScholarSystemBars.setThemeAppearance({
      isDark,
      backgroundColor: bgColor,
      lightStatusBar: !isDark,
      lightNavigationBar: !isDark,
    });
  } catch {
    // Ignore when native bridge plugin is unavailable (e.g. unit test mocks)
  }
}
